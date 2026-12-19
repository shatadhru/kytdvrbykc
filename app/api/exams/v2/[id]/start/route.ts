import { NextRequest, NextResponse } from 'next/server'
import {
  extractQuestionObjects,
  getExamAuthContext,
  isUserEnrolledPaid,
  sanitizeQuestionForStudent,
} from '@/lib/exams/serverAuth'
import { checkRateLimit } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: examId } = await context.params
    const { payload, user, isStaff } = await getExamAuthContext(req)
    if (!user) {
      return NextResponse.json({ success: false, error: 'পরীক্ষা দিতে লগইন করুন।' }, { status: 401 })
    }
    if (user.isBanned) {
      return NextResponse.json({ success: false, error: 'অ্যাকাউন্ট স্থগিত।' }, { status: 403 })
    }

    const rl = await checkRateLimit(`exam:start:${user.id}`, 30, 60)
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: 'অতিরিক্ত রিকোয়েস্ট। একটু পর চেষ্টা করুন।' }, { status: 429 })
    }

    const exam: any = await payload
      .findByID({
        collection: 'exams' as any,
        id: examId,
        depth: 1,
        overrideAccess: true,
      })
      .catch(() => null)

    if (!exam || (!isStaff && exam.status !== 'published')) {
      return NextResponse.json({ success: false, error: 'পরীক্ষাটি পাওয়া যায়নি।' }, { status: 404 })
    }

    if (exam.requiresEnrollment && !isStaff) {
      const enrolled = await isUserEnrolledPaid(payload, user.id)
      if (!enrolled) {
        return NextResponse.json(
          { success: false, error: 'এই পরীক্ষাটি শুধুমাত্র এনরোল্ড শিক্ষার্থীদের জন্য।' },
          { status: 403 },
        )
      }
    }

    const now = Date.now()
    const startMs = exam.startAt ? Date.parse(exam.startAt) : null
    const endMs = exam.endAt ? Date.parse(exam.endAt) : null

    if (startMs && now < startMs && !isStaff) {
      return NextResponse.json(
        { success: false, error: 'পরীক্ষাটি এখনো শুরু হয়নি।', startAt: exam.startAt },
        { status: 403 },
      )
    }

    const attemptKey = `${exam.id}:${user.id}`
    const existingRes = await payload.find({
      collection: 'exam-attempts' as any,
      where: { attemptKey: { equals: attemptKey } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })

    let attempt: any = existingRes.docs[0] || null

    if (!attempt) {
      if (endMs && now > endMs && !isStaff) {
        return NextResponse.json(
          { success: false, error: 'এই পরীক্ষার সময়সীমা শেষ হয়ে গেছে।' },
          { status: 403 },
        )
      }

      const durationMs = Math.max(1, Number(exam.durationMinutes || 30)) * 60 * 1000
      let deadlineMs = now + durationMs
      if (endMs && endMs < deadlineMs && !isStaff) {
        deadlineMs = endMs
      }

      try {
        attempt = await payload.create({
          collection: 'exam-attempts' as any,
          data: {
            attemptKey,
            exam: exam.id,
            student: user.id,
            studentName: user.name,
            studentEmail: user.email,
            startedAt: new Date(now).toISOString(),
            deadlineAt: new Date(deadlineMs).toISOString(),
            status: 'in_progress',
            answers: [],
            answerSheets: [],
          },
          overrideAccess: true,
        })
      } catch {
        // Race condition fallback: unique attemptKey already created by parallel request
        const retry = await payload.find({
          collection: 'exam-attempts' as any,
          where: { attemptKey: { equals: attemptKey } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        attempt = retry.docs[0]
      }
    }

    if (!attempt) {
      return NextResponse.json({ success: false, error: 'পরীক্ষা শুরু করা যায়নি।' }, { status: 500 })
    }

    const questions = extractQuestionObjects(exam).map(sanitizeQuestionForStudent)

    return NextResponse.json({
      success: true,
      serverNow: Date.now(),
      exam: {
        id: String(exam.id),
        title: exam.title,
        description: exam.description || '',
        kind: exam.kind,
        subject: exam.subject,
        durationMinutes: Number(exam.durationMinutes || 30),
        marksPerMcq: Number(exam.marksPerMcq ?? 1),
        negativeMarking: Number(exam.negativeMarking || 0),
        lockMode: exam.lockMode || 'per-question',
        allowTypedCq: exam.allowTypedCq !== false,
        allowAnswerSheetUpload: exam.allowAnswerSheetUpload !== false,
        showResult: exam.showResult || 'immediate',
      },
      attempt: {
        id: String(attempt.id),
        status: attempt.status,
        startedAt: attempt.startedAt,
        deadlineAt: attempt.deadlineAt,
        submittedAt: attempt.submittedAt || null,
        answers: Array.isArray(attempt.answers) ? attempt.answers : [],
        answerSheets: Array.isArray(attempt.answerSheets) ? attempt.answerSheets : [],
      },
      questions,
    })
  } catch (err: any) {
    console.error('POST /api/exams/v2/[id]/start error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to start exam' }, { status: 500 })
  }
}
