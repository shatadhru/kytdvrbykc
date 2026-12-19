import { NextRequest, NextResponse } from 'next/server'
import { ALL_BOARD_CODES } from '@/lib/exams/constants'
import { getExamAuthContext } from '@/lib/exams/serverAuth'

export const dynamic = 'force-dynamic'

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export async function GET(req: NextRequest) {
  try {
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const [examsRes, attemptsRes] = await Promise.all([
      payload.find({
        collection: 'exams' as any,
        sort: '-createdAt',
        limit: 100,
        depth: 0,
        overrideAccess: true,
      }),
      payload.find({
        collection: 'exam-attempts' as any,
        limit: 500,
        depth: 0,
        overrideAccess: true,
      }),
    ])

    const countsByExam = new Map<string, { total: number; pendingReview: number }>()
    for (const att of attemptsRes.docs as any[]) {
      const exId = typeof att.exam === 'object' && att.exam ? String(att.exam.id) : String(att.exam)
      const entry = countsByExam.get(exId) || { total: 0, pendingReview: 0 }
      entry.total++
      if (att.status === 'submitted') entry.pendingReview++
      countsByExam.set(exId, entry)
    }

    const docs = (examsRes.docs as any[]).map((ex) => {
      const stats = countsByExam.get(String(ex.id)) || { total: 0, pendingReview: 0 }
      return {
        ...ex,
        questionCount: Array.isArray(ex.questions) ? ex.questions.length : 0,
        attemptCount: stats.total,
        pendingReviewCount: stats.pendingReview,
      }
    })

    return NextResponse.json({ success: true, docs })
  } catch (err: any) {
    console.error('GET /api/admin/exams error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to list exams' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { payload, user, isStaff } = await getExamAuthContext(req)
    if (!isStaff || !user) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const title = String(body.title || '').trim()
    if (!title) {
      return NextResponse.json({ success: false, error: 'পরীক্ষার শিরোনাম দিন।' }, { status: 400 })
    }

    let questionIds: string[] = Array.isArray(body.questions)
      ? Array.from(new Set(body.questions.map((id: unknown) => String(id).trim()).filter(Boolean)))
      : []

    // Support random-N selection mode from filters if no manual IDs supplied (or additive)
    if (body.randomSelect && typeof body.randomSelect === 'object') {
      const { subject, chapter, type, boards, count } = body.randomSelect
      const limitN = Math.min(100, Math.max(1, Number(count || 10)))
      const andFilters: any[] = []
      if (subject && subject !== 'all' && subject !== 'mixed') {
        andFilters.push({ subject: { equals: subject } })
      }
      if (chapter && chapter !== 'all' && !Number.isNaN(Number(chapter))) {
        andFilters.push({ chapterNumber: { equals: Number(chapter) } })
      }
      if (type === 'mcq' || type === 'cq') {
        andFilters.push({ type: { equals: type } })
      }
      if (Array.isArray(boards) && boards.length > 0 && boards.length < ALL_BOARD_CODES.length) {
        andFilters.push({ boards: { in: boards } })
      }

      const poolRes = await payload.find({
        collection: 'exam-questions' as any,
        where: andFilters.length > 0 ? { and: andFilters } : {},
        limit: 300,
        depth: 0,
        overrideAccess: true,
      })

      const poolIds = shuffleInPlace((poolRes.docs as any[]).map((d) => String(d.id)))
      const picked = poolIds.slice(0, limitN)
      questionIds = Array.from(new Set([...questionIds, ...picked]))
    }

    if (questionIds.length === 0) {
      return NextResponse.json(
        { success: false, error: 'কমপক্ষে ১টি প্রশ্ন নির্বাচন করুন (অথবা Random N ব্যবহার করুন)।' },
        { status: 400 },
      )
    }

    const created = await payload.create({
      collection: 'exams' as any,
      data: {
        title,
        description: String(body.description || '').trim(),
        kind: ['daily', 'chapter', 'model', 'custom'].includes(body.kind) ? body.kind : 'daily',
        subject: String(body.subject || 'chemistry'),
        chapterNumber: body.chapterNumber ? Number(body.chapterNumber) : undefined,
        questions: questionIds,
        boardsFilterDefault: Array.isArray(body.boardsFilterDefault)
          ? body.boardsFilterDefault
          : ALL_BOARD_CODES,
        durationMinutes: Math.min(300, Math.max(1, Number(body.durationMinutes || 30))),
        startAt: body.startAt || undefined,
        endAt: body.endAt || undefined,
        marksPerMcq: Math.max(0.25, Number(body.marksPerMcq ?? 1)),
        negativeMarking: Math.max(0, Number(body.negativeMarking ?? 0)),
        passPercentage: Math.min(100, Math.max(1, Number(body.passPercentage ?? 40))),
        lockMode: body.lockMode === 'on-submit' ? 'on-submit' : 'per-question',
        allowTypedCq: body.allowTypedCq !== false,
        allowAnswerSheetUpload: body.allowAnswerSheetUpload !== false,
        requiresEnrollment: Boolean(body.requiresEnrollment),
        showResult: body.showResult === 'after-end' ? 'after-end' : 'immediate',
        status: body.status === 'published' ? 'published' : 'draft',
        createdBy: user.id,
      },
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, doc: created }, { status: 201 })
  } catch (err: any) {
    console.error('POST /api/admin/exams error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to create exam' }, { status: 500 })
  }
}
