import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

const VALID_STATUSES = new Set(['pending', 'in-progress', 'resolved', 'dismissed'])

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
      collection: 'lesson-reports' as any,
      where,
      page,
      limit,
      depth: 1,
      sort: '-createdAt',
      overrideAccess: true,
    })

    const reports = res.docs.map((doc: any) => ({
      id: String(doc.id),
      lessonTitle: doc.lessonTitle || '',
      lessonId: doc.lessonId || '',
      courseTitle: typeof doc.course === 'object' && doc.course ? doc.course.title : '',
      courseSlug: typeof doc.course === 'object' && doc.course ? doc.course.slug : '',
      studentName: doc.studentName || (typeof doc.student === 'object' ? doc.student?.name : '') || 'শিক্ষার্থী',
      studentEmail: doc.studentEmail || (typeof doc.student === 'object' ? doc.student?.email : '') || '',
      issueType: doc.issueType || 'other',
      description: doc.description || '',
      status: doc.status || 'pending',
      adminNotes: doc.adminNotes || '',
      createdAt: doc.createdAt,
    }))

    return NextResponse.json({
      success: true,
      reports,
      totalDocs: res.totalDocs,
      page: res.page,
      totalPages: res.totalPages,
    })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/reports]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch reports.' },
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
    const { id, status, adminNotes } = parsed.data

    if (!id || typeof id !== 'string') {
      return NextResponse.json({ success: false, error: '"id" is required.' }, { status: 400 })
    }
    if (status !== undefined && !VALID_STATUSES.has(status)) {
      return NextResponse.json({ success: false, error: 'Invalid report status.' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    const data: Record<string, any> = {}
    if (status !== undefined) data.status = status
    if (typeof adminNotes === 'string') data.adminNotes = adminNotes.trim()

    const updated = await payload.update({
      collection: 'lesson-reports' as any,
      id,
      data,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, report: { id: String(updated.id), status: (updated as any).status } })
  } catch (error: any) {
    console.error('API Error [PATCH /api/v1/manage/reports]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update report.' },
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
      collection: 'lesson-reports' as any,
      id,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, deletedId: id })
  } catch (error: any) {
    console.error('API Error [DELETE /api/v1/manage/reports]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete report.' },
      { status: 500 },
    )
  }
})
