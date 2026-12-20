import { NextRequest, NextResponse } from 'next/server'
import { getExamAuthContext } from '@/lib/exams/serverAuth'

export const dynamic = 'force-dynamic'

function normalizeQuestionData(body: any) {
  const type = body.type === 'cq' ? 'cq' : 'mcq'
  const subject = String(body.subject || 'chemistry').trim()
  const questionText = String(body.questionText || '').trim()
  const correctOption = type === 'mcq' ? String(body.correctOption || '').toLowerCase() : undefined

  return {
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
    correctOption,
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
  }
}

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
    const yearParam = sp.get('year')?.trim()
    const hasImage = sp.get('hasImage')?.trim() // 'yes' | 'no'
    const hasLatex = sp.get('hasLatex')?.trim() // 'yes' | 'no'
    const search = sp.get('search')?.trim()
    const page = Math.max(1, Number(sp.get('page') || 1))
    const limit = Math.min(100, Math.max(1, Number(sp.get('limit') || 30)))

    const andFilters: any[] = []
    if (subject && subject !== 'all') andFilters.push({ subject: { equals: subject } })
    if (chapter && chapter !== 'all' && !Number.isNaN(Number(chapter))) {
      andFilters.push({ chapterNumber: { equals: Number(chapter) } })
    }
    if (type === 'mcq' || type === 'cq') andFilters.push({ type: { equals: type } })
    if (yearParam && yearParam !== 'all' && !Number.isNaN(Number(yearParam))) {
      andFilters.push({ year: { equals: Number(yearParam) } })
    }

    if (boardsParam) {
      const boards = boardsParam
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean)
      if (boards.length > 0 && boards.length < 10) {
        andFilters.push({ boards: { in: boards } })
      }
    }

    if (hasImage === 'yes') {
      andFilters.push({
        or: [
          { 'images.url': { exists: true } },
          { questionText: { contains: '![' } },
          { stimulus: { contains: '![' } },
        ],
      })
    } else if (hasImage === 'no') {
      andFilters.push({ 'images.url': { exists: false } })
    }

    if (hasLatex === 'yes') {
      andFilters.push({
        or: [
          { questionText: { contains: '$' } },
          { stimulus: { contains: '$' } },
          { questionText: { contains: '\\(' } },
        ],
      })
    } else if (hasLatex === 'no') {
      andFilters.push({ questionText: { not_like: '$' } })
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
    return NextResponse.json({ success: false, error: 'প্রশ্ন তালিকা লোড করা যায়নি।' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))

    // Bulk import support (capped at 200 items/request)
    if (body?.bulk && Array.isArray(body.items)) {
      const items = body.items.slice(0, 200)
      if (items.length === 0) {
        return NextResponse.json({ success: false, error: 'ইমপোর্ট করার জন্য কোনো প্রশ্ন পাওয়া যায়নি।' }, { status: 400 })
      }
      const seen = new Set<string>()
      const createdIds: string[] = []
      const errors: Array<{ index: number; error: string }> = []

      for (let i = 0; i < items.length; i++) {
        const data = normalizeQuestionData(items[i])
        if (!data.questionText) {
          errors.push({ index: i + 1, error: 'প্রশ্নের টেক্সট খালি।' })
          continue
        }
        if (data.type === 'mcq' && !['a', 'b', 'c', 'd'].includes(String(data.correctOption || ''))) {
          errors.push({ index: i + 1, error: 'MCQ-এর সঠিক উত্তর (a/b/c/d) নেই।' })
          continue
        }
        const dedupeKey = `${data.subject}|${data.chapterNumber}|${data.questionText.toLowerCase().replace(/\s+/g, ' ')}`
        if (seen.has(dedupeKey)) {
          errors.push({ index: i + 1, error: 'ডুপ্লিকেট প্রশ্ন বাদ দেওয়া হয়েছে।' })
          continue
        }
        seen.add(dedupeKey)
        try {
          const doc = await payload.create({
            collection: 'exam-questions' as any,
            data,
            overrideAccess: true,
          })
          createdIds.push(String(doc.id))
        } catch {
          errors.push({ index: i + 1, error: 'ডাটাবেসে সেভ করতে ব্যর্থ।' })
        }
      }

      return NextResponse.json(
        {
          success: true,
          createdCount: createdIds.length,
          createdIds,
          errors,
        },
        { status: 201 },
      )
    }

    const data = normalizeQuestionData(body)
    if (!data.questionText) {
      return NextResponse.json({ success: false, error: 'প্রশ্ন লেখা আবশ্যক।' }, { status: 400 })
    }

    if (data.type === 'mcq' && !['a', 'b', 'c', 'd'].includes(String(data.correctOption || ''))) {
      return NextResponse.json({ success: false, error: 'MCQ-এর সঠিক উত্তর (a/b/c/d) নির্বাচন করুন।' }, { status: 400 })
    }

    const created = await payload.create({
      collection: 'exam-questions' as any,
      data,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, doc: created }, { status: 201 })
  } catch (err: any) {
    console.error('POST /api/admin/exams/questions error:', err)
    return NextResponse.json({ success: false, error: 'প্রশ্ন তৈরি করা যায়নি।' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.map(String).filter(Boolean).slice(0, 200)
      : []
    if (ids.length === 0) {
      return NextResponse.json({ success: false, error: 'আপডেটের জন্য প্রশ্ন নির্বাচন করুন।' }, { status: 400 })
    }

    const patch: Record<string, unknown> = {}
    if (typeof body.subject === 'string' && body.subject.trim() && body.subject !== 'keep') {
      patch.subject = body.subject.trim()
    }
    if (body.chapterNumber !== undefined && body.chapterNumber !== '' && !Number.isNaN(Number(body.chapterNumber))) {
      patch.chapterNumber = Math.max(0, Number(body.chapterNumber))
    }
    if (body.year !== undefined && body.year !== '' && !Number.isNaN(Number(body.year))) {
      patch.year = Number(body.year)
    }
    if (Array.isArray(body.boards) && body.boards.length > 0) {
      patch.boards = body.boards
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ success: false, error: 'কোনো পরিবর্তনের তথ্য দেওয়া হয়নি।' }, { status: 400 })
    }

    let updatedCount = 0
    for (const id of ids) {
      try {
        await payload.update({
          collection: 'exam-questions' as any,
          id,
          data: patch,
          overrideAccess: true,
        })
        updatedCount++
      } catch {
        // continue
      }
    }

    return NextResponse.json({ success: true, updatedCount })
  } catch (err: any) {
    console.error('PATCH /api/admin/exams/questions error:', err)
    return NextResponse.json({ success: false, error: 'বাল্ক আপডেট ব্যর্থ হয়েছে।' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.map(String).filter(Boolean).slice(0, 200)
      : []
    if (ids.length === 0) {
      return NextResponse.json({ success: false, error: 'মুছার জন্য প্রশ্ন নির্বাচন করুন।' }, { status: 400 })
    }

    let deletedCount = 0
    for (const id of ids) {
      try {
        await payload.delete({
          collection: 'exam-questions' as any,
          id,
          overrideAccess: true,
        })
        deletedCount++
      } catch {
        // continue
      }
    }

    return NextResponse.json({ success: true, deletedCount })
  } catch (err: any) {
    console.error('DELETE /api/admin/exams/questions error:', err)
    return NextResponse.json({ success: false, error: 'বাল্ক ডিলিট ব্যর্থ হয়েছে।' }, { status: 500 })
  }
}
