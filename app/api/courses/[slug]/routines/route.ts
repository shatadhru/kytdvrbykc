import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getRoutinesForCourseIds } from '@/payload/lib/routines'

export const dynamic = 'force-dynamic'

/**
 * GET /api/courses/[slug]/routines
 * Public course preview endpoint for the Course Detail Page routine dropdown.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params
    const decoded = (() => {
      try {
        return decodeURIComponent(slug)
      } catch {
        return slug
      }
    })()

    const payload = await getPayload({ config })
    const courseRes = await payload.find({
      collection: 'products',
      where: {
        and: [
          { slug: { in: Array.from(new Set([slug, decoded].filter(Boolean))) } },
          { _status: { equals: 'published' } },
        ],
      },
      depth: 0,
      limit: 1,
      select: { id: true, title: true, slug: true },
      overrideAccess: true,
    })

    const course = courseRes.docs[0]
    if (!course) {
      return NextResponse.json({ success: false, routines: [] }, { status: 404 })
    }

    const routines = await getRoutinesForCourseIds(payload, [String(course.id)], {
      onlyActive: true,
    })

    return NextResponse.json({
      success: true,
      courseTitle: String(course.title || ''),
      routines,
    })
  } catch (err: any) {
    console.error('GET /api/courses/[slug]/routines error:', err)
    return NextResponse.json({ success: false, routines: [] }, { status: 500 })
  }
}
