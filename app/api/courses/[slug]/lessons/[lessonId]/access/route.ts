import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getMobileOrWebSession } from '@/payload/lib/mobileAuth'
import { withMobileCors } from '@/payload/lib/mobileCors'
import { encryptVideoUrl } from '@/utils/videoHash'
import { extractCleanId } from '@/utils/extractId'
import { checkUserEnrollment } from '@/utils/enrollment'

// shortcut: no rate-limit here; add one if abuse is detected in prod logs.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string; lessonId: string }> },
) {
  try {
    const { slug, lessonId } = await params
    const payload = await getPayload({ config })

    // 1. Fetch course with ONLY the lessons array (admin context to read the video URL)
    const result = await payload.find({
      collection: 'products',
      where: { slug: { equals: slug } },
      limit: 1,
      depth: 0,
      overrideAccess: true, // we perform our own enrollment check below
    })

    const course = result.docs[0]
    if (!course) {
      return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 })
    }

    // 2. Locate the requested lesson
    const lesson = (course.lessons ?? []).find((l: any) => l.id === lessonId)
    if (!lesson) {
      return NextResponse.json({ success: false, error: 'Lesson not found.' }, { status: 404 })
    }

    // 3. Check access: isFreePreview OR enrolled (paid order containing this product)
    const isFree = Boolean(lesson.isFreePreview)
    let isEnrolled = false
    let userId: string | undefined

    if (!isFree) {
      const auth = await getMobileOrWebSession(payload, req)
      if (!auth.user?.id) {
        return withMobileCors(
          req,
          NextResponse.json(
            { success: false, error: auth.errorMessage || 'Login required to access this lesson.' },
            { status: auth.errorStatus || 401 },
          ),
        )
      }
      userId = auth.user.id

      // Check enrollment in enrollments collection (with fallback to paid orders)
      const courseId = extractCleanId(course.id)
      isEnrolled = auth.user.role === 'admin' || (await checkUserEnrollment(payload, userId, courseId))

      if (!isEnrolled) {
        return withMobileCors(
          req,
          NextResponse.json(
            { success: false, error: 'You are not enrolled in this course.' },
            { status: 403 },
          ),
        )
      }
    }

    // 4. Video URL must exist
    const rawUrl: string = lesson.youtubeVideoIdOrUrl ?? ''
    if (!rawUrl) {
      return NextResponse.json(
        { success: false, error: 'Video not available for this lesson.' },
        { status: 404 },
      )
    }

    // 5. Issue a time-limited AES-256-GCM encrypted token (4 hours, user-bound if authenticated)
    const token = encryptVideoUrl(rawUrl, {
      classId: lessonId,
      userId,          // undefined for free-preview — no user binding
      expiresInMs: 4 * 60 * 60 * 1000,
    })

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        token,
        lessonId,
        isFreePreview: isFree,
      }),
    )
  } catch (error: any) {
    console.error('GET /api/courses/[slug]/lessons/[lessonId]/access error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Internal server error.' },
      { status: 500 },
    )
  }
}

