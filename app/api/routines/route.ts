import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { extractCloudinarySecureUrl } from '@/utils/cloudinary'
import { SiteConfig } from '@/config/site'
import {
  getRoutinesForCourseIds,
  getStudentEnrolledCourses,
} from '@/payload/lib/routines'

export const dynamic = 'force-dynamic'

/**
 * GET /api/routines
 * Strictly returns routines only for the authenticated student's active enrolled courses,
 * plus safe student card info (name, image, sscBatch, hscBatch) and brand logo for PDF rendering.
 */
export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'রুটিন দেখতে অনুগ্রহ করে লগইন করুন।' },
        { status: 401 }
      )
    }

    const userId = String(session.user.id)
    const [enrolledCourses, userDoc, siteSettings, aiSettings] = await Promise.all([
      getStudentEnrolledCourses(payload, userId),
      payload
        .findByID({
          collection: 'users',
          id: userId,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => null),
      payload.findGlobal({ slug: 'site-settings', depth: 1, overrideAccess: true }).catch(() => null),
      payload.findGlobal({ slug: 'ai-settings', depth: 0, overrideAccess: true }).catch(() => null),
    ])

    const enrolledCourseRefs = enrolledCourses.map((c: any) => ({
      id: String(c.id),
      title: String(c.title || 'কোর্স'),
      slug: String(c.slug || ''),
    }))

    const routines = await getRoutinesForCourseIds(
      payload,
      enrolledCourseRefs.map((c) => c.id),
      { onlyActive: true }
    )

    const logoUrl =
      extractCloudinarySecureUrl((siteSettings as any)?.logo) ||
      extractCloudinarySecureUrl((siteSettings as any)?.logoUrl) ||
      null

    const u = userDoc as any
    const rawUserImg = session.user.image || u?.image || null
    const safeUserImage =
      typeof rawUserImg === 'string' && rawUserImg.trim()
        ? rawUserImg.trim()
        : extractCloudinarySecureUrl(rawUserImg) || null

    return NextResponse.json({
      success: true,
      student: {
        name: String(u?.name || session.user.name || 'শিক্ষার্থী'),
        image: safeUserImage,
        sscBatch: String(u?.sscBatch || ''),
        hscBatch: String(u?.hscBatch || ''),
      },
      brand: {
        name: String((siteSettings as any)?.siteName || SiteConfig.site.name),
        tagline: SiteConfig.site.tagline,
        logoUrl,
        websiteHost:
          (process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || 'https://delowarsir.io')
            .replace(/^https?:\/\//i, '')
            .replace(/\/.*$/, '') || 'delowarsir.io',
        contactPhone: String(
          (aiSettings as any)?.missingMaterialWhatsapp ||
            (aiSettings as any)?.technicalWhatsapp ||
            (siteSettings as any)?.support?.whatsapp ||
            '01892935949'
        ).trim(),
      },
      enrolledCourses: enrolledCourseRefs,
      routines,
    })
  } catch (err: any) {
    console.error('GET /api/routines error:', err)
    return NextResponse.json(
      { success: false, error: 'রুটিন লোড করা যায়নি।' },
      { status: 500 }
    )
  }
}
