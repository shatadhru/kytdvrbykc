import { notFound } from 'next/navigation'
import { headers } from 'next/headers'
import type { Metadata } from 'next'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import Header from '@/components/basic/header'
import { Footer } from '@/components/basic/footer'
import { CourseDetailView } from '@/components/basic/courses/CourseDetailView'
import ClassroomView, {
  type ClassroomClassItem,
  type ClassroomCourseItem,
} from '@/components/basic/video-player/ClassroomView'
import { encryptVideoUrl } from '@/utils/videoHash'
import { extractCleanId } from '@/utils/extractId'
import { checkUserEnrollment } from '@/utils/enrollment'
import { SiteConfig, getPageTitle } from '@/config/site'
import { getQuranVerseById } from '@/payload/data/quranVerses'
import { getRoutinesForCourseIds } from '@/payload/lib/routines'

interface Props {
  params: Promise<{ slug: string }>
  searchParams?: Promise<{ view?: string; learn?: string }>
}

async function getCourse(rawSlug: string) {
  let decodedSlug = rawSlug
  try {
    decodedSlug = decodeURIComponent(rawSlug)
  } catch {
    decodedSlug = rawSlug
  }
  const slugCandidates = Array.from(new Set([rawSlug, decodedSlug].filter(Boolean)))

  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'products',
    where: {
      and: [
        { slug: { in: slugCandidates } },
        { _status: { equals: 'published' } },
      ],
    },
    depth: 2,
    limit: 1,
    overrideAccess: true, // Server-side execution only
    select: {
      title: true,
      slug: true,
      description: true,
      overviewContent: true,
      materialLinks: true,
      archiveCourses: true,
      thumbnail: true,
      thumbnailUrl: true,
      introductoryVideo: true,
      priceInBDT: true,
      originalPriceInBDT: true,
      teachers: true,
      coordinators: true,
      categories: true,
      meta: true,
      subjects: {
        subjectName: true,
        subjectSlug: true,
        description: true,
        lessons: {
          lessonTitle: true,
          moduleName: true,
          duration: true,
          order: true,
          isFreePreview: true,
          id: true,
          youtubeVideoIdOrUrl: true,
          classSlide: true,
          classNote: true,
          classSlideUrl: true,
          classNoteUrl: true,
          questionBank: true,
          questionBankUrl: true,
          quranVersePreset: true,
          customVerseSurah: true,
          customVerseArabic: true,
          customVerseBangla: true,
        },
      },
      lessons: {
        lessonTitle: true,
        moduleName: true,
        subjectName: true,
        subjectSlug: true,
        duration: true,
        order: true,
        isFreePreview: true,
        id: true,
        youtubeVideoIdOrUrl: true,
        classSlide: true,
        classNote: true,
        classSlideUrl: true,
        classNoteUrl: true,
        questionBank: true,
        questionBankUrl: true,
        quranVersePreset: true,
        customVerseSurah: true,
        customVerseArabic: true,
        customVerseBangla: true,
      },
    },
  })

  return result.docs[0] || null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const course = await getCourse(slug)
  if (!course) return { title: 'Course Not Found' }

  const title = course.meta?.title || course.title
  const description = course.meta?.description || 'অনলাইন লাইভ ও রেকর্ডেড ক্লাস কোর্স।'

  return {
    title: getPageTitle(title),
    description,
    openGraph: {
      title: getPageTitle(title),
      description,
      siteName: SiteConfig.site.name,
      type: 'website',
    },
  }
}

