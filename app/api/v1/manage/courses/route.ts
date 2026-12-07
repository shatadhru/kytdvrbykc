import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import {
  isSafeVideoIdOrUrl,
  isValidHttpUrl,
  normalizeIdArray,
  parseJsonBody,
  parsePositiveInt,
  sanitizeSlug,
  validateCourseStatus,
} from '@/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

// GET /api/v1/manage/courses
export const GET = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const payload = await getPayload({ config })
    const { searchParams } = new URL(req.url)

    const page = parsePositiveInt(searchParams.get('page'), 1)
    const limit = parsePositiveInt(searchParams.get('limit'), 50, 100)
    const statusParam = searchParams.get('status')
    const status = statusParam && statusParam !== 'all' ? validateCourseStatus(statusParam) : null
    const search = searchParams.get('search')?.trim().slice(0, 120)

    const where: any = {}
    if (status) {
      where._status = { equals: status }
    }
    if (search) {
      where.or = [
        { title: { contains: search } },
        { slug: { contains: search } },
      ]
    }

    const result = await payload.find({
      collection: 'products',
      where,
      page,
      limit,
      depth: 1,
      sort: '-updatedAt',
      overrideAccess: true,
      select: {
        id: true,
        title: true,
        slug: true,
        priceInBDT: true,
        thumbnail: true,
        thumbnailUrl: true,
        introductoryVideo: true,
        _status: true,
        showOnHomepage: true,
        homepageOrder: true,
        categories: true,
        createdAt: true,
        updatedAt: true,
        subjects: true,
        lessons: true,
      },
    })

    const courses = result.docs.map((doc: any) => {
      const categories = Array.isArray(doc.categories)
        ? doc.categories
            .map((cat: any) =>
              typeof cat === 'object' && cat
                ? { id: String(cat.id), title: String(cat.title || ''), slug: String(cat.slug || '') }
                : typeof cat === 'string'
                  ? { id: cat, title: cat, slug: '' }
                  : null,
            )
            .filter(Boolean)
        : []

      return {
        id: String(doc.id),
        title: doc.title,
        slug: doc.slug,
        price: doc.priceInBDT ?? doc.price ?? 0,
        status: doc._status || 'published',
        showOnHomepage: Boolean(doc.showOnHomepage),
        homepageOrder: typeof doc.homepageOrder === 'number' ? doc.homepageOrder : 0,
        thumbnail:
          (typeof doc.thumbnailUrl === 'string' && doc.thumbnailUrl.startsWith('http') ? doc.thumbnailUrl : null) ||
          (typeof doc.thumbnail === 'object' ? doc.thumbnail?.cloudinary?.secure_url || doc.thumbnail?.externalUrl : null) ||
          doc.thumbnailUrl ||
          (typeof doc.thumbnail === 'object' ? doc.thumbnail?.url : null) ||
          (typeof doc.thumbnail === 'string' && doc.thumbnail.startsWith('http') ? doc.thumbnail : null) ||
          null,
        thumbnailUrl: doc.thumbnailUrl || '',
        introductoryVideo: doc.introductoryVideo || '',
        categories,
        totalLessons: Array.isArray(doc.lessons) ? doc.lessons.length : 0,
        totalSubjects: Array.isArray(doc.subjects) ? doc.subjects.length : 0,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
      }
    })

    return NextResponse.json({
      success: true,
      totalCourses: result.totalDocs,
      totalPages: result.totalPages,
      page: result.page,
      limit: result.limit,
      courses,
    })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/courses]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch courses.' },
      { status: 500 },
    )
  }
})

