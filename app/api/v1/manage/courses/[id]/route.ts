import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import {
  buildSubjectsFromLessons,
  flattenSubjectsToLessons,
  isSafeVideoIdOrUrl,
  isValidHttpUrl,
  normalizeCourseSubjectsPayload,
  normalizeIdArray,
  parseJsonBody,
  sanitizeSlug,
  validateCourseStatus,
} from '@/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

// Helper to find course by Mongo ID or slug
async function findCourse(payload: any, idOrSlug: string) {
  try {
    const doc = await payload.findByID({
      collection: 'products',
      id: idOrSlug,
      depth: 2,
      overrideAccess: true,
    })
    if (doc) return doc
  } catch {
    // If not a valid ObjectId, search by slug
  }

  const bySlug = await payload.find({
    collection: 'products',
    where: { slug: { equals: idOrSlug } },
    limit: 1,
    depth: 2,
    overrideAccess: true,
  })

  return bySlug.docs[0] || null
}

// GET /api/v1/manage/courses/[id]
export const GET = requireAdminOrApiKey(async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  try {
    const { id } = await params
    const payload = await getPayload({ config })
    const course = await findCourse(payload, id)

    if (!course) {
      return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 })
    }

    return NextResponse.json({
      success: true,
      course,
    })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/courses/[id]]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch course.' },
      { status: 500 },
    )
  }
})

