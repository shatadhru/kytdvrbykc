import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'
import { parseRoutineLines, sanitizeRoutineEntries, serializeRoutineDoc } from '@/payload/lib/routines'
import { extractCloudinarySecureUrl } from '@/utils/cloudinary'
import { SiteConfig } from '@/config/site'

export const dynamic = 'force-dynamic'
export const OPTIONS = handleManageOptions

function sanitizeCourseIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return Array.from(
    new Set(
      raw
        .map((id) => String(id || '').trim())
        .filter((id) => id.length > 0 && id.length <= 64)
    )
  ).slice(0, 100)
}

export const GET = requireAdminOrApiKey(async () => {
  try {
    const payload = await getPayload({ config })
    const [routinesRes, coursesRes, siteSettings, aiSettings] = await Promise.all([
      payload.find({
        collection: 'course-routines' as any,
        sort: '-updatedAt',
        limit: 100,
        depth: 1,
        overrideAccess: true,
      }),
      payload.find({
        collection: 'products',
        limit: 100,
        depth: 0,
        sort: '-updatedAt',
        select: { title: true, slug: true, _status: true },
        overrideAccess: true,
      }),
      payload.findGlobal({ slug: 'site-settings', depth: 1, overrideAccess: true }).catch(() => null),
      payload.findGlobal({ slug: 'ai-settings', depth: 0, overrideAccess: true }).catch(() => null),
    ])

    const routines = (routinesRes.docs as any[]).map(serializeRoutineDoc)
    const courses = (coursesRes.docs as any[]).map((c) => ({
      id: String(c.id),
      title: String(c.title || 'কোর্স'),
      slug: String(c.slug || ''),
      status: String(c._status || 'published'),
    }))

    const logoUrl =
      extractCloudinarySecureUrl((siteSettings as any)?.logo) ||
      extractCloudinarySecureUrl((siteSettings as any)?.logoUrl) ||
      null

    const contactPhone = String(
      (aiSettings as any)?.missingMaterialWhatsapp ||
        (aiSettings as any)?.technicalWhatsapp ||
        (siteSettings as any)?.support?.whatsapp ||
        '01892935949'
    ).trim()
    const websiteHost = (process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || 'https://delowarsir.io')
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '') || 'delowarsir.io'

    return NextResponse.json({
      success: true,
      routines,
      courses,
      brand: {
        name: String((siteSettings as any)?.siteName || SiteConfig.site.name),
        tagline: SiteConfig.site.tagline,
        logoUrl,
        websiteHost,
        contactPhone,
      },
    })
  } catch (err: any) {
    console.error('GET /api/v1/manage/routines error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'রুটিন লোড করা যায়নি।' },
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
    const title = String(d.title || '').trim().slice(0, 160)
    const routineType = d.routineType === 'permanent' ? 'permanent' : 'monthly'
    const monthLabel = String(d.monthLabel || '').trim().slice(0, 80)
    const courseIds = sanitizeCourseIds(
      Array.isArray(d.courseIds)
        ? d.courseIds
        : Array.isArray(d.courses)
        ? d.courses
        : d.courseId
        ? [d.courseId]
        : []
    )
    const directEntries = sanitizeRoutineEntries(d.entries)
    const parsedFromText =
      directEntries.length === 0 && typeof d.rawText === 'string' && d.rawText.trim()
        ? parseRoutineLines(d.rawText, typeof d.defaultTimeSlot === 'string' && d.defaultTimeSlot.trim() ? d.defaultTimeSlot.trim() : 'রাত ৮:৩০')
        : []
    const entries = directEntries.length > 0 ? directEntries : parsedFromText
    const imageUrl = typeof d.imageUrl === 'string' ? d.imageUrl.trim().slice(0, 600) : ''
    const imageId = typeof d.imageId === 'string' && d.imageId.trim() ? d.imageId.trim() : null

    if (!title) {
      return NextResponse.json({ success: false, error: 'রুটিনের শিরোনাম দিন।' }, { status: 400 })
    }
    if (courseIds.length === 0) {
      return NextResponse.json({ success: false, error: 'অন্তত একটি কোর্স নির্বাচন করুন।' }, { status: 400 })
    }
    if (entries.length === 0 && !imageUrl && !imageId) {
      return NextResponse.json(
        { success: false, error: 'অন্তত একটি ক্লাস শিডিউল যোগ করুন অথবা রুটিন ছবি আপলোড করুন।' },
        { status: 400 }
      )
    }

    const payload = await getPayload({ config })
    const created = await payload.create({
      collection: 'course-routines' as any,
      data: {
        title,
        routineType,
        monthLabel,
        courses: courseIds,
        isActive: d.isActive !== false,
        notes: String(d.notes || '').trim().slice(0, 600),
        routineImage: imageId || undefined,
        routineImageUrl: imageUrl || undefined,
        entries,
      } as any,
      overrideAccess: true,
    })

    const populated = await payload.findByID({
      collection: 'course-routines' as any,
      id: created.id,
      depth: 1,
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      message: 'নতুন রুটিন সফলভাবে তৈরি হয়েছে!',
      routine: serializeRoutineDoc(populated),
    })
  } catch (err: any) {
    console.error('POST /api/v1/manage/routines error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'রুটিন তৈরি করা যায়নি।' },
      { status: 500 }
    )
  }
})

