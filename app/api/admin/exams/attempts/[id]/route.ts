import { NextRequest, NextResponse } from 'next/server'
import { extractQuestionObjects, getExamAuthContext } from '@/lib/exams/serverAuth'
import { computeFinalScore, type AttemptAnswerItem, type CqMarkEntry } from '@/lib/exams/grading'
import { createSignedAnswerSheetUrl } from '@/lib/exams/storage'

export const dynamic = 'force-dynamic'

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: attemptId } = await context.params
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })

    const attempt: any = await payload
      .findByID({
        collection: 'exam-attempts' as any,
        id: attemptId,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null)

    if (!attempt) {
      return NextResponse.json({ success: false, error: 'খাতা পাওয়া যায়নি।' }, { status: 404 })
    }

    const examId = typeof attempt.exam === 'object' ? String(attempt.exam.id) : String(attempt.exam)
    const exam: any = await payload.findByID({
      collection: 'exams' as any,
      id: examId,
      depth: 1,
      overrideAccess: true,
    })

    const answerMap = new Map<string, AttemptAnswerItem>()
    for (const a of (Array.isArray(attempt.answers) ? attempt.answers : []) as AttemptAnswerItem[]) {
      if (a?.questionId) answerMap.set(String(a.questionId), a)
    }

    const questions = extractQuestionObjects(exam)
    const cqQuestions = questions
      .filter((q) => q.type === 'cq')
      .map((q) => ({
        id: String(q.id),
        subject: q.subject,
        chapterNumber: q.chapterNumber,
        topic: q.topic || '',
        stimulus: q.stimulus || '',
        questionText: q.questionText,
        images: q.images || [],
        cqParts: Array.isArray(q.cqParts) ? q.cqParts : [],
        typedCqParts: answerMap.get(String(q.id))?.typedCqParts || {},
      }))

    const rawSheets: any[] = Array.isArray(attempt.answerSheets) ? attempt.answerSheets : []
    const signedSheets = await Promise.all(
      rawSheets.map(async (s) => ({
        ...s,
        signedUrl: s.path ? await createSignedAnswerSheetUrl(s.path, 300) : null,
      })),
    )

    return NextResponse.json({
      success: true,
      attempt: {
        id: String(attempt.id),
        status: attempt.status,
        studentName: attempt.studentName,
        studentEmail: attempt.studentEmail || '',
        submittedAt: attempt.submittedAt || attempt.updatedAt,
        mcqTotal: attempt.mcqTotal || 0,
        mcqCorrect: attempt.mcqCorrect || 0,
        mcqWrong: attempt.mcqWrong || 0,
        mcqScore: attempt.mcqScore || 0,
        cqTotalMarks: attempt.cqTotalMarks || 0,
        cqScore: attempt.cqScore || 0,
        totalScore: attempt.totalScore || 0,
        maxScore: attempt.maxScore || 0,
        percentage: attempt.percentage || 0,
        passed: Boolean(attempt.passed),
        cqMarks: Array.isArray(attempt.cqMarks) ? attempt.cqMarks : [],
        feedback: attempt.feedback || '',
        answerSheets: signedSheets,
      },
      exam: {
        id: String(exam.id),
        title: exam.title,
        subject: exam.subject,
        marksPerMcq: Number(exam.marksPerMcq ?? 1),
        passPercentage: Number(exam.passPercentage ?? 40),
      },
      cqQuestions,
    })
  } catch (err: any) {
    console.error('GET /api/admin/exams/attempts/[id] error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load attempt' }, { status: 500 })
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: attemptId } = await context.params
    const { payload, user, isStaff } = await getExamAuthContext(req)
    if (!isStaff || !user) return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })

    const body = await req.json().catch(() => ({}))
    const rawMarks: any[] = Array.isArray(body.cqMarks) ? body.cqMarks : []
    const feedback = typeof body.feedback === 'string' ? body.feedback.trim().slice(0, 3000) : ''

    const attempt: any = await payload
      .findByID({
        collection: 'exam-attempts' as any,
        id: attemptId,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null)
    if (!attempt) {
      return NextResponse.json({ success: false, error: 'খাতা পাওয়া যায়নি।' }, { status: 404 })
    }

    const examId = typeof attempt.exam === 'object' ? String(attempt.exam.id) : String(attempt.exam)
    const exam: any = await payload.findByID({
      collection: 'exams' as any,
      id: examId,
      depth: 0,
      overrideAccess: true,
    })

    const cleanMarks: CqMarkEntry[] = rawMarks.map((m) => {
      const maxMarks = Math.max(0, Number(m.maxMarks || 0))
      const awarded = Math.min(maxMarks > 0 ? maxMarks : 100, Math.max(0, Number(m.awarded || 0)))
      return {
        questionId: String(m.questionId || ''),
        partLabel: String(m.partLabel || ''),
        awarded: Math.round(awarded * 100) / 100,
        maxMarks,
        comment: typeof m.comment === 'string' ? m.comment.trim().slice(0, 500) : '',
      }
    })

    const cqScore = Math.round(cleanMarks.reduce((s, m) => s + m.awarded, 0) * 100) / 100
    const mcqMaxScore = Math.round(Number(attempt.mcqTotal || 0) * Number(exam?.marksPerMcq ?? 1) * 100) / 100
    const finalScore = computeFinalScore({
      mcqScore: Number(attempt.mcqScore || 0),
      mcqMaxScore,
      cqScore,
      cqTotalMarks: Number(attempt.cqTotalMarks || 0),
      passPercentage: Number(exam?.passPercentage ?? 40),
    })

    const updated: any = await payload.update({
      collection: 'exam-attempts' as any,
      id: attemptId,
      data: {
        cqMarks: cleanMarks,
        cqScore,
        totalScore: finalScore.totalScore,
        maxScore: finalScore.maxScore,
        percentage: finalScore.percentage,
        passed: finalScore.passed,
        feedback,
        status: 'graded',
        gradedBy: user.id,
        gradedAt: new Date().toISOString(),
      },
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      attempt: {
        id: String(updated.id),
        status: updated.status,
        cqScore: updated.cqScore,
        totalScore: updated.totalScore,
        maxScore: updated.maxScore,
        percentage: updated.percentage,
        passed: updated.passed,
      },
    })
  } catch (err: any) {
    console.error('PATCH /api/admin/exams/attempts/[id] error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to grade script' }, { status: 500 })
  }
}
