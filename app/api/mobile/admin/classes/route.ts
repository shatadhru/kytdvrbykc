import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireMobileOrWebAuth } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'
import { isSafeVideoIdOrUrl, isValidHttpUrl } from '@/lib/manageCourseValidation'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

/**
 * POST /api/mobile/admin/classes
 * Allows an authenticated Admin user (verified server-side via Bearer or cookie session)
 * to add a class/lesson to any course directly from the Mobile App.
 */
export async function POST(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const auth = await requireMobileOrWebAuth(payload, req)
    if (!auth.ok) return auth.response

    if (auth.user.role !== 'admin') {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'শুধুমাত্র অ্যাডমিন নতুন ক্লাস যুক্ত করতে পারবেন।' },
          { status: 403 },
        ),
      )
    }

    const body = await req.json().catch(() => ({}))
    const courseId = String(body.courseId || '').trim()
    const lessonTitle = String(body.lessonTitle || '').trim()
    const moduleName = String(body.moduleName || 'অধ্যায় ১').trim()
    const duration = String(body.duration || '45m').trim()
    const youtubeVideoIdOrUrl = String(body.youtubeVideoIdOrUrl || '').trim()
    const classSlideUrl = String(body.classSlideUrl || '').trim()
    const classNoteUrl = String(body.classNoteUrl || '').trim()
    const questionBankUrl = String(body.questionBankUrl || '').trim()
    const isFreePreview = Boolean(body.isFreePreview)

    if (!courseId || !lessonTitle) {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'কোর্স এবং ক্লাসের শিরোনাম দেওয়া আবশ্যক।' },
          { status: 400 },
        ),
      )
    }

    if (youtubeVideoIdOrUrl && !isSafeVideoIdOrUrl(youtubeVideoIdOrUrl)) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'ভিডিও লিংক বা YouTube ID সঠিক নয়।' }, { status: 400 }),
      )
    }
    if (classSlideUrl && !isValidHttpUrl(classSlideUrl)) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'স্লাইড লিংক সঠিক নয়।' }, { status: 400 }),
      )
    }
    if (classNoteUrl && !isValidHttpUrl(classNoteUrl)) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'নোট লিংক সঠিক নয়।' }, { status: 400 }),
      )
    }
    if (questionBankUrl && !isValidHttpUrl(questionBankUrl)) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'প্রশ্নব্যাঙ্ক লিংক সঠিক নয়।' }, { status: 400 }),
      )
    }

    const course: any = await payload
      .findByID({
        collection: 'products',
        id: courseId,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null)

    if (!course) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'কোর্স পাওয়া যায়নি।' }, { status: 404 }),
      )
    }

    const existingLessons = Array.isArray(course.lessons) ? course.lessons : []
    const newLesson = {
      lessonTitle,
      moduleName,
      duration,
      order: existingLessons.length + 1,
      isFreePreview,
      youtubeVideoIdOrUrl,
      classSlideUrl,
      classNoteUrl,
      questionBankUrl,
    }

    await payload.update({
      collection: 'products',
      id: courseId,
      data: {
        lessons: [...existingLessons, newLesson],
      } as any,
      overrideAccess: true,
    })

    return withMobileCors(
      req,
      NextResponse.json(
        {
          success: true,
          message: `"${lessonTitle}" ক্লাসটি সফলভাবে যুক্ত হয়েছে!`,
          lesson: newLesson,
        },
        { status: 201 },
      ),
    )
  } catch (err: any) {
    console.error('POST /api/mobile/admin/classes error:', err)
    return withMobileCors(
      req,
      NextResponse.json({ success: false, error: 'ক্লাস যুক্ত করা যায়নি।' }, { status: 500 }),
    )
  }
}
