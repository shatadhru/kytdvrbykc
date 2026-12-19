import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'
import { extractYouTubeVideoId, isSafeHttpUrl } from '@/payload/lib/ai/parseAdminClassInput'

export const dynamic = 'force-dynamic'
export const OPTIONS = handleManageOptions

export const GET = requireAdminOrApiKey(async () => {
  try {
    const payload = await getPayload({ config })
    const [subjectsRes, coursesRes] = await Promise.all([
      payload.find({
        collection: 'subjects' as any,
        sort: 'order',
        limit: 100,
        depth: 0,
        select: { name: true, slug: true },
        overrideAccess: true,
      }),
      payload.find({
        collection: 'products',
        sort: '-updatedAt',
        limit: 100,
        depth: 0,
        select: { title: true, slug: true },
        overrideAccess: true,
      }),
    ])

    return NextResponse.json({
      success: true,
      subjects: (subjectsRes.docs as any[]).map((s) => ({
        id: String(s.id),
        name: String(s.name || 'বিষয়'),
        slug: String(s.slug || ''),
      })),
      courses: (coursesRes.docs as any[]).map((c) => ({
        id: String(c.id),
        title: String(c.title || 'কোর্স'),
        slug: String(c.slug || ''),
      })),
    })
  } catch (err: any) {
    console.error('GET /api/v1/manage/ai-classes error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'ডেটা লোড করা যায়নি।' },
      { status: 500 }
    )
  }
})