// PUT / PATCH /api/v1/manage/courses/[id]
export const PUT = requireAdminOrApiKey(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  try {
    const { id } = await params
    const payload = await getPayload({ config })
    const course = await findCourse(payload, id)

    if (!course) {
      return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 })
    }

    const parsedBody = await parseJsonBody(req)
    if (!parsedBody.data) {
      return NextResponse.json(
        { success: false, error: parsedBody.error || 'Invalid JSON request body.' },
        { status: 400 },
      )
    }
    const body = parsedBody.data
    const updateData: any = {}

    if (body.title !== undefined) {
      const title = typeof body.title === 'string' ? body.title.trim() : ''
      if (!title || title.length > 200) {
        return NextResponse.json(
          { success: false, error: '"title" must be 1–200 characters.' },
          { status: 400 },
        )
      }
      updateData.title = title
    }

    if (body.slug !== undefined) {
      const cleanSlug = typeof body.slug === 'string' ? sanitizeSlug(body.slug) : ''
      if (!cleanSlug) {
        return NextResponse.json(
          { success: false, error: 'A valid "slug" (alphanumeric/hyphens) is required.' },
          { status: 400 },
        )
      }
      if (cleanSlug !== course.slug) {
        const collision = await payload.find({
          collection: 'products',
          where: {
            and: [
              { slug: { equals: cleanSlug } },
              { id: { not_equals: course.id } },
            ],
          },
          limit: 1,
          overrideAccess: true,
        })
        if (collision.docs.length > 0) {
          return NextResponse.json(
            { success: false, error: `A course with slug "${cleanSlug}" already exists.` },
            { status: 409 },
          )
        }
      }
      updateData.slug = cleanSlug
    }

    const rawPrice = body.priceInBDT !== undefined ? body.priceInBDT : body.price
    if (rawPrice !== undefined) {
      const price = Number(rawPrice)
      if (!Number.isFinite(price) || price < 0) {
        return NextResponse.json(
          { success: false, error: '"price" must be a non-negative number.' },
          { status: 400 },
        )
      }
      updateData.priceInBDT = price
      updateData.price = price
      updateData.isFree = price === 0
    }

    if (body.introductoryVideo !== undefined) {
      const introVideo =
        typeof body.introductoryVideo === 'string' ? body.introductoryVideo.trim() : ''
      if (introVideo && !isSafeVideoIdOrUrl(introVideo)) {
        return NextResponse.json(
          { success: false, error: '"introductoryVideo" must be a valid http(s) URL or video ID.' },
          { status: 400 },
        )
      }
      updateData.introductoryVideo = introVideo
    }

    if (body.showOnHomepage !== undefined) {
      updateData.showOnHomepage = Boolean(body.showOnHomepage)
    }

    if (body.homepageOrder !== undefined) {
      const ord = Number(body.homepageOrder)
      updateData.homepageOrder = Number.isFinite(ord) ? ord : 0
    }

    if (body.originalPriceInBDT !== undefined) {
      const op = Number(body.originalPriceInBDT)
      updateData.originalPriceInBDT = Number.isFinite(op) && op > 0 ? Math.round(op) : null
    }

    if (body.facebookGroupUrl !== undefined) {
      const fb = typeof body.facebookGroupUrl === 'string' ? body.facebookGroupUrl.trim() : ''
      if (fb && !isValidHttpUrl(fb)) {
        return NextResponse.json(
          { success: false, error: '"facebookGroupUrl" must be a valid http(s) URL.' },
          { status: 400 },
        )
      }
      updateData.facebookGroupUrl = fb
    }

    if (body.waitroomNotice !== undefined) {
      updateData.waitroomNotice =
        typeof body.waitroomNotice === 'string' ? body.waitroomNotice.slice(0, 20000) : ''
    }

    if (body.archiveCourses !== undefined) {
      const archiveIds = normalizeIdArray(body.archiveCourses)
      if (archiveIds === null) {
        return NextResponse.json(
          { success: false, error: '"archiveCourses" must be an array of course IDs.' },
          { status: 400 },
        )
      }
      updateData.archiveCourses = archiveIds.filter((cid) => cid !== String(course.id))
    }

    if (body.overviewContent !== undefined) {
      updateData.overviewContent = typeof body.overviewContent === 'string' ? body.overviewContent.slice(0, 20000) : ''
    }

    if (body.materialLinks !== undefined) {
      if (!Array.isArray(body.materialLinks)) {
        return NextResponse.json(
          { success: false, error: '"materialLinks" must be an array.' },
          { status: 400 },
        )
      }
      const cleanLinks: Array<{ label: string; url: string; requiresEnrollment: boolean }> = []
      for (const item of body.materialLinks.slice(0, 30)) {
        const label = typeof item?.label === 'string' ? item.label.trim().slice(0, 120) : ''
        const url = typeof item?.url === 'string' ? item.url.trim() : ''
        if (!label || !url) continue
        if (!isValidHttpUrl(url)) {
          return NextResponse.json(
            { success: false, error: `Invalid material URL for "${label}". Must be http(s).` },
            { status: 400 },
          )
        }
        cleanLinks.push({
          label,
          url,
          requiresEnrollment: item?.requiresEnrollment !== false,
        })
      }
      updateData.materialLinks = cleanLinks
    }

    if (body.thumbnailUrl !== undefined) {
      const thumbUrl = typeof body.thumbnailUrl === 'string' ? body.thumbnailUrl.trim() : ''
      if (thumbUrl && !isValidHttpUrl(thumbUrl)) {
        return NextResponse.json(
          { success: false, error: '"thumbnailUrl" must be a valid http(s) URL.' },
          { status: 400 },
        )
      }
      updateData.thumbnailUrl = thumbUrl
    }

    if (body.thumbnailId !== undefined) {
      updateData.thumbnail = body.thumbnailId
    }

    if (body.status !== undefined) {
      const validStatus = validateCourseStatus(body.status)
      if (!validStatus) {
        return NextResponse.json(
          { success: false, error: '"status" must be "published" or "draft".' },
          { status: 400 },
        )
      }
      updateData._status = validStatus
    }

    if (body.categories !== undefined) {
      const categories = normalizeIdArray(body.categories)
      if (categories === null) {
        return NextResponse.json(
          { success: false, error: '"categories" must be an array of IDs.' },
          { status: 400 },
        )
      }
      updateData.categories = categories
    }

    if (body.teachers !== undefined) {
      const teachers = normalizeIdArray(body.teachers)
      if (teachers === null) {
        return NextResponse.json(
          { success: false, error: '"teachers" must be an array of IDs.' },
          { status: 400 },
        )
      }
      updateData.teachers = teachers
    }

    if (body.coordinators !== undefined) {
      const coordinators = normalizeIdArray(body.coordinators)
      if (coordinators === null) {
        return NextResponse.json(
          { success: false, error: '"coordinators" must be an array of IDs.' },
          { status: 400 },
        )
      }
      updateData.coordinators = coordinators
    }

    if (body.description !== undefined) {
      if (typeof body.description === 'string') {
        updateData.description = {
          root: {
            type: 'root',
            format: '',
            indent: 0,
            version: 1,
            children: [
              {
                type: 'paragraph',
                format: '',
                indent: 0,
                version: 1,
                children: [
                  {
                    type: 'text',
                    format: 0,
                    detail: 0,
                    mode: 'normal',
                    style: '',
                    text: body.description,
                    version: 1,
                  },
                ],
                direction: 'ltr',
              },
            ],
            direction: 'ltr',
          },
        }
      } else {
        updateData.description = body.description
      }
    }

    if (body.meta !== undefined) updateData.meta = body.meta
    if (body.subjects !== undefined) {
      const { subjects, error: subjectsError } = normalizeCourseSubjectsPayload(body.subjects)
      if (subjectsError) {
        return NextResponse.json({ success: false, error: subjectsError }, { status: 400 })
      }
      updateData.subjects = subjects
      updateData.lessons = flattenSubjectsToLessons(subjects)
    } else if (body.lessons !== undefined) {
      updateData.lessons = body.lessons
      if (Array.isArray(body.lessons)) {
        updateData.subjects = buildSubjectsFromLessons(body.lessons, course.subjects)
      }
    }

    const updated = await payload.update({
      collection: 'products',
      id: course.id,
      data: updateData,
      overrideAccess: true,
      draft: false,
    })

    return NextResponse.json({
      success: true,
      message: 'Course updated successfully.',
      course: {
        id: String(updated.id),
        title: updated.title,
        slug: updated.slug,
        priceInBDT: updated.priceInBDT,
        status: updated._status,
        thumbnailUrl: (updated as any).thumbnailUrl || '',
      },
    })
  } catch (error: any) {
    console.error('API Error [PUT /api/v1/manage/courses/[id]]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update course.' },
      { status: 500 },
    )
  }
})

export const PATCH = PUT

// DELETE /api/v1/manage/courses/[id]
export const DELETE = requireAdminOrApiKey(async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  try {
    const { id } = await params
    const payload = await getPayload({ config })
    const course = await findCourse(payload, id)

    if (!course) {
      return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 })
    }

    await payload.delete({
      collection: 'products',
      id: course.id,
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      message: `Course "${course.title}" (ID: ${course.id}) deleted successfully.`,
    })
  } catch (error: any) {
    console.error('API Error [DELETE /api/v1/manage/courses/[id]]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete course.' },
      { status: 500 },
    )
  }
})
