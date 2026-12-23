import { NextRequest, NextResponse } from 'next/server'
import { extractQuestionObjects, getExamAuthContext } from '@/lib/exams/serverAuth'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { payload, user, isStaff } = await getExamAuthContext(req)
    if (!user) {
      return NextResponse.json({ success: false, error: 'লগইন করুন।' }, { status: 401 })
    }
    if (user.isBanned) {
      return NextResponse.json({ success: false, error: 'অ্যাকাউন্ট স্থগিত।' }, { status: 403 })
    }

    const examsRes = await payload.find({
      collection: 'exams' as any,
      where: isStaff
        ? {
            or: [
              { ownerStudent: { exists: false } },
              { ownerStudent: { equals: null } },
              { ownerStudent: { equals: user.id } },
            ],
          }
        : {
            and: [
              { status: { equals: 'published' } },
              {
                or: [
                  { ownerStudent: { exists: false } },
                  { ownerStudent: { equals: null } },
                  { ownerStudent: { equals: user.id } },
                ],
              },
            ],
          },
      sort: '-startAt,-createdAt',
      limit: 60,
      depth: 1,
      overrideAccess: true,
    })

    const attemptsRes = await payload.find({
      collection: 'exam-attempts' as any,
      where: { student: { equals: user.id } },
      limit: 100,
      depth: 0,
      overrideAccess: true,
    })

    const attemptByExam = new Map<string, any>()
    for (const att of attemptsRes.docs as any[]) {
      const exId = typeof att.exam === 'object' && att.exam ? String(att.exam.id) : String(att.exam)
      attemptByExam.set(exId, att)
    }

    const now = Date.now()
    const items = (examsRes.docs as any[]).map((ex) => {
      const questions = extractQuestionObjects(ex)
      let mcqCount = 0
      let cqCount = 0
      let cqMarks = 0
      for (const q of questions) {
        if (q.type === 'cq') {
          cqCount++
          const sum = (q.cqParts || []).reduce((s: number, p: any) => s + Number(p.marks || 0), 0)
          cqMarks += sum > 0 ? sum : 10
        } else {
          mcqCount++
        }
      }
      const marksPerMcq = Number(ex.marksPerMcq ?? 1)
      const totalMarks = Math.round((mcqCount * marksPerMcq + cqMarks) * 100) / 100

      const startMs = ex.startAt ? Date.parse(ex.startAt) : null
      const endMs = ex.endAt ? Date.parse(ex.endAt) : null
      let scheduleState: 'live' | 'upcoming' | 'ended' = 'live'
      if (startMs && now < startMs) scheduleState = 'upcoming'
      else if (endMs && now > endMs) scheduleState = 'ended'

      const att = attemptByExam.get(String(ex.id))
      return {
        id: String(ex.id),
        title: ex.title,
        description: ex.description || '',
        kind: ex.kind || 'daily',
        subject: ex.subject || 'chemistry',
        subjectName: ex.subjectName || '',
        isSelfPractice: Boolean(ex.ownerStudent),
        chapterNumber: ex.chapterNumber ?? null,
        durationMinutes: Number(ex.durationMinutes || 30),
        startAt: ex.startAt || null,
        endAt: ex.endAt || null,
        scheduleState,
        status: ex.status,
        mcqCount,
        cqCount,
        totalQuestions: mcqCount + cqCount,
        totalMarks,
        marksPerMcq,
        negativeMarking: Number(ex.negativeMarking || 0),
        lockMode: ex.lockMode || 'per-question',
        allowTypedCq: ex.allowTypedCq !== false,
        allowAnswerSheetUpload: ex.allowAnswerSheetUpload !== false,
        requiresEnrollment: Boolean(ex.requiresEnrollment),
        showResult: ex.showResult || 'immediate',
        attempt: att
          ? {
              id: String(att.id),
              status: att.status,
              deadlineAt: att.deadlineAt,
              submittedAt: att.submittedAt || null,
              totalScore: att.totalScore ?? 0,
              maxScore: att.maxScore ?? totalMarks,
              percentage: att.percentage ?? 0,
              passed: Boolean(att.passed),
            }
          : null,
      }
    })

    return NextResponse.json({
      success: true,
      serverNow: now,
      exams: items,
    })
  } catch (err: any) {
    console.error('GET /api/exams/v2 error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load exams' }, { status: 500 })
  }
}
