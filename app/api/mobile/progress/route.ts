import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import cache from '@/payload/lib/cache'
import { requireMobileOrWebAuth } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'
import { extractCleanId } from '@/utils/extractId'
import { checkUserEnrollment } from '@/utils/enrollment'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function POST(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const auth = await requireMobileOrWebAuth(payload, req)
    if (!auth.ok) return auth.response

    const body = await req.json().catch(() => null)
    const courseId = extractCleanId(body?.courseId)
    const lessonId = typeof body?.lessonId === 'string' ? body.lessonId.trim() : ''
    const completed = typeof body?.completed === 'boolean' ? body.completed : undefined
    const lastWatchedSecond =
      typeof body?.lastWatchedSecond === 'number' && body.lastWatchedSecond >= 0
        ? Math.floor(body.lastWatchedSecond)
        : undefined

    if (!courseId || !lessonId) {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'courseId and lessonId are required.' },
          { status: 400 },
        ),
      )
    }

    const isEnrolled =
      auth.user.role === 'admin' || (await checkUserEnrollment(payload, auth.user.id, courseId))

    if (!isEnrolled) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'Not enrolled in this course.' }, { status: 403 }),
      )
    }

    const course: any = await payload
      .findByID({ collection: 'products', id: courseId, depth: 1, overrideAccess: true })
      .catch(() => null)

    const directCount = Array.isArray(course?.lessons) ? course.lessons.length : 0
    const subjectCount = Array.isArray(course?.subjects)
      ? course.subjects.reduce((s: number, sub: any) => s + (Array.isArray(sub?.lessons) ? sub.lessons.length : 0), 0)
      : 0
    const totalLessons = Math.max(1, directCount > 0 ? directCount : subjectCount)

    const enrollmentRes = await payload.find({
      collection: 'enrollments' as any,
      where: {
        and: [
          { student: { equals: auth.user.id } },
          { course: { equals: courseId } },
          { status: { equals: 'active' } },
        ],
      },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })

    let enrollment: any = enrollmentRes.docs[0]
    if (!enrollment) {
      enrollment = await payload.create({
        collection: 'enrollments' as any,
        data: {
          student: auth.user.id,
          course: courseId,
          status: 'active',
          completedLessons: [],
        },
        overrideAccess: true,
      })
    }

    const completedSet = new Set<string>(
      Array.isArray(enrollment.completedLessons) ? enrollment.completedLessons.map(String) : [],
    )

    if (completed === true) completedSet.add(lessonId)
    else if (completed === false) completedSet.delete(lessonId)
    else {
      if (completedSet.has(lessonId)) completedSet.delete(lessonId)
      else completedSet.add(lessonId)
    }

    const updatedIds = Array.from(completedSet)
    await payload.update({
      collection: 'enrollments' as any,
      id: enrollment.id,
      data: { completedLessons: updatedIds },
      overrideAccess: true,
    })

    const progressKey = `progress:${auth.user.id}:${courseId}`
    const existingProgress = ((await cache.get(progressKey).catch(() => null)) as any) || {}
    const nextWatchedMap = {
      ...(existingProgress.lastWatchedSeconds || {}),
      ...(typeof lastWatchedSecond === 'number' ? { [lessonId]: lastWatchedSecond } : {}),
    }

    await cache
      .set(
        progressKey,
        {
          lastLessonId: lessonId,
          lastWatchedSeconds: nextWatchedMap,
          updatedAt: new Date().toISOString(),
        },
        60 * 60 * 24 * 180,
      )
      .catch(() => {})

    const progress = Math.min(100, Math.round((updatedIds.length / totalLessons) * 100))

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        courseId,
        lessonId,
        completed: completedSet.has(lessonId),
        completedLessonIds: updatedIds,
        progress,
        lastLessonId: lessonId,
        lastWatchedSecond: nextWatchedMap[lessonId] ?? 0,
      }),
    )
  } catch (error: any) {
    console.error('POST /api/mobile/progress error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to update progress.' },
        { status: 500 },
      ),
    )
  }
}
