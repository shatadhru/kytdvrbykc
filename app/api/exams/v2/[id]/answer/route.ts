import { NextRequest, NextResponse } from 'next/server'
import { extractQuestionObjects, getExamAuthContext } from '@/lib/exams/serverAuth'
import {
  canRecordAnswer,
  isAttemptExpired,
  type AttemptAnswerItem,
} from '@/lib/exams/grading'
import { checkRateLimit } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: examId } = await context.params
    const { payload, user } = await getExamAuthContext(req)
    if (!user) {
      return NextResponse.json({ success: false, error: 'লগইন করুন।' }, { status: 401 })
    }

    const rl = await checkRateLimit(`exam:answer:${user.id}:${examId}`, 180, 60)
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: 'অতিরিক্ত রিকোয়েস্ট।' }, { status: 429 })
    }

    const body = await req.json().catch(() => ({}))
    const questionId = String(body.questionId || '').trim()
    if (!questionId) {
      return NextResponse.json({ success: false, error: 'questionId প্রয়োজন।' }, { status: 400 })
    }

    const attemptKey = `${examId}:${user.id}`
    const [exam, attRes] = await Promise.all([
      payload.findByID({ collection: 'exams' as any, id: examId, depth: 1, overrideAccess: true }).catch(() => null),
      payload.find({
        collection: 'exam-attempts' as any,
        where: { attemptKey: { equals: attemptKey } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      }),
    ])

    const attempt: any = attRes.docs[0]
    if (!exam || !attempt) {
      return NextResponse.json({ success: false, error: 'সক্রিয় পরীক্ষার খাতা পাওয়া যায়নি।' }, { status: 404 })
    }

    if (attempt.status !== 'in_progress') {
      return NextResponse.json(
        { success: false, locked: true, error: 'পরীক্ষা ইতিমধ্যে সাবমিট হয়ে গেছে।' },
        { status: 409 },
      )
    }

    if (isAttemptExpired(attempt.deadlineAt, Date.now(), 5000)) {
      return NextResponse.json(
        { success: false, expired: true, error: 'পরীক্ষার সময় শেষ হয়ে গেছে।' },
        { status: 409 },
      )
    }

    const questions = extractQuestionObjects(exam)
    const question = questions.find((q) => String(q.id) === questionId)
    if (!question) {
      return NextResponse.json({ success: false, error: 'প্রশ্নটি এই পরীক্ষার অংশ নয়।' }, { status: 400 })
    }

    const qType: 'mcq' | 'cq' = question.type === 'cq' ? 'cq' : 'mcq'
    const lockMode: 'per-question' | 'on-submit' =
      (exam as any).lockMode === 'on-submit' ? 'on-submit' : 'per-question'

    const existingAnswers: AttemptAnswerItem[] = Array.isArray(attempt.answers)
      ? [...attempt.answers]
      : []

    const lockCheck = canRecordAnswer(existingAnswers, questionId, qType, lockMode)
    if (!lockCheck.allowed) {
      return NextResponse.json(
        { success: false, locked: true, error: lockCheck.reason },
        { status: 409 },
      )
    }

    const nowIso = new Date().toISOString()
    let updatedItem: AttemptAnswerItem

    if (qType === 'mcq') {
      const opt = String(body.selectedOption || '').toLowerCase()
      if (!['a', 'b', 'c', 'd'].includes(opt)) {
        return NextResponse.json({ success: false, error: 'সঠিক বিকল্প (a/b/c/d) নির্বাচন করুন।' }, { status: 400 })
      }
      updatedItem = {
        questionId,
        type: 'mcq',
        selectedOption: opt as 'a' | 'b' | 'c' | 'd',
        lockedAt: lockMode === 'per-question' ? nowIso : undefined,
      }
    } else {
      if ((exam as any).allowTypedCq === false) {
        return NextResponse.json({ success: false, error: 'এই পরীক্ষায় টাইপ করে CQ উত্তর বন্ধ আছে।' }, { status: 403 })
      }
      const rawParts = body.typedCqParts && typeof body.typedCqParts === 'object' ? body.typedCqParts : {}
      const cleanParts: Record<string, string> = {}
      for (const [k, v] of Object.entries(rawParts)) {
        cleanParts[String(k).slice(0, 12)] = String(v ?? '').slice(0, 6000)
      }
      updatedItem = {
        questionId,
        type: 'cq',
        typedCqParts: cleanParts,
      }
    }

    const existingIdx = existingAnswers.findIndex((a) => a.questionId === questionId)
    if (existingIdx >= 0) {
      existingAnswers[existingIdx] = updatedItem
    } else {
      existingAnswers.push(updatedItem)
    }

    await payload.update({
      collection: 'exam-attempts' as any,
      id: attempt.id,
      data: { answers: existingAnswers },
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      answer: updatedItem,
      locked: Boolean(updatedItem.lockedAt),
      serverNow: Date.now(),
    })
  } catch (err: any) {
    console.error('POST /api/exams/v2/[id]/answer error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to save answer' }, { status: 500 })
  }
}
