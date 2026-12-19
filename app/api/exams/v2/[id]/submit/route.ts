import { NextRequest, NextResponse } from 'next/server'
import { extractQuestionObjects, getExamAuthContext } from '@/lib/exams/serverAuth'
import {
  computeFinalScore,
  gradeMcqAnswers,
  isAttemptExpired,
  type AttemptAnswerItem,
} from '@/lib/exams/grading'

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
      return NextResponse.json({ success: false, error: 'পরীক্ষার খাতা পাওয়া যায়নি।' }, { status: 404 })
    }

    // Idempotent submit: already submitted/graded returns current summary
    if (attempt.status !== 'in_progress') {
      return NextResponse.json({
        success: true,
        alreadySubmitted: true,
        attempt: {
          id: String(attempt.id),
          status: attempt.status,
          mcqScore: attempt.mcqScore,
          cqScore: attempt.cqScore,
          totalScore: attempt.totalScore,
          maxScore: attempt.maxScore,
          percentage: attempt.percentage,
          passed: Boolean(attempt.passed),
        },
      })
    }

    const questions = extractQuestionObjects(exam)
    const answers: AttemptAnswerItem[] = Array.isArray(attempt.answers) ? attempt.answers : []

    const mcqSummary = gradeMcqAnswers(
      questions.map((q) => ({
        id: String(q.id),
        type: q.type === 'cq' ? 'cq' : 'mcq',
        correctOption: q.correctOption || null,
        cqParts: Array.isArray(q.cqParts) ? q.cqParts : [],
      })),
      answers,
      {
        marksPerMcq: Number((exam as any).marksPerMcq ?? 1),
        negativeMarking: Number((exam as any).negativeMarking ?? 0),
      },
    )

    const hasCq = mcqSummary.cqTotalMarks > 0
    const wasExpired = isAttemptExpired(attempt.deadlineAt, Date.now(), 5000)
    const nextStatus = hasCq ? 'submitted' : wasExpired ? 'expired' : 'graded'

    const finalScore = computeFinalScore({
      mcqScore: mcqSummary.mcqScore,
      mcqMaxScore: mcqSummary.mcqMaxScore,
      cqScore: 0,
      cqTotalMarks: mcqSummary.cqTotalMarks,
      passPercentage: Number((exam as any).passPercentage ?? 40),
    })

    const updated: any = await payload.update({
      collection: 'exam-attempts' as any,
      id: attempt.id,
      data: {
        status: nextStatus,
        submittedAt: new Date().toISOString(),
        mcqTotal: mcqSummary.mcqTotal,
        mcqCorrect: mcqSummary.mcqCorrect,
        mcqWrong: mcqSummary.mcqWrong,
        mcqScore: mcqSummary.mcqScore,
        cqTotalMarks: mcqSummary.cqTotalMarks,
        cqScore: 0,
        totalScore: finalScore.totalScore,
        maxScore: finalScore.maxScore,
        percentage: finalScore.percentage,
        passed: hasCq ? false : finalScore.passed,
      },
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      attempt: {
        id: String(updated.id),
        status: updated.status,
        hasCqPendingReview: hasCq,
        mcqTotal: mcqSummary.mcqTotal,
        mcqCorrect: mcqSummary.mcqCorrect,
        mcqWrong: mcqSummary.mcqWrong,
        mcqScore: mcqSummary.mcqScore,
        cqTotalMarks: mcqSummary.cqTotalMarks,
        totalScore: finalScore.totalScore,
        maxScore: finalScore.maxScore,
        percentage: finalScore.percentage,
        passed: updated.passed,
      },
    })
  } catch (err: any) {
    console.error('POST /api/exams/v2/[id]/submit error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to submit exam' }, { status: 500 })
  }
}
