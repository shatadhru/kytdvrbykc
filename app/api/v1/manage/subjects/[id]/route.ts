import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import {
  normalizeLessonsArray,
  parseJsonBody,
  sanitizeSlug,
} from '@/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

async function findSubject(payload: any, idOrSlug: string) {
  try {
    const doc = await payload.findByID({
      collection: 'subjects',
      id: idOrSlug,
      depth: 2,
      overrideAccess: true,
    })
    if (doc) return doc
  } catch {
    // fallback to slug
  }

  const bySlug = await payload.find({
    collection: 'subjects',
    where: { slug: { equals: idOrSlug } },
    limit: 1,
    depth: 2,
    overrideAccess: true,
  })

  return bySlug.docs[0] || null
}

// GET /api/v1/manage/subjects/[id]
export const GET = requireAdminOrApiKey(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
      const { id } = await params
      const payload = await getPayload({ config })
      const subject = await findSubject(payload, id)

      if (!subject) {
        return NextResponse.json({ success: false, error: 'Subject not found.' }, { status: 404 })
      }

      const linkedRes = await payload.find({
        collection: 'products',
        where: { 'subjects.subjectRef': { equals: subject.id } },
        limit: 100,
        depth: 0,
        overrideAccess: true,
        select: { id: true, title: true, slug: true, subjects: true },
      })

      const linkedCourses = linkedRes.docs.map((course: any) => {
        const subEntry = (course.subjects || []).find((s: any) => {
          const refId = typeof s.subjectRef === 'object' ? s.subjectRef?.id : s.subjectRef
          return String(refId) === String(subject.id)
        })
        return {
          id: String(course.id),
          title: String(course.title || ''),
          slug: String(course.slug || ''),
          overrideSubjectLessons: Boolean(subEntry?.overrideSubjectLessons),
        }
      })

      return NextResponse.json({
        success: true,
        subject,
        linkedCourses,
      })
    } catch (error: any) {
      console.error('API Error [GET /api/v1/manage/subjects/[id]]:', error)
      return NextResponse.json(
        { success: false, error: error?.message || 'Failed to fetch subject.' },
        { status: 500 },
      )
    }
  },
)

// PUT / PATCH /api/v1/manage/subjects/[id]
export const PUT = requireAdminOrApiKey(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
      const { id } = await params
      const payload = await getPayload({ config })
      const subject = await findSubject(payload, id)

      if (!subject) {
        return NextResponse.json({ success: false, error: 'Subject not found.' }, { status: 404 })
      }

      const parsedBody = await parseJsonBody(req)
      if (!parsedBody.data) {
        return NextResponse.json(
          { success: false, error: parsedBody.error || 'Invalid JSON request body.' },
          { status: 400 },
        )
      }
      const body = parsedBody.data
      const updateData: Record<string, any> = {}

      if (body.name !== undefined) {
        const name = typeof body.name === 'string' ? body.name.trim() : ''
        if (!name || name.length > 160) {
          return NextResponse.json(
            { success: false, error: '"name" must be 1–160 characters.' },
            { status: 400 },
          )
        }
        updateData.name = name
      }

      if (body.slug !== undefined) {
        const cleanSlug = typeof body.slug === 'string' ? sanitizeSlug(body.slug) : ''
        if (!cleanSlug) {
          return NextResponse.json(
            { success: false, error: 'A valid "slug" (alphanumeric/hyphens) is required.' },
            { status: 400 },
          )
        }
        if (cleanSlug !== subject.slug) {
          const collision = await payload.find({
            collection: 'subjects',
            where: {
              and: [{ slug: { equals: cleanSlug } }, { id: { not_equals: subject.id } }],
            },
            limit: 1,
            overrideAccess: true,
          })
          if (collision.docs.length > 0) {
            return NextResponse.json(
              { success: false, error: `A subject with slug "${cleanSlug}" already exists.` },
              { status: 409 },
            )
          }
        }
        updateData.slug = cleanSlug
      }

      if (body.code !== undefined) {
        updateData.code = typeof body.code === 'string' ? body.code.trim() : ''
      }
      if (body.description !== undefined) {
        updateData.description = typeof body.description === 'string' ? body.description.trim() : ''
      }
      if (body.order !== undefined) {
        const ord = Number(body.order)
        updateData.order = Number.isFinite(ord) ? ord : 0
      }
      if (body.iconId !== undefined) {
        updateData.icon = body.iconId || null
      }

      if (body.lessons !== undefined) {
        const effectiveName = updateData.name || subject.name
        const effectiveSlug = updateData.slug || subject.slug
        const { lessons, error: lessonsError } = normalizeLessonsArray(
          body.lessons,
          effectiveName,
          effectiveSlug,
        )
        if (lessonsError) {
          return NextResponse.json({ success: false, error: lessonsError }, { status: 400 })
        }
        updateData.lessons = lessons
      }

      const updated = await payload.update({
        collection: 'subjects',
        id: subject.id,
        data: updateData,
        overrideAccess: true,
      })

      // Count how many courses are actively synced (overrideSubjectLessons !== true)
      const syncedCoursesRes = await payload.find({
        collection: 'products',
        where: {
          and: [
            { 'subjects.subjectRef': { equals: subject.id } },
            { 'subjects.overrideSubjectLessons': { not_equals: true } },
          ],
        },
        limit: 100,
        depth: 0,
        overrideAccess: true,
        select: { title: true },
      })

      return NextResponse.json({
        success: true,
        message: 'Subject updated and synced to linked courses.',
        subject: updated,
        syncedCoursesCount: syncedCoursesRes.totalDocs,
      })
    } catch (error: any) {
      console.error('API Error [PUT /api/v1/manage/subjects/[id]]:', error)
      return NextResponse.json(
        { success: false, error: error?.message || 'Failed to update subject.' },
        { status: 500 },
      )
    }
  },
)

export const PATCH = PUT

// DELETE /api/v1/manage/subjects/[id]
export const DELETE = requireAdminOrApiKey(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    try {
      const { id } = await params
      const payload = await getPayload({ config })
      const subject = await findSubject(payload, id)

      if (!subject) {
        return NextResponse.json({ success: false, error: 'Subject not found.' }, { status: 404 })
      }

      await payload.delete({
        collection: 'subjects',
        id: subject.id,
        overrideAccess: true,
      })

      return NextResponse.json({
        success: true,
        message: `Subject "${subject.name}" deleted successfully.`,
      })
    } catch (error: any) {
      console.error('API Error [DELETE /api/v1/manage/subjects/[id]]:', error)
      return NextResponse.json(
        { success: false, error: error?.message || 'Failed to delete subject.' },
        { status: 500 },
      )
    }
  },
)
