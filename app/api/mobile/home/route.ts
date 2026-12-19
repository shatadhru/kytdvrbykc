import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import cache from '@/payload/lib/cache'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'

export const dynamic = 'force-dynamic'

const HOME_CACHE_KEY = 'mobile:home:v2'
const HOME_CACHE_TTL = 120

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

function getAppVersionConfig() {
  return {
    minVersion: process.env.MOBILE_MIN_VERSION || '1.0.0',
    latestVersion: process.env.MOBILE_LATEST_VERSION || '1.0.0',
    forceUpdate: process.env.MOBILE_FORCE_UPDATE === 'true',
    maintenanceMode: process.env.MOBILE_MAINTENANCE_MODE === 'true',
    androidStoreUrl:
      process.env.MOBILE_ANDROID_STORE_URL ||
      'https://play.google.com/store/apps/details?id=io.delowarsir.app',
    iosStoreUrl:
      process.env.MOBILE_IOS_STORE_URL ||
      'https://apps.apple.com/app/delowar-sir/id0000000000',
  }
}

export async function GET(req: NextRequest) {
  try {
    const cached = await cache.get(HOME_CACHE_KEY).catch(() => null)
    if (cached && typeof cached === 'object') {
      return withMobileCors(
        req,
        NextResponse.json({
          success: true,
          cached: true,
          ...cached,
          appConfig: getAppVersionConfig(),
        }),
      )
    }

    const payload = await getPayload({ config })

    const [coursesRes, bannersRes, resourcesRes, teachersRes] = await Promise.all([
      payload
        .find({
          collection: 'products',
          where: { _status: { equals: 'published' } },
          sort: '-createdAt',
          limit: 12,
          depth: 1,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
      payload
        .find({
          collection: 'banners' as any,
          where: { isActive: { equals: true } },
          sort: '-createdAt',
          limit: 10,
          depth: 1,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
      payload
        .find({
          collection: 'resources' as any,
          sort: '-createdAt',
          limit: 10,
          depth: 1,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
      payload
        .find({
          collection: 'teachers' as any,
          limit: 10,
          depth: 1,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] })),
    ])

    const featuredCourses = (coursesRes.docs || []).map((c: any) => ({
      id: String(c.id),
      title: c.title,
      slug: c.slug,
      shortDescription: c.shortDescription || '',
      priceInBDT: typeof c.priceInBDT === 'number' ? c.priceInBDT : Number(c.price || 0),
      originalPriceInBDT: typeof c.originalPriceInBDT === 'number' ? c.originalPriceInBDT : null,
      thumbnail:
        typeof c.thumbnail === 'object' && c.thumbnail?.url
          ? c.thumbnail.url
          : typeof c.image === 'object' && c.image?.url
            ? c.image.url
            : null,
      batch: c.batch || c.sscBatch || c.hscBatch || null,
      lessonCount: Array.isArray(c.lessons) ? c.lessons.length : 0,
    }))

    const banners = (bannersRes.docs || []).map((b: any) => ({
      id: String(b.id),
      title: b.title || '',
      message: b.message || b.subtitle || '',
      link: b.link || b.actionUrl || null,
      imageUrl: typeof b.image === 'object' && b.image?.url ? b.image.url : b.imageUrl || null,
    }))

    const freeResources = (resourcesRes.docs || []).map((r: any) => ({
      id: String(r.id),
      title: r.title || '',
      description: r.description || '',
      category: r.category || '',
      fileUrl: r.fileUrl || (typeof r.file === 'object' && r.file?.url ? r.file.url : null),
    }))

    const facultySpotlight = (teachersRes.docs || []).map((t: any) => ({
      id: String(t.id),
      name: t.name || '',
      designation: t.designation || t.role || '',
      bio: t.bio || '',
      avatar: typeof t.avatar === 'object' && t.avatar?.url ? t.avatar.url : typeof t.image === 'object' && t.image?.url ? t.image.url : null,
    }))

    const data = {
      featuredCourses,
      banners,
      freeResources,
      facultySpotlight,
    }

    await cache.set(HOME_CACHE_KEY, data, HOME_CACHE_TTL).catch(() => {})

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        cached: false,
        ...data,
        appConfig: getAppVersionConfig(),
      }),
    )
  } catch (error: any) {
    console.error('GET /api/mobile/home error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to load home feed.' },
        { status: 500 },
      ),
    )
  }
}
