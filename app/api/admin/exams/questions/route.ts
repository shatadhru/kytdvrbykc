import { NextRequest, NextResponse } from 'next/server'
import { getExamAuthContext } from '@/lib/exams/serverAuth'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const sp = req.nextUrl.searchParams
    const subject = sp.get('subject')?.trim()
    const chapter = sp.get('chapter')?.trim()
    const type = sp.get('type')?.trim()
    const boardsParam = sp.get('boards')?.trim()
    const search = sp.get('search')?.trim()
    const page = Math.max(1, Number(sp.get('page') || 1))
    const limit = Math.min(100, Math.max(1, Number(sp.get('limit') || 30)))

    const andFilters: any[] = []
    if (subject && subject !== 'all') andFilters.push({ subject: { equals: subject } })
    if (chapter && chapter !== 'all' && !Number.isNaN(Number(chapter))) {
      andFilters.push({ chapterNumber: { equals: Number(chapter) } })
    }
    if (type === 'mcq' || type === 'cq') andFilters.push({ type: { equals: type } })

    if (boardsParam) {
      const boards = boardsParam
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean)
      // Only narrow by boards if the admin deselected at least one board (not all 10)
      if (boards.length > 0 && boards.length < 10) {
        andFilters.push({ boards: { in: boards } })
      }
    }

    if (search) {
      andFilters.push({
        or: [
          { questionText: { contains: search } },
          { stimulus: { contains: search } },
          { topic: { contains: search } },
          { rawSourceTags: { contains: search } },
        ],
      })
    }

    const res = await payload.find({
      collection: 'exam-questions' as any,
      where: andFilters.length > 0 ? { and: andFilters } : {},
      sort: '-createdAt',
      page,
      limit,
      depth: 0,
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      docs: res.docs,
      totalDocs: res.totalDocs,
      totalPages: res.totalPages,
      page: res.page,
    })
  } catch (err: any) {
    console.error('GET /api/admin/exams/questions error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to list questions' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const type = body.type === 'cq' ? 'cq' : 'mcq'
    const subject = String(body.subject || 'chemistry').trim()
    const questionText = String(body.questionText || '').trim()
    if (!questionText) {
      return NextResponse.json({ success: false, error: 'প্রশ্ন লেখা আবশ্যক।' }, { status: 400 })
    }

    if (type === 'mcq' && !['a', 'b', 'c', 'd'].includes(String(body.correctOption || '').toLowerCase())) {
      return NextResponse.json({ success: false, error: 'MCQ-এর সঠিক উত্তর (a/b/c/d) নির্বাচন করুন।' }, { status: 400 })
    }

    const created = await payload.create({
      collection: 'exam-questions' as any,
      data: {
        type,
        subject,
        chapterNumber: Math.max(0, Number(body.chapterNumber || 1)),
        chapterName: String(body.chapterName || '').trim(),
        topic: String(body.topic || '').trim(),
        boards: Array.isArray(body.boards) ? body.boards : [],
        year: body.year ? Number(body.year) : undefined,
        rawSourceTags: String(body.rawSourceTags || '').trim(),
        stimulus: String(body.stimulus || '').trim(),
        questionText,
        options:
          type === 'mcq'
            ? {
                a: String(body.options?.a || '').trim(),
                b: String(body.options?.b || '').trim(),
                c: String(body.options?.c || '').trim(),
                d: String(body.options?.d || '').trim(),
              }
            : undefined,
        correctOption: type === 'mcq' ? String(body.correctOption).toLowerCase() : undefined,
        explanation: String(body.explanation || '').trim(),
        cqParts:
          type === 'cq' && Array.isArray(body.cqParts)
            ? body.cqParts
                .filter((p: any) => p?.text?.trim())
                .map((p: any) => ({
                  label: String(p.label || 'ক').trim(),
                  marks: Math.max(1, Number(p.marks || 1)),
                  text: String(p.text).trim(),
                  modelAnswer: String(p.modelAnswer || '').trim(),
                }))
            : [],
        images: Array.isArray(body.images)
          ? body.images
              .filter((im: any) => im?.url)
              .map((im: any) => ({ url: String(im.url), caption: String(im.caption || '') }))
          : [],
      },
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, doc: created }, { status: 201 })
  } catch (err: any) {
    console.error('POST /api/admin/exams/questions error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to create question' }, { status: 500 })
  }
}
