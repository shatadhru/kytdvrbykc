import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

const VALID_STATUSES = new Set(['approved', 'pending', 'flagged'])

export const GET = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const payload = await getPayload({ config })
    const { searchParams } = new URL(req.url)
    const status = searchParams.get('status')
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '30', 10)))

    const where: any = {}
    if (status && status !== 'all' && VALID_STATUSES.has(status)) {
      where.status = { equals: status }
    }

    const res = await payload.find({
      collection: 'lesson-comments' as any,
      where,
      page,
      limit,
      depth: 1,
      sort: '-createdAt',
      overrideAccess: true,
    })

    const comments = res.docs.map((doc: any) => ({
      id: String(doc.id),
      content: doc.content || '',
      lessonId: doc.lessonId || '',
      courseId: typeof doc.course === 'object' && doc.course ? String(doc.course.id) : String(doc.course || ''),
      courseTitle: typeof doc.course === 'object' && doc.course ? doc.course.title : '',
      courseSlug: typeof doc.course === 'object' && doc.course ? doc.course.slug : '',
      authorName: typeof doc.author === 'object' && doc.author ? doc.author.name || doc.author.email : 'শিক্ষার্থী',
      authorEmail: typeof doc.author === 'object' && doc.author ? doc.author.email : '',
      parentId: typeof doc.parent === 'object' && doc.parent ? String(doc.parent.id) : doc.parent ? String(doc.parent) : null,
      status: doc.status || 'approved',
      createdAt: doc.createdAt,
    }))

    return NextResponse.json({
      success: true,
      comments,
      totalDocs: res.totalDocs,
      page: res.page,
      totalPages: res.totalPages,
    })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/comments]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch comments.' },
      { status: 500 },
    )
  }
})

export const PATCH = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON body.' }, { status: 400 })
    }
    const { id, status } = parsed.data

    if (!id || typeof id !== 'string') {
      return NextResponse.json({ success: false, error: '"id" is required.' }, { status: 400 })
    }
    if (!status || !VALID_STATUSES.has(status)) {
      return NextResponse.json({ success: false, error: 'Invalid comment status.' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    const updated = await payload.update({
      collection: 'lesson-comments' as any,
      id,
      data: { status },
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, comment: { id: String(updated.id), status: (updated as any).status } })
  } catch (error: any) {
    console.error('API Error [PATCH /api/v1/manage/comments]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update comment.' },
      { status: 500 },
    )
  }
})

export const DELETE = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ success: false, error: '"id" query parameter is required.' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    await payload.delete({
      collection: 'lesson-comments' as any,
      id,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, deletedId: id })
  } catch (error: any) {
    console.error('API Error [DELETE /api/v1/manage/comments]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete comment.' },
      { status: 500 },
    )
  }
})