// POST /api/v1/manage/courses
export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsedBody = await parseJsonBody(req)
    if (!parsedBody.data) {
      return NextResponse.json(
        { success: false, error: parsedBody.error || 'Invalid JSON request body.' },
        { status: 400 },
      )
    }
    const body = parsedBody.data
    const payload = await getPayload({ config })

    const title = typeof body?.title === 'string' ? body.title.trim() : ''
    const rawSlug = typeof body?.slug === 'string' ? body.slug : title
    const cleanSlug = sanitizeSlug(rawSlug)

    if (!title || title.length > 200) {
      return NextResponse.json(
        { success: false, error: '"title" is required and must be 1–200 characters.' },
        { status: 400 },
      )
    }

    if (!cleanSlug) {
      return NextResponse.json(
        { success: false, error: 'A valid "slug" (alphanumeric/hyphens) is required.' },
        { status: 400 },
      )
    }

    const rawPrice = body?.priceInBDT ?? body?.price ?? 0
    const price = Number(rawPrice)
    if (!Number.isFinite(price) || price < 0) {
      return NextResponse.json(
        { success: false, error: '"price" must be a non-negative number.' },
        { status: 400 },
      )
    }

    const status = body?.status !== undefined ? validateCourseStatus(body.status) : 'published'
    if (!status) {
      return NextResponse.json(
        { success: false, error: '"status" must be "published" or "draft".' },
        { status: 400 },
      )
    }

    const thumbnailUrl = typeof body?.thumbnailUrl === 'string' ? body.thumbnailUrl.trim() : ''
    if (thumbnailUrl && !isValidHttpUrl(thumbnailUrl)) {
      return NextResponse.json(
        { success: false, error: '"thumbnailUrl" must be a valid http(s) URL.' },
        { status: 400 },
      )
    }

    const introductoryVideo =
      typeof body?.introductoryVideo === 'string' ? body.introductoryVideo.trim() : ''
    if (introductoryVideo && !isSafeVideoIdOrUrl(introductoryVideo)) {
      return NextResponse.json(
        { success: false, error: '"introductoryVideo" must be a valid http(s) URL or video ID.' },
        { status: 400 },
      )
    }

    // Check slug collision
    const existing = await payload.find({
      collection: 'products',
      where: { slug: { equals: cleanSlug } },
      limit: 1,
      overrideAccess: true,
    })

    if (existing.docs.length > 0) {
      return NextResponse.json(
        { success: false, error: `A course with slug "${cleanSlug}" already exists.` },
        { status: 409 },
      )
    }

    // Resolve or create thumbnail media
    let thumbnailId = body?.thumbnailId
    if (!thumbnailId && thumbnailUrl) {
      const existingMedia = await payload.find({
        collection: 'media',
        where: { externalUrl: { equals: thumbnailUrl } },
        limit: 1,
        overrideAccess: true,
      })

      if (existingMedia.docs.length > 0) {
        thumbnailId = existingMedia.docs[0].id
      } else {
        try {
          const createdMedia = await payload.create({
            collection: 'media',
            data: {
              alt: title,
              externalUrl: thumbnailUrl,
            } as any,
            overrideAccess: true,
          })
          thumbnailId = createdMedia.id
        } catch {
          // Upload-enabled media collections may reject creation without a binary file;
          // fall back to an existing media doc while preserving courseData.thumbnailUrl.
        }
      }
    }

    // Fallback thumbnail if none provided (thumbnail upload field is required in schema)
    if (!thumbnailId) {
      const fallbackMedia = await payload.find({
        collection: 'media',
        limit: 1,
        overrideAccess: true,
      })
      if (fallbackMedia.docs.length > 0) {
        thumbnailId = fallbackMedia.docs[0].id
      }
    }

    const courseData: any = {
      title,
      slug: cleanSlug,
      priceInBDT: price,
      price,
      isCourse: true,
      isFree: price === 0,
      thumbnailUrl,
      introductoryVideo,
      _status: status,
      meta: {
        title: typeof body?.metaTitle === 'string' && body.metaTitle.trim() ? body.metaTitle.trim() : title,
        description:
          typeof body?.metaDescription === 'string'
            ? body.metaDescription.trim().slice(0, 160)
            : typeof body?.description === 'string'
              ? body.description.trim().slice(0, 160)
              : '',
      },
    }

    if (body?.description) {
      if (typeof body.description === 'string') {
        courseData.description = {
          root: {
            type: 'root',
            format: '',
            indent: 0,
            version: 1,
            children: [
              {
                type: 'paragraph',
                format: '',
                indent: 0,
                version: 1,
                children: [
                  {
                    type: 'text',
                    format: 0,
                    detail: 0,
                    mode: 'normal',
                    style: '',
                    text: body.description,
                    version: 1,
                  },
                ],
                direction: 'ltr',
              },
            ],
            direction: 'ltr',
          },
        }
      } else {
        courseData.description = body.description
      }
    }

    const categories = normalizeIdArray(body?.categories)
    if (categories && categories.length > 0) {
      courseData.categories = categories
    }

    const teachers = normalizeIdArray(body?.teachers)
    if (teachers && teachers.length > 0) {
      courseData.teachers = teachers
    }

    if (thumbnailId) {
      courseData.thumbnail = thumbnailId
    }

    if (Array.isArray(body?.subjects) && body.subjects.length > 0) {
      courseData.subjects = body.subjects
    }

    if (Array.isArray(body?.lessons) && body.lessons.length > 0) {
      courseData.lessons = body.lessons
    }

    const created = await payload.create({
      collection: 'products',
      data: courseData,
      overrideAccess: true,
      draft: false,
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Course created successfully.',
        course: {
          id: String(created.id),
          title: created.title,
          slug: created.slug,
          priceInBDT: created.priceInBDT,
          status: created._status,
        },
      },
      { status: 201 },
    )
  } catch (error: any) {
    console.error('API Error [POST /api/v1/manage/courses]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create course.' },
      { status: 500 },
    )
  }
})
