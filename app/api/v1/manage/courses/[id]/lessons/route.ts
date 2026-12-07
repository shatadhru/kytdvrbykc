import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import {
  buildSubjectsFromLessons,
  isSafeVideoIdOrUrl,
  isValidHttpUrl,
  parseJsonBody,
  sanitizeSlug,
} from '@/lib/manageCourseValidation'
import crypto from 'crypto'

export const OPTIONS = handleManageOptions

async function findCourse(payload: any, idOrSlug: string) {
  try {
    const doc = await payload.findByID({
      collection: 'products',
      id: idOrSlug,
      depth: 1,
      overrideAccess: true,
    })
    if (doc) return doc
  } catch {}

  const bySlug = await payload.find({
    collection: 'products',
    where: { slug: { equals: idOrSlug } },
    limit: 1,
    depth: 1,
    overrideAccess: true,
  })

  return bySlug.docs[0] || null
}

// GET /api/v1/manage/courses/[id]/lessons
export const GET = requireAdminOrApiKey(async (_req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  try {
    const { id } = await params
    const payload = await getPayload({ config })
    const course = await findCourse(payload, id)

    if (!course) {
      return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 })
    }

    const lessons = (Array.isArray(course.lessons) ? [...course.lessons] : []).sort(
      (a: any, b: any) => (a.order || 0) - (b.order || 0),
    )

    return NextResponse.json({
      success: true,
      courseId: String(course.id),
      courseTitle: course.title,
      totalLessons: lessons.length,
      lessons,
    })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/courses/[id]/lessons]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch course lessons.' },
      { status: 500 },
    )
  }
})

// POST /api/v1/manage/courses/[id]/lessons
export const POST = requireAdminOrApiKey(async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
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
    const lessonTitle = typeof body?.lessonTitle === 'string' ? body.lessonTitle.trim() : ''

    if (!lessonTitle || lessonTitle.length > 200) {
      return NextResponse.json(
        { success: false, error: '"lessonTitle" is required and must be 1–200 characters.' },
        { status: 400 },
      )
    }

    const existingLessons = Array.isArray(course.lessons) ? [...course.lessons] : []
    const newLessonId =
      typeof body?.id === 'string' && body.id.trim()
        ? body.id.trim()
        : crypto.randomBytes(12).toString('hex')

    const subjectName =
      typeof body?.subjectName === 'string' && body.subjectName.trim()
        ? body.subjectName.trim()
        : 'General'

    const parsedOrder = Number(body?.order)
    const order =
      Number.isFinite(parsedOrder) && parsedOrder >= 1
        ? parsedOrder
        : existingLessons.length + 1

    const videoValue =
      typeof body?.youtubeVideoIdOrUrl === 'string'
        ? body.youtubeVideoIdOrUrl.trim()
        : typeof body?.youtubeUrl === 'string'
          ? body.youtubeUrl.trim()
          : ''
    if (videoValue && !isSafeVideoIdOrUrl(videoValue)) {
      return NextResponse.json(
        { success: false, error: '"youtubeVideoIdOrUrl" must be a valid http(s) URL or video ID.' },
        { status: 400 },
      )
    }

    const slideUrl = typeof body?.classSlideUrl === 'string' ? body.classSlideUrl.trim() : ''
    if (slideUrl && !isValidHttpUrl(slideUrl)) {
      return NextResponse.json(
        { success: false, error: '"classSlideUrl" must be a valid http(s) URL.' },
        { status: 400 },
      )
    }

    const noteUrl = typeof body?.classNoteUrl === 'string' ? body.classNoteUrl.trim() : ''
    if (noteUrl && !isValidHttpUrl(noteUrl)) {
      return NextResponse.json(
        { success: false, error: '"classNoteUrl" must be a valid http(s) URL.' },
        { status: 400 },
      )
    }

    const newLesson: any = {
      id: newLessonId,
      lessonTitle,
      moduleName:
        typeof body?.moduleName === 'string' && body.moduleName.trim()
          ? body.moduleName.trim()
          : 'General',
      subjectName,
      subjectSlug: sanitizeSlug(
        typeof body?.subjectSlug === 'string' && body.subjectSlug.trim()
          ? body.subjectSlug
          : subjectName,
      ) || 'general',
      duration:
        typeof body?.duration === 'string' && body.duration.trim()
          ? body.duration.trim()
          : '45m',
      order,
      isFreePreview: Boolean(body?.isFreePreview),
      youtubeVideoIdOrUrl: videoValue,
      classSlideUrl: slideUrl,
      classNoteUrl: noteUrl,
      quranVersePreset:
        typeof body?.quranVersePreset === 'string' && body.quranVersePreset.trim()
          ? body.quranVersePreset.trim()
          : 'none',
    }

    existingLessons.push(newLesson)
    existingLessons.sort((a: any, b: any) => (a.order || 0) - (b.order || 0))

    const updated = await payload.update({
      collection: 'products',
      id: course.id,
      data: {
        lessons: existingLessons,
        subjects: buildSubjectsFromLessons(existingLessons, course.subjects),
      } as any,
      overrideAccess: true,
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Lesson added successfully.',
        lesson: newLesson,
        totalLessons: (updated.lessons as any[])?.length || existingLessons.length,
      },
      { status: 201 },
    )
  } catch (error: any) {
    console.error('API Error [POST /api/v1/manage/courses/[id]/lessons]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to add lesson.' },
      { status: 500 },
    )
  }
})

// PUT / PATCH /api/v1/manage/courses/[id]/lessons — Bulk reorder lessons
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
    const orderedIds = Array.isArray(body?.orderedLessonIds)
      ? body.orderedLessonIds.map((x: unknown) => String(x))
      : null

    if (!orderedIds || orderedIds.length === 0) {
      return NextResponse.json(
        { success: false, error: '"orderedLessonIds" array is required.' },
        { status: 400 },
      )
    }

    const existingLessons = Array.isArray(course.lessons) ? [...course.lessons] : []
    const orderMap = new Map<string, number>()
    orderedIds.forEach((lessonId: string, idx: number) => {
      if (!orderMap.has(lessonId)) {
        orderMap.set(lessonId, idx + 1)
      }
    })

    const reordered = existingLessons
      .map((lesson: any, idx: number) => ({
        ...lesson,
        order: orderMap.get(String(lesson.id)) ?? orderedIds.length + idx + 1,
      }))
      .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
      .map((lesson: any, idx: number) => ({
        ...lesson,
        order: idx + 1,
      }))

    await payload.update({
      collection: 'products',
      id: course.id,
      data: {
        lessons: reordered,
        subjects: buildSubjectsFromLessons(reordered, course.subjects),
      } as any,
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      message: 'Lessons reordered successfully.',
      lessons: reordered,
    })
  } catch (error: any) {
    console.error('API Error [PUT /api/v1/manage/courses/[id]/lessons]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to reorder lessons.' },
      { status: 500 },
    )
  }
})

export const PATCH = PUT
