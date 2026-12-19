import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const page = Math.max(1, Number(searchParams.get('page')) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit')) || 20))
    const search = (searchParams.get('search') || '').trim()
    const batch = (searchParams.get('batch') || '').trim()
    const subject = (searchParams.get('subject') || '').trim()

    const payload = await getPayload({ config })

    const andConditions: any[] = [
      { _status: { equals: 'published' } },
    ]

    if (search) {
      andConditions.push({
        or: [
          { title: { like: search } },
          { shortDescription: { like: search } },
        ],
      })
    }

    if (batch) {
      andConditions.push({
        or: [
          { batch: { equals: batch } },
          { sscBatch: { equals: batch } },
          { hscBatch: { equals: batch } },
        ],
      })
    }

    if (subject) {
      andConditions.push({
        subjects: { in: [subject] },
      })
    }

    const res = await payload.find({
      collection: 'products',
      where: { and: andConditions },
      page,
      limit,
      sort: '-createdAt',
      depth: 1,
      overrideAccess: true,
    })

    const courses = (res.docs || []).map((c: any) => ({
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

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        courses,
        pagination: {
          page: res.page || page,
          limit,
          totalDocs: res.totalDocs || courses.length,
          totalPages: res.totalPages || 1,
          hasNextPage: Boolean(res.hasNextPage),
        },
      }),
    )
  } catch (error: any) {
    console.error('GET /api/mobile/courses error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to fetch courses.' },
        { status: 500 },
      ),
    )
  }
}