export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON' }, { status: 400 })
    }

    const d = parsed.data
    const subjectId = typeof d.subjectId === 'string' && d.subjectId.trim() ? d.subjectId.trim() : null
    const customSubjectName =
      typeof d.customSubjectName === 'string' ? d.customSubjectName.trim().slice(0, 120) : ''
    const courseIds = Array.isArray(d.courseIds)
      ? Array.from(new Set(d.courseIds.map((id: any) => String(id || '').trim()).filter(Boolean))).slice(0, 100)
      : []

    if (!subjectId && !customSubjectName && courseIds.length === 0) {
      return NextResponse.json(
        { success: false, error: 'কমপক্ষে একটি সাবজেক্ট অথবা কোর্স নির্বাচন করুন।' },
        { status: 400 }
      )
    }

    const rawClasses = Array.isArray(d.classes) ? d.classes.slice(0, 40) : []
    if (rawClasses.length === 0) {
      return NextResponse.json({ success: false, error: 'যুক্ত করার জন্য কোনো ক্লাস নেই।' }, { status: 400 })
    }

    const validatedLessons: Array<{
      lessonTitle: string
      moduleName: string
      youtubeVideoIdOrUrl: string
      classSlideUrl: string
      duration: string
      isFreePreview: boolean
      subjectName?: string
      subjectSlug?: string
    }> = []

    for (const item of rawClasses) {
      const lessonTitle = String(item?.lessonTitle || '').trim().slice(0, 160)
      const videoRaw = String(item?.youtubeVideoIdOrUrl || '').trim()
      const slideRaw = String(item?.classSlideUrl || '').trim()

      if (!lessonTitle) {
        return NextResponse.json({ success: false, error: 'প্রতিটি ক্লাসের নাম দিতে হবে।' }, { status: 400 })
      }
      if (videoRaw && !extractYouTubeVideoId(videoRaw) && !isSafeHttpUrl(videoRaw)) {
        return NextResponse.json(
          { success: false, error: `"${lessonTitle}" এর YouTube URL সঠিক নয়।` },
          { status: 400 }
        )
      }
      if (slideRaw && !isSafeHttpUrl(slideRaw)) {
        return NextResponse.json(
          { success: false, error: `"${lessonTitle}" এর Slide URL সঠিক http(s) লিংক হতে হবে।` },
          { status: 400 }
        )
      }

      validatedLessons.push({
        lessonTitle,
        moduleName: String(item?.moduleName || '').trim().slice(0, 120),
        youtubeVideoIdOrUrl: videoRaw,
        classSlideUrl: slideRaw,
        duration: String(item?.duration || '').trim().slice(0, 40),
        isFreePreview: Boolean(item?.isFreePreview),
      })
    }

    const payload = await getPayload({ config })
    let updatedSubjectName = customSubjectName
    let updatedCoursesCount = 0

    // 1. If Master Subject selected, append to Subject (which cascades to linked courses)
    if (subjectId) {
      const subjDoc: any = await payload
        .findByID({ collection: 'subjects' as any, id: subjectId, depth: 0, overrideAccess: true })
        .catch(() => null)
      if (!subjDoc) {
        return NextResponse.json({ success: false, error: 'নির্বাচিত সাবজেক্ট পাওয়া যায়নি।' }, { status: 404 })
      }
      updatedSubjectName = String(subjDoc.name || customSubjectName || 'সাধারণ বিষয়')
      const existingLessons = Array.isArray(subjDoc.lessons) ? subjDoc.lessons : []
      const baseOrder = existingLessons.length
      const toAppend = validatedLessons.map((l, idx) => ({
        ...l,
        subjectName: updatedSubjectName,
        subjectSlug: String(subjDoc.slug || ''),
        order: baseOrder + idx + 1,
      }))

      await payload.update({
        collection: 'subjects' as any,
        id: subjectId,
        data: { lessons: [...existingLessons, ...toAppend] } as any,
        overrideAccess: true,
      })
    }

    // 2. If Bulk Courses selected, ensure each course has the classes under the chosen subject (or custom)
    if (courseIds.length > 0) {
      const subjLabel = updatedSubjectName || 'সাধারণ বিষয়'
      const subjSlug = subjLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'general'

      for (const cid of courseIds) {
        const courseDoc: any = await payload
          .findByID({ collection: 'products', id: cid, depth: 0, overrideAccess: true })
          .catch(() => null)
        if (!courseDoc) continue

        const existingSubjects = Array.isArray(courseDoc.subjects) ? [...courseDoc.subjects] : []
        const targetIdx = existingSubjects.findIndex(
          (s: any) =>
            (subjectId && String(typeof s.subjectRef === 'object' ? s.subjectRef?.id : s.subjectRef) === subjectId) ||
            String(s.subjectName || '').trim().toLowerCase() === subjLabel.toLowerCase()
        )

        if (targetIdx >= 0) {
          // If subjectId was already updated above and overrideSubjectLessons is false, avoid duplicating
          const targetSub = existingSubjects[targetIdx]
          if (subjectId && !targetSub.overrideSubjectLessons) {
            updatedCoursesCount++
            continue
          }
          const subLessons = Array.isArray(targetSub.lessons) ? targetSub.lessons : []
          const baseOrder = subLessons.length
          existingSubjects[targetIdx] = {
            ...targetSub,
            lessons: [
              ...subLessons,
              ...validatedLessons.map((l, idx) => ({
                ...l,
                subjectName: subjLabel,
                subjectSlug: subjSlug,
                order: baseOrder + idx + 1,
              })),
            ],
          }
        } else {
          existingSubjects.push({
            ...(subjectId ? { subjectRef: subjectId } : {}),
            subjectName: subjLabel,
            subjectSlug: subjSlug,
            overrideSubjectLessons: !subjectId,
            lessons: validatedLessons.map((l, idx) => ({
              ...l,
              subjectName: subjLabel,
              subjectSlug: subjSlug,
              order: idx + 1,
            })),
          })
        }

        await payload.update({
          collection: 'products',
          id: cid,
          data: { subjects: existingSubjects } as any,
          overrideAccess: true,
        })
        updatedCoursesCount++
      }
    }

    return NextResponse.json({
      success: true,
      message: `${validatedLessons.length}টি ক্লাস সফলভাবে যুক্ত হয়েছে!`,
      addedCount: validatedLessons.length,
      updatedCoursesCount,
    })
  } catch (err: any) {
    console.error('POST /api/v1/manage/ai-classes error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'ক্লাস যুক্ত করা যায়নি।' },
      { status: 500 }
    )
  }
})
