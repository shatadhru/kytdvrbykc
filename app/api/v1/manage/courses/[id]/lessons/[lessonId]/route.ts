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

// GET /api/v1/manage/courses/[id]/lessons/[lessonId]
export const GET = requireAdminOrApiKey(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string; lessonId: string }> }) => {
    try {
      const { id, lessonId } = await params
      const payload = await getPayload({ config })
      const course = await findCourse(payload, id)

      if (!course) {
        return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 })
      }

      const lessons = Array.isArray(course.lessons) ? course.lessons : []
      const lesson = lessons.find((l: any) => String(l.id) === String(lessonId))

      if (!lesson) {
        return NextResponse.json(
          { success: false, error: 'Lesson not found in this course.' },
          { status: 404 },
        )
      }

      return NextResponse.json({
        success: true,
        courseId: String(course.id),
        courseTitle: course.title,
        lesson,
      })
    } catch (error: any) {
      console.error('API Error [GET /api/v1/manage/courses/[id]/lessons/[lessonId]]:', error)
      return NextResponse.json(
        { success: false, error: error?.message || 'Failed to fetch lesson.' },
        { status: 500 },
      )
    }
  },
)

// PUT / PATCH /api/v1/manage/courses/[id]/lessons/[lessonId]
export const PUT = requireAdminOrApiKey(
  async (req: NextRequest, { params }: { params: Promise<{ id: string; lessonId: string }> }) => {
    try {
      const { id, lessonId } = await params
      const payload = await getPayload({ config })
      const course = await findCourse(payload, id)

      if (!course) {
        return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 })
      }

      const lessons = Array.isArray(course.lessons) ? [...course.lessons] : []
      const index = lessons.findIndex((l: any) => String(l.id) === String(lessonId))

      if (index === -1) {
        return NextResponse.json(
          { success: false, error: 'Lesson not found in this course.' },
          { status: 404 },
        )
      }

      const parsedBody = await parseJsonBody(req)
      if (!parsedBody.data) {
        return NextResponse.json(
          { success: false, error: parsedBody.error || 'Invalid JSON request body.' },
          { status: 400 },
        )
      }
      const body = parsedBody.data
      const target = lessons[index]

      if (body.lessonTitle !== undefined) {
        const title = typeof body.lessonTitle === 'string' ? body.lessonTitle.trim() : ''
        if (!title || title.length > 200) {
          return NextResponse.json(
            { success: false, error: '"lessonTitle" must be 1–200 characters.' },
            { status: 400 },
          )
        }
      }

      if (body.order !== undefined) {
        const ord = Number(body.order)
        if (!Number.isFinite(ord) || ord < 1) {
          return NextResponse.json(
            { success: false, error: '"order" must be a positive number.' },
            { status: 400 },
          )
        }
      }

      const rawVideo =
        body.youtubeVideoIdOrUrl !== undefined
          ? String(body.youtubeVideoIdOrUrl).trim()
          : body.youtubeUrl !== undefined
            ? String(body.youtubeUrl).trim()
            : undefined
      if (rawVideo !== undefined && rawVideo && !isSafeVideoIdOrUrl(rawVideo)) {
        return NextResponse.json(
          { success: false, error: '"youtubeVideoIdOrUrl" must be a valid http(s) URL or video ID.' },
          { status: 400 },
        )
      }

      const rawSlide = body.classSlideUrl !== undefined ? String(body.classSlideUrl).trim() : undefined
      if (rawSlide !== undefined && rawSlide && !isValidHttpUrl(rawSlide)) {
        return NextResponse.json(
          { success: false, error: '"classSlideUrl" must be a valid http(s) URL.' },
          { status: 400 },
        )
      }

      const rawNote = body.classNoteUrl !== undefined ? String(body.classNoteUrl).trim() : undefined
      if (rawNote !== undefined && rawNote && !isValidHttpUrl(rawNote)) {
        return NextResponse.json(
          { success: false, error: '"classNoteUrl" must be a valid http(s) URL.' },
          { status: 400 },
        )
      }

      const updatedLesson = {
        ...target,
        ...(body.lessonTitle !== undefined && { lessonTitle: String(body.lessonTitle).trim() }),
        ...(body.moduleName !== undefined && { moduleName: String(body.moduleName).trim() }),
        ...(body.subjectName !== undefined && { subjectName: String(body.subjectName).trim() }),
        ...(body.subjectSlug !== undefined && {
          subjectSlug: sanitizeSlug(String(body.subjectSlug)) || 'general',
        }),
        ...(body.duration !== undefined && { duration: String(body.duration).trim() }),
        ...(body.order !== undefined && { order: Number(body.order) }),
        ...(body.isFreePreview !== undefined && { isFreePreview: Boolean(body.isFreePreview) }),
        ...(rawVideo !== undefined && { youtubeVideoIdOrUrl: rawVideo }),
        ...(rawSlide !== undefined && { classSlideUrl: rawSlide }),
        ...(rawNote !== undefined && { classNoteUrl: rawNote }),
        ...(body.quranVersePreset !== undefined && {
          quranVersePreset: String(body.quranVersePreset).trim(),
        }),
      }

      lessons[index] = updatedLesson
      lessons.sort((a: any, b: any) => (a.order || 0) - (b.order || 0))

      await payload.update({
        collection: 'products',
        id: course.id,
        data: {
          lessons,
          subjects: buildSubjectsFromLessons(lessons, course.subjects),
        } as any,
        overrideAccess: true,
      })

      return NextResponse.json({
        success: true,
        message: 'Lesson updated successfully.',
        lesson: updatedLesson,
      })
    } catch (error: any) {
      console.error('API Error [PUT /api/v1/manage/courses/[id]/lessons/[lessonId]]:', error)
      return NextResponse.json(
        { success: false, error: error?.message || 'Failed to update lesson.' },
        { status: 500 },
      )
    }
  },
)

export const PATCH = PUT

// DELETE /api/v1/manage/courses/[id]/lessons/[lessonId]
export const DELETE = requireAdminOrApiKey(
  async (_req: NextRequest, { params }: { params: Promise<{ id: string; lessonId: string }> }) => {
    try {
      const { id, lessonId } = await params
      const payload = await getPayload({ config })
      const course = await findCourse(payload, id)

      if (!course) {
        return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 })
      }

      const lessons = Array.isArray(course.lessons) ? [...course.lessons] : []
      const filtered = lessons
        .filter((l: any) => String(l.id) !== String(lessonId))
        .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
        .map((l: any, idx: number) => ({ ...l, order: idx + 1 }))

      if (filtered.length === lessons.length) {
        return NextResponse.json(
          { success: false, error: 'Lesson not found in this course.' },
          { status: 404 },
        )
      }

      await payload.update({
        collection: 'products',
        id: course.id,
        data: {
          lessons: filtered,
          subjects: buildSubjectsFromLessons(filtered, course.subjects),
        } as any,
        overrideAccess: true,
      })

      return NextResponse.json({
        success: true,
        message: `Lesson (ID: ${lessonId}) deleted successfully from course "${course.title}".`,
        remainingLessons: filtered.length,
      })
    } catch (error: any) {
      console.error('API Error [DELETE /api/v1/manage/courses/[id]/lessons/[lessonId]]:', error)
      return NextResponse.json(
        { success: false, error: error?.message || 'Failed to delete lesson.' },
        { status: 500 },
      )
    }
  },
)
