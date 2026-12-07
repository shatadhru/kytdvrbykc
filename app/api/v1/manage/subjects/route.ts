import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import {
  normalizeLessonsArray,
  parseJsonBody,
  parsePositiveInt,
  sanitizeSlug,
} from '@/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

// GET /api/v1/manage/subjects
export const GET = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const payload = await getPayload({ config })
    const { searchParams } = new URL(req.url)
    const limit = parsePositiveInt(searchParams.get('limit'), 100, 100)
    const search = searchParams.get('search')?.trim().slice(0, 120)

    const where: any = {}
    if (search) {
      where.or = [
        { name: { contains: search } },
        { slug: { contains: search } },
        { code: { contains: search } },
      ]
    }

    const [subjectsRes, productsRes] = await Promise.all([
      payload.find({
        collection: 'subjects',
        where,
        limit,
        depth: 1,
        sort: 'order',
        overrideAccess: true,
      }),
      payload.find({
        collection: 'products',
        limit: 100,
        depth: 0,
        overrideAccess: true,
        select: {
          id: true,
          title: true,
          slug: true,
          subjects: true,
        },
      }),
    ])

    // Build O(1) linked course map per subjectRef ID
    const linkedCoursesMap = new Map<string, Array<{ id: string; title: string; slug: string; overrideSubjectLessons: boolean }>>()
    for (const prod of productsRes.docs as any[]) {
      const subs = Array.isArray(prod.subjects) ? prod.subjects : []
      for (const sub of subs) {
        const refId =
          typeof sub.subjectRef === 'object' && sub.subjectRef !== null
            ? String(sub.subjectRef.id)
            : sub.subjectRef
              ? String(sub.subjectRef)
              : null
        if (!refId) continue
        if (!linkedCoursesMap.has(refId)) linkedCoursesMap.set(refId, [])
        linkedCoursesMap.get(refId)!.push({
          id: String(prod.id),
          title: String(prod.title || ''),
          slug: String(prod.slug || ''),
          overrideSubjectLessons: Boolean(sub.overrideSubjectLessons),
        })
      }
    }

    const subjects = subjectsRes.docs.map((doc: any) => {
      const id = String(doc.id)
      const iconUrl =
        typeof doc.icon === 'object' && doc.icon
          ? doc.icon.url || doc.icon.cloudinary?.secure_url || doc.icon.externalUrl || null
          : null
      const iconId =
        typeof doc.icon === 'object' && doc.icon
          ? String(doc.icon.id)
          : doc.icon
            ? String(doc.icon)
            : null
      const linked = linkedCoursesMap.get(id) || []

      return {
        id,
        name: String(doc.name || ''),
        slug: String(doc.slug || ''),
        code: String(doc.code || ''),
        description: String(doc.description || ''),
        order: typeof doc.order === 'number' ? doc.order : 0,
        iconId,
        iconUrl,
        lessons: Array.isArray(doc.lessons) ? doc.lessons : [],
        totalLessons: Array.isArray(doc.lessons) ? doc.lessons.length : 0,
        linkedCoursesCount: linked.length,
        linkedCourses: linked,
        updatedAt: doc.updatedAt,
      }
    })

    return NextResponse.json({
      success: true,
      totalSubjects: subjectsRes.totalDocs,
      subjects,
    })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/subjects]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch subjects.' },
      { status: 500 },
    )
  }
})

// POST /api/v1/manage/subjects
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

    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name || name.length > 160) {
      return NextResponse.json(
        { success: false, error: '"name" is required and must be 1–160 characters.' },
        { status: 400 },
      )
    }

    const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug : name
    const cleanSlug = sanitizeSlug(rawSlug)
    if (!cleanSlug) {
      return NextResponse.json(
        { success: false, error: 'A valid "slug" (alphanumeric/hyphens) is required.' },
        { status: 400 },
      )
    }

    const existing = await payload.find({
      collection: 'subjects',
      where: { slug: { equals: cleanSlug } },
      limit: 1,
      overrideAccess: true,
    })
    if (existing.docs.length > 0) {
      return NextResponse.json(
        { success: false, error: `A subject with slug "${cleanSlug}" already exists.` },
        { status: 409 },
      )
    }

    const { lessons, error: lessonsError } = normalizeLessonsArray(
      Array.isArray(body.lessons) ? body.lessons : [],
      name,
      cleanSlug,
    )
    if (lessonsError) {
      return NextResponse.json({ success: false, error: lessonsError }, { status: 400 })
    }

    const orderNum = Number(body.order ?? 0)
    const created = await payload.create({
      collection: 'subjects',
      data: {
        name,
        slug: cleanSlug,
        code: typeof body.code === 'string' ? body.code.trim() : '',
        description: typeof body.description === 'string' ? body.description.trim() : '',
        order: Number.isFinite(orderNum) ? orderNum : 0,
        ...(body.iconId ? { icon: body.iconId } : {}),
        lessons,
      } as any,
      overrideAccess: true,
    })

    return NextResponse.json(
      {
        success: true,
        message: 'Subject created successfully.',
        subject: created,
      },
      { status: 201 },
    )
  } catch (error: any) {
    console.error('API Error [POST /api/v1/manage/subjects]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create subject.' },
      { status: 500 },
    )
  }
})
