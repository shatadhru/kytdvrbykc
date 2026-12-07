import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { extractCloudinarySecureUrl } from '@/utils/cloudinary'

export const dynamic = 'force-dynamic'

const DEFAULT_SLIDES = [
  {
    title: 'UTM Math Cover',
    imageUrl: 'https://res.cloudinary.com/dccbp4dpb/image/upload/v1789276947/UTM-math-cover-1536x864_tplfis.webp',
    link: '/courses',
    order: 1,
    isActive: true,
  },
  {
    title: 'SSC 27 Chemistry',
    imageUrl: 'https://res.cloudinary.com/dccbp4dpb/image/upload/v1774289665/SSC-27-%E0%A6%AC%E0%A7%87%E0%A6%B8%E0%A6%BF%E0%A6%95-%E0%A6%9F%E0%A7%81-%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A6%BF%E0%A6%AE%E0%A6%BF%E0%A6%AF%E0%A6%BC%E0%A6%BE%E0%A6%AE-%E0%A6%95%E0%A7%8B%E0%A6%B0%E0%A7%8D%E0%A6%B8-chemistry_kykgak.webp',
    link: '/courses/course-319',
    order: 2,
    isActive: true,
  },
  {
    title: 'SSC 28 Physics',
    imageUrl: 'https://res.cloudinary.com/dccbp4dpb/image/upload/v1774289665/SSC-28-%E0%A6%AC%E0%A7%87%E0%A6%B8%E0%A6%BF%E0%A6%95-%E0%A6%9F%E0%A7%81-%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A6%BF%E0%A6%AE%E0%A6%BF%E0%A6%AF%E0%A6%BC%E0%A6%BE%E0%A6%AE-%E0%A6%95%E0%A7%8B%E0%A6%B0%E0%A7%8D%E0%A6%B8-Physics_dm48n5.webp',
    link: '/courses/course-527',
    order: 3,
    isActive: true,
  },
  {
    title: 'UTM Academic Special',
    imageUrl: 'https://res.cloudinary.com/dccbp4dpb/image/upload/v1789276888/b3690e0c-ab10-4385-9652-dbf2808d401d.png',
    link: '/courses',
    order: 4,
    isActive: true,
  },
  {
    title: 'SSC 28 Higher Math',
    imageUrl: 'https://res.cloudinary.com/dccbp4dpb/image/upload/v1789276983/SSC-28-%E0%A6%AC%E0%A7%87%E0%A6%B8%E0%A6%BF%E0%A6%95-%E0%A6%9F%E0%A7%81-%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A6%BF%E0%A6%AE%E0%A6%BF%E0%A6%AF%E0%A6%BC%E0%A6%BE%E0%A6%AE-%E0%A6%95%E0%A7%8B%E0%A6%B0%E0%A7%8D%E0%A6%B8-hmath-1536x864_kawxh5.webp',
    link: '/courses/ssc-28-higher-math-basic-to-premium',
    order: 5,
    isActive: true,
  },
]

function sanitizeSlideLink(raw?: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : ''
  if (!s) return '/courses'
  if (s.startsWith('/') && !s.startsWith('//')) return s.slice(0, 300)
  if (/^https?:\/\//i.test(s)) return s.slice(0, 300)
  return '/courses'
}

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)
    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const [slidesRes, coursesRes] = await Promise.all([
      payload.find({
        collection: 'hero-slides' as any,
        sort: 'order',
        depth: 1,
        limit: 50,
        overrideAccess: true,
      }),
      payload.find({
        collection: 'products',
        where: { _status: { equals: 'published' } },
        limit: 100,
        depth: 0,
        select: { title: true, slug: true },
        overrideAccess: true,
      }),
    ])

    const slides = (slidesRes.docs as any[]).map((doc) => {
      const mediaId = typeof doc.image === 'object' && doc.image ? String(doc.image.id) : doc.image ? String(doc.image) : null
      const resolvedUrl =
        doc.imageUrl ||
        extractCloudinarySecureUrl(doc.image) ||
        (typeof doc.image === 'object' && doc.image?.url ? doc.image.url : '') ||
        ''
      return {
        id: String(doc.id),
        title: String(doc.title || ''),
        imageId: mediaId,
        imageUrl: resolvedUrl,
        link: String(doc.link || '/courses'),
        order: Number(doc.order ?? 1),
        isActive: doc.isActive !== false,
      }
    })

    const courses = (coursesRes.docs as any[]).map((c) => ({
      id: String(c.id),
      title: String(c.title || ''),
      slug: String(c.slug || ''),
    }))

    return NextResponse.json({ success: true, slides, courses })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load hero slides' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)
    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))

    if (body.action === 'seed_defaults') {
      const existing = await payload.count({ collection: 'hero-slides' as any, overrideAccess: true })
      if (existing.totalDocs === 0) {
        for (const s of DEFAULT_SLIDES) {
          await payload.create({
            collection: 'hero-slides' as any,
            data: s as any,
            overrideAccess: true,
          })
        }
      }
      return NextResponse.json({ success: true })
    }

    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : ''
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim().slice(0, 500) : ''
    const imageId = typeof body.imageId === 'string' && body.imageId.trim() ? body.imageId.trim() : null

    if (!title || (!imageUrl && !imageId)) {
      return NextResponse.json({ success: false, error: 'শিরোনাম এবং ছবি/URL দিন।' }, { status: 400 })
    }

    const created = await payload.create({
      collection: 'hero-slides' as any,
      data: {
        title,
        ...(imageId ? { image: imageId } : {}),
        imageUrl,
        link: sanitizeSlideLink(body.link),
        order: Number.isFinite(Number(body.order)) ? Number(body.order) : 1,
        isActive: body.isActive !== false,
      } as any,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, id: String(created.id) })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to create slide' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)
    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const id = typeof body.id === 'string' ? body.id.trim() : ''
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing slide id' }, { status: 400 })
    }

    const data: Record<string, any> = {}
    if (typeof body.title === 'string' && body.title.trim()) data.title = body.title.trim().slice(0, 120)
    if (typeof body.imageUrl === 'string') data.imageUrl = body.imageUrl.trim().slice(0, 500)
    if (body.imageId !== undefined) data.image = body.imageId || null
    if (body.link !== undefined) data.link = sanitizeSlideLink(body.link)
    if (body.order !== undefined && Number.isFinite(Number(body.order))) data.order = Number(body.order)
    if (typeof body.isActive === 'boolean') data.isActive = body.isActive

    await payload.update({
      collection: 'hero-slides' as any,
      id,
      data,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to update slide' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)
    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const id = req.nextUrl.searchParams.get('id') || ''
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing slide id' }, { status: 400 })
    }

    await payload.delete({
      collection: 'hero-slides' as any,
      id,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to delete slide' }, { status: 500 })
  }
}