export const PATCH = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON' }, { status: 400 })
    }

    const d = parsed.data
    const id = String(d.id || '').trim()
    if (!id) {
      return NextResponse.json({ success: false, error: 'Routine ID required' }, { status: 400 })
    }

    const updateData: Record<string, any> = {}
    if (typeof d.title === 'string' && d.title.trim()) {
      updateData.title = d.title.trim().slice(0, 160)
    }
    if (d.routineType === 'monthly' || d.routineType === 'permanent') {
      updateData.routineType = d.routineType
    }
    if (typeof d.monthLabel === 'string') {
      updateData.monthLabel = d.monthLabel.trim().slice(0, 80)
    }
    if (Array.isArray(d.courseIds)) {
      const courseIds = sanitizeCourseIds(
      Array.isArray(d.courseIds)
        ? d.courseIds
        : Array.isArray(d.courses)
        ? d.courses
        : d.courseId
        ? [d.courseId]
        : []
    )
      if (courseIds.length === 0) {
        return NextResponse.json({ success: false, error: 'অন্তত একটি কোর্স নির্বাচন করুন।' }, { status: 400 })
      }
      updateData.courses = courseIds
    }
    if (typeof d.isActive === 'boolean') {
      updateData.isActive = d.isActive
    }
    if (typeof d.notes === 'string') {
      updateData.notes = d.notes.trim().slice(0, 600)
    }
    if ('imageId' in d) {
      updateData.routineImage = typeof d.imageId === 'string' && d.imageId.trim() ? d.imageId.trim() : null
    }
    if ('imageUrl' in d) {
      updateData.routineImageUrl = typeof d.imageUrl === 'string' ? d.imageUrl.trim().slice(0, 600) : ''
    }
    if (Array.isArray(d.entries)) {
      updateData.entries = sanitizeRoutineEntries(d.entries)
    }

    const payload = await getPayload({ config })
    const updated = await payload.update({
      collection: 'course-routines' as any,
      id,
      data: updateData,
      depth: 1,
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      message: 'রুটিন আপডেট হয়েছে!',
      routine: serializeRoutineDoc(updated),
    })
  } catch (err: any) {
    console.error('PATCH /api/v1/manage/routines error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'রুটিন আপডেট করা যায়নি।' },
      { status: 500 }
    )
  }
})

export const DELETE = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const id = req.nextUrl.searchParams.get('id')?.trim()
    if (!id) {
      return NextResponse.json({ success: false, error: 'Routine ID required' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    await payload.delete({
      collection: 'course-routines' as any,
      id,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, message: 'রুটিন ডিলিট করা হয়েছে।' })
  } catch (err: any) {
    console.error('DELETE /api/v1/manage/routines error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'রুটিন ডিলিট করা যায়নি।' },
      { status: 500 }
    )
  }
})