export default async function CoursePage({ params, searchParams }: Props) {
  const { slug } = await params
  const query = searchParams ? await searchParams : {}
  const course = await getCourse(slug)

  if (!course) notFound()

  // 1. Verify user session and enrollment status server-side
  let isEnrolled = false
  let userId: string | undefined = undefined
  let initialCompletedLessons: string[] = []

  try {
    const payload = await getPayload({ config })
    const headersList = await headers()
    const session = await getServerSession(payload, headersList)
    userId = session?.user?.id

    if (userId) {
      const courseId = extractCleanId(course.id)
      isEnrolled = await checkUserEnrollment(payload, userId, courseId)
      if (isEnrolled) {
        const enrollmentRes = await payload.find({
          collection: 'enrollments' as any,
          where: {
            and: [
              { student: { equals: userId } },
              { course: { equals: courseId } },
              { status: { equals: 'active' } },
            ],
          },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        const enrollmentDoc = enrollmentRes.docs[0] as any
        if (enrollmentDoc && Array.isArray(enrollmentDoc.completedLessons)) {
          initialCompletedLessons = enrollmentDoc.completedLessons
        }
      }
    }
  } catch (err) {
    console.error('Error checking course enrollment:', err)
  }

  function getDocId(val: any): string | null {
    if (!val) return null
    if (typeof val === 'string' && val.length > 5 && !val.startsWith('http') && !val.startsWith('/')) {
      return val
    }
    if (typeof val === 'object' && val.id) {
      return String(val.id)
    }
    return null
  }

  // 2. Resolve class slide and note files (whether populated object, media ID string, or direct URL)
  const mediaIds: string[] = []
  for (const l of (course.lessons ?? [])) {
    const sId = getDocId(l.classSlide)
    if (sId) mediaIds.push(sId)
    const nId = getDocId(l.classNote)
    if (nId) mediaIds.push(nId)
  }

  const mediaMap: Record<string, any> = {}
  if (mediaIds.length > 0) {
    try {
      const payload = await getPayload({ config })
      const mediaDocs = await payload.find({
        collection: 'media',
        where: { id: { in: Array.from(new Set(mediaIds)) } },
        limit: mediaIds.length,
        pagination: false,
        overrideAccess: true,
      })
      for (const m of mediaDocs.docs) {
        mediaMap[String(m.id)] = m
      }
    } catch (e) {
      console.warn('Could not batch-resolve media for lessons:', e)
    }
  }

  // 3. Anti-Piracy Data Protection & Lesson Resource Mapping:
  // - Non-enrolled users: ONLY receive Demo URL (Live preview classes) and Chapter names (moduleName).
  //   Paid classes never receive video URLs or hashes.
  // - Enrolled users: Server sends tamper-proof AES-256-GCM encrypted Object Hashes (videoHash).
  const lessons: ClassroomClassItem[] = (course.lessons ?? []).map((l: any) => {
    const isFree = Boolean(l.isFreePreview)
    let videoHash: string | undefined = undefined
    let videoSource: string | undefined = undefined

    if (l.youtubeVideoIdOrUrl) {
      // 100% Anti-Piracy: Never expose raw YouTube URL to client side. Always encrypt with AES-256-GCM.
      if (isEnrolled) {
        videoHash = encryptVideoUrl(l.youtubeVideoIdOrUrl, {
          classId: l.id,
          userId,
          expiresInMs: 4 * 60 * 60 * 1000,
        })
      } else if (isFree) {
        videoHash = encryptVideoUrl(l.youtubeVideoIdOrUrl, {
          classId: l.id,
          expiresInMs: 4 * 60 * 60 * 1000,
        })
      }
    }

    // Resolve Slide & Note (Strict Anti-Piracy: strictly restricted to enrolled students only!)
    let classSlideUrl: string | undefined = undefined
    let classSlideName: string = 'Class-Slide.pptx'
    let classNoteUrl: string | undefined = undefined
    let classNoteName: string = 'Class-Note.pdf'
    let questionBankUrl: string | undefined = undefined
    let questionBankName: string = 'Question-Bank.pdf'

    if (isEnrolled) {
      const slideId = getDocId(l.classSlide)
      const slideDoc = (slideId && mediaMap[slideId]) || (typeof l.classSlide === 'object' ? l.classSlide : null)
      if (slideDoc) {
        classSlideUrl = slideDoc.url || slideDoc.cloudinary?.secure_url
        classSlideName = slideDoc.filename || slideDoc.alt || 'Class-Slide.pptx'
      } else if (typeof l.classSlideUrl === 'string' && l.classSlideUrl.trim()) {
        classSlideUrl = l.classSlideUrl.trim()
      } else if (typeof l.classSlide === 'string' && (l.classSlide.startsWith('http') || l.classSlide.startsWith('/'))) {
        classSlideUrl = l.classSlide.trim()
      }

      const noteId = getDocId(l.classNote)
      const noteDoc = (noteId && mediaMap[noteId]) || (typeof l.classNote === 'object' ? l.classNote : null)
      if (noteDoc) {
        classNoteUrl = noteDoc.url || noteDoc.cloudinary?.secure_url
        classNoteName = noteDoc.filename || noteDoc.alt || 'Class-Note.pdf'
      } else if (typeof l.classNoteUrl === 'string' && l.classNoteUrl.trim()) {
        classNoteUrl = l.classNoteUrl.trim()
      } else if (typeof l.classNote === 'string' && (l.classNote.startsWith('http') || l.classNote.startsWith('/'))) {
        classNoteUrl = l.classNote.trim()
      }

      const qbId = getDocId(l.questionBank)
      const qbDoc = (qbId && mediaMap[qbId]) || (typeof l.questionBank === 'object' ? l.questionBank : null)
      if (qbDoc) {
        questionBankUrl = qbDoc.url || qbDoc.cloudinary?.secure_url
        questionBankName = qbDoc.filename || qbDoc.alt || 'Question-Bank.pdf'
      } else if (typeof l.questionBankUrl === 'string' && l.questionBankUrl.trim()) {
        questionBankUrl = l.questionBankUrl.trim()
      } else if (typeof l.questionBank === 'string' && (l.questionBank.startsWith('http') || l.questionBank.startsWith('/'))) {
        questionBankUrl = l.questionBank.trim()
      }
    }

    // Resolve Quranic Motivational Verse (if set)
    let quranVerse: { surah: string; arabic?: string; bangla: string } | undefined = undefined
    if (l.quranVersePreset && l.quranVersePreset !== 'none') {
      if (l.quranVersePreset === 'custom') {
        if (l.customVerseBangla || l.customVerseArabic) {
          quranVerse = {
            surah: l.customVerseSurah || 'পবিত্র কুরআন',
            arabic: l.customVerseArabic || '',
            bangla: l.customVerseBangla || '',
          }
        }
      } else {
        const preset = getQuranVerseById(l.quranVersePreset)
        if (preset) {
          quranVerse = {
            surah: preset.surah,
            arabic: preset.arabic,
            bangla: preset.bangla,
          }
        }
      }
    }

    const rawSubjects = (course as any).subjects || []
    const lessonSubjectSlug = (
      l.subjectSlug ||
      (rawSubjects.find((s: any) => s.lessons?.some((sl: any) => sl.id === l.id))?.subjectSlug) ||
      l.moduleName ||
      'general'
    )
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'general'

    const lessonSubjectName =
      l.subjectName ||
      rawSubjects.find((s: any) => s.lessons?.some((sl: any) => sl.id === l.id))?.subjectName ||
      'সাধারণ বিষয়'

    return {
      id: l.id,
      title: l.lessonTitle,
      subjectSlug: lessonSubjectSlug,
      subjectName: lessonSubjectName,
      moduleName: l.moduleName,
      order: l.order,
      duration: l.duration,
      isFreePreview: isFree,
      videoHash,
      videoSource,
      classSlideUrl,
      classNoteUrl,
      questionBankUrl,
      classSlideName,
      classNoteName,
      questionBankName,
      hasSlide: Boolean(l.classSlide || l.classSlideUrl),
      hasNote: Boolean(l.classNote || l.classNoteUrl),
      hasQuestionBank: Boolean(l.questionBank || l.questionBankUrl),
      isEnrolled,
      quranVerse,
    }
  })

  // Prepare structured subjects list
  const rawSubjects = (course as any).subjects || []
  const courseSubjects = rawSubjects.map((s: any) => ({
    name: s.subjectName || 'সাধারণ বিষয়',
    slug: (s.subjectSlug || s.subjectName || 'general')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'general',
    description: s.description || null,
  }))

  if (courseSubjects.length === 0 && (course.lessons ?? []).length > 0) {
    courseSubjects.push({
      name: 'সাধারণ বিষয় (General)',
      slug: 'general',
      description: null,
    })
  }

  // Sanitize course object for CourseDetailView to prevent leaking raw URLs
  const safeLessons = (course.lessons ?? []).map((l: any, idx: number) => {
    const resolvedLesson = lessons[idx]
    return {
      id: l.id,
      lessonTitle: l.lessonTitle,
      moduleName: l.moduleName,
      subjectName: resolvedLesson?.subjectName || l.subjectName,
      subjectSlug: resolvedLesson?.subjectSlug || l.subjectSlug,
      duration: l.duration,
      order: l.order,
      isFreePreview: Boolean(l.isFreePreview),
      demoUrl:
        l.isFreePreview && l.youtubeVideoIdOrUrl
          ? encryptVideoUrl(l.youtubeVideoIdOrUrl, { classId: l.id, expiresInMs: 4 * 60 * 60 * 1000 })
          : undefined,
      classSlideUrl: isEnrolled ? resolvedLesson?.classSlideUrl : undefined,
      classNoteUrl: isEnrolled ? resolvedLesson?.classNoteUrl : undefined,
      questionBankUrl: isEnrolled ? resolvedLesson?.questionBankUrl : undefined,
      classSlideName: resolvedLesson?.classSlideName,
      classNoteName: resolvedLesson?.classNoteName,
      questionBankName: resolvedLesson?.questionBankName,
      hasNote: Boolean(l.classNote || l.classNoteUrl),
      hasSlide: Boolean(l.classSlide || l.classSlideUrl),
      hasQuestionBank: Boolean(l.questionBank || l.questionBankUrl),
      quranVerse: resolvedLesson?.quranVerse,
    }
  })

  const safeIntroductoryVideo = course.introductoryVideo
    ? encryptVideoUrl(course.introductoryVideo, { expiresInMs: 4 * 60 * 60 * 1000 })
    : undefined

  const safeMaterialLinks = Array.isArray((course as any).materialLinks)
    ? (course as any).materialLinks.map((m: any) => ({
        id: m.id ? String(m.id) : undefined,
        label: String(m.label || 'ম্যাটেরিয়াল'),
        requiresEnrollment: m.requiresEnrollment !== false,
        url: isEnrolled || m.requiresEnrollment === false ? m.url : undefined,
        locked: !isEnrolled && m.requiresEnrollment !== false,
      }))
    : []

  const safeArchiveCourses = Array.isArray((course as any).archiveCourses)
    ? (course as any).archiveCourses
        .filter((a: any) => a && typeof a === 'object')
        .map((a: any) => ({
          id: String(a.id),
          title: String(a.title || 'আর্কাইভ কোর্স'),
          slug: String(a.slug || ''),
          lessonsCount: Array.isArray(a.lessons) ? a.lessons.length : 0,
        }))
    : []

  const payloadForRoutines = await getPayload({ config })
  const courseRoutines = await getRoutinesForCourseIds(
    payloadForRoutines,
    [String(course.id)],
    { onlyActive: true }
  ).catch(() => [])

  const safeCourse = {
    ...course,
    introductoryVideo: safeIntroductoryVideo,
    lessons: safeLessons,
    subjects: courseSubjects,
    overviewContent: (course as any).overviewContent || '',
    materialLinks: safeMaterialLinks,
    archiveCourses: safeArchiveCourses,
    routines: courseRoutines,
  }

  const courseItem: ClassroomCourseItem = {
    id: String(course.id),
    title: course.title,
    slug: course.slug,
    description: course.meta?.description || '',
    subjects: courseSubjects,
  }

  // 3. Routing view decision:
  // - Enrolled students default to ClassroomView (full player & playlist & progress).
  // - Non-enrolled visitors who explicitly requested '?learn=1' enter trial ClassroomView.
  // - Explicit '?view=details' or non-enrolled visitors see CourseDetailView (overview, syllabus, pricing, AddToCart).
  const showClassroom =
    (isEnrolled && query.view !== 'details') ||
    query.learn === '1' ||
    query.learn === 'true'

  return (
    <>
      <Header />
      <main className="min-h-screen bg-background text-foreground">
        {showClassroom ? (
          <ClassroomView
            course={courseItem}
            initialClasses={lessons}
            initialCompletedLessons={initialCompletedLessons}
          />
        ) : (
          <CourseDetailView course={safeCourse as any} isEnrolled={isEnrolled} />
        )}
      </main>
      <Footer />
    </>
  )
}
