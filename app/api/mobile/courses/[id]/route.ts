import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import cache from '@/payload/lib/cache'
import { getMobileOrWebSession } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'
import { extractCleanId } from '@/utils/extractId'
import { checkUserEnrollment } from '@/utils/enrollment'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const payload = await getPayload({ config })

    // Support lookup by either id or slug
    const byId = await payload
      .findByID({ collection: 'products', id, depth: 2, overrideAccess: true })
      .catch(() => null)
    const course: any =
      byId ||
      (
        await payload.find({
          collection: 'products',
          where: { slug: { equals: id } },
          limit: 1,
          depth: 2,
          overrideAccess: true,
        })
      ).docs[0]

    if (!course) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 }),
      )
    }

    const isPublished = course._status === 'published' || !course._status
    const auth = await getMobileOrWebSession(payload, req)
    const isAdmin = auth.user?.role === 'admin'

    if (!isPublished && !isAdmin) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 }),
      )
    }

    const courseId = extractCleanId(course.id)
    let isEnrolled = false
    let completedLessonIds: string[] = []
    let lastLessonId: string | null = null
    let lastWatchedSeconds: Record<string, number> = {}

    if (auth.user?.id) {
      isEnrolled = isAdmin || (await checkUserEnrollment(payload, auth.user.id, courseId))

      const enrollmentRes = await payload
        .find({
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
        .catch(() => ({ docs: [] }))

      const enrollment = (enrollmentRes as any).docs?.[0]
      if (enrollment && Array.isArray(enrollment.completedLessons)) {
        completedLessonIds = enrollment.completedLessons.map(String)
      }

      const cachedProgress = (await cache
        .get(`progress:${auth.user.id}:${courseId}`)
        .catch(() => null)) as any
      if (cachedProgress && typeof cachedProgress === 'object') {
        lastLessonId = cachedProgress.lastLessonId || null
        lastWatchedSeconds = cachedProgress.lastWatchedSeconds || {}
      }
    }

    const rawLessons: any[] = []
    if (Array.isArray(course.lessons) && course.lessons.length > 0) {
      rawLessons.push(...course.lessons)
    } else if (Array.isArray(course.subjects)) {
      for (const subj of course.subjects) {
        if (subj && typeof subj === 'object' && Array.isArray(subj.lessons)) {
          for (const l of subj.lessons) {
            rawLessons.push({
              ...l,
              moduleName: l.moduleName || subj.title || subj.name || 'অধ্যায়',
            })
          }
        }
      }
    }

    const chaptersSet = new Set<string>()
    const lessons = rawLessons.map((l: any, idx: number) => {
      const lessonId = String(l.id || `lesson-${idx}`)
      const moduleName = l.moduleName || 'সাধারণ ক্লাস'
      chaptersSet.add(moduleName)

      const isFreePreview = Boolean(l.isFreePreview)
      const canAccessMaterials = isFreePreview || isEnrolled

      const slideUrl =
        l.classSlideUrl ||
        (typeof l.classSlide === 'object' && l.classSlide?.url ? l.classSlide.url : null)
      const noteUrl =
        l.classNoteUrl ||
        (typeof l.classNote === 'object' && l.classNote?.url ? l.classNote.url : null)
      const questionBankUrl =
        l.questionBankUrl ||
        (typeof l.questionBank === 'object' && l.questionBank?.url ? l.questionBank.url : null)

      return {
        id: lessonId,
        lessonTitle: l.lessonTitle || l.title || `ক্লাস ${idx + 1}`,
        moduleName,
        duration: l.duration || '',
        order: typeof l.order === 'number' ? l.order : idx + 1,
        isFreePreview,
        hasSlide: Boolean(slideUrl),
        hasNote: Boolean(noteUrl),
        hasQuestionBank: Boolean(questionBankUrl),
        quranVerse: l.quranVerse || null,
        lastWatchedSecond: lastWatchedSeconds[lessonId] || 0,
        ...(canAccessMaterials
          ? {
              youtubeVideoIdOrUrl: l.youtubeVideoIdOrUrl || null,
              classSlideUrl: slideUrl,
              classNoteUrl: noteUrl,
              questionBankUrl: questionBankUrl || null,
            }
          : {}),
      }
    })

    const progress =
      lessons.length > 0
        ? Math.min(100, Math.round((completedLessonIds.length / lessons.length) * 100))
        : 0

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        course: {
          id: courseId,
          title: course.title,
          slug: course.slug,
          shortDescription: course.shortDescription || '',
          description: course.description || null,
          priceInBDT: typeof course.priceInBDT === 'number' ? course.priceInBDT : Number(course.price || 0),
          thumbnail:
            typeof course.thumbnail === 'object' && course.thumbnail?.url
              ? course.thumbnail.url
              : typeof course.image === 'object' && course.image?.url
                ? course.image.url
                : null,
          chapters: Array.from(chaptersSet),
          lessons,
        },
        ...(auth.user?.id
          ? {
              isEnrolled,
              progress,
              completedLessonIds,
              lastLessonId,
            }
          : { isEnrolled: false }),
      }),
    )
  } catch (error: any) {
    console.error('GET /api/mobile/courses/[id] error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to load course details.' },
        { status: 500 },
      ),
    )
  }
}
