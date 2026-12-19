import { NextRequest, NextResponse } from 'next/server'
import { extractQuestionObjects, getExamAuthContext } from '@/lib/exams/serverAuth'
import { createSignedAnswerSheetUrl } from '@/lib/exams/storage'
import type { AttemptAnswerItem } from '@/lib/exams/grading'

export const dynamic = 'force-dynamic'

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: examId } = await context.params
    const { payload, user, isStaff } = await getExamAuthContext(req)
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
      return NextResponse.json({ success: false, error: 'ফলাফল পাওয়া যায়নি।' }, { status: 404 })
    }

    if (attempt.status === 'in_progress') {
      return NextResponse.json(
        { success: false, error: 'ফলাফল দেখার আগে পরীক্ষা সাবমিট করুন।' },
        { status: 403 },
      )
    }

    const endMs = (exam as any).endAt ? Date.parse((exam as any).endAt) : null
    const hideAnswersUntilEnd =
      !isStaff && (exam as any).showResult === 'after-end' && endMs !== null && Date.now() < endMs

    const answerMap = new Map<string, AttemptAnswerItem>()
    for (const a of (Array.isArray(attempt.answers) ? attempt.answers : []) as AttemptAnswerItem[]) {
      if (a?.questionId) answerMap.set(String(a.questionId), a)
    }

    const cqMarkMap = new Map<string, any>()
    for (const m of Array.isArray(attempt.cqMarks) ? attempt.cqMarks : []) {
      cqMarkMap.set(`${m.questionId}:${m.partLabel}`, m)
    }

    const questions = extractQuestionObjects(exam)
    const reviews = hideAnswersUntilEnd
      ? []
      : questions.map((q) => {
          const ans = answerMap.get(String(q.id))
          if (q.type === 'cq') {
            return {
              id: String(q.id),
              type: 'cq',
              subject: q.subject,
              chapterNumber: q.chapterNumber,
              topic: q.topic || '',
              boards: q.boards || [],
              rawSourceTags: q.rawSourceTags || '',
              stimulus: q.stimulus || '',
              questionText: q.questionText,
              images: q.images || [],
              typedCqParts: ans?.typedCqParts || {},
              cqParts: (q.cqParts || []).map((p: any) => {
                const mk = cqMarkMap.get(`${q.id}:${p.label}`)
                return {
                  label: p.label,
                  marks: Number(p.marks || 1),
                  text: p.text,
                  modelAnswer: p.modelAnswer || '',
                  awarded: mk ? Number(mk.awarded) : null,
                  comment: mk?.comment || '',
                }
              }),
            }
          }
          const selected = ans?.selectedOption || null
          const correct = q.correctOption || null
          return {
            id: String(q.id),
            type: 'mcq',
            subject: q.subject,
            chapterNumber: q.chapterNumber,
            topic: q.topic || '',
            boards: q.boards || [],
            rawSourceTags: q.rawSourceTags || '',
            questionText: q.questionText,
            options: q.options || {},
            images: q.images || [],
            selectedOption: selected,
            correctOption: correct,
            isCorrect: Boolean(selected && correct && selected === correct),
            explanation: q.explanation || '',
          }
        })

    const rawSheets: any[] = Array.isArray(attempt.answerSheets) ? attempt.answerSheets : []
    const signedSheets = await Promise.all(
      rawSheets.map(async (s) => ({
        ...s,
        signedUrl: s.path ? await createSignedAnswerSheetUrl(s.path, 300) : null,
      })),
    )

    return NextResponse.json({
      success: true,
      hideAnswersUntilEnd,
      exam: {
        id: String((exam as any).id),
        title: (exam as any).title,
        subject: (exam as any).subject,
        kind: (exam as any).kind,
        endAt: (exam as any).endAt || null,
        marksPerMcq: Number((exam as any).marksPerMcq ?? 1),
        negativeMarking: Number((exam as any).negativeMarking ?? 0),
        passPercentage: Number((exam as any).passPercentage ?? 40),
      },
      attempt: {
        id: String(attempt.id),
        status: attempt.status,
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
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
        feedback: attempt.feedback || '',
        gradedAt: attempt.gradedAt || null,
        answerSheets: signedSheets,
      },
      reviews,
    })
  } catch (err: any) {
    console.error('GET /api/exams/v2/[id]/result error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load result' }, { status: 500 })
  }
}
