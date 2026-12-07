import { NextRequest, NextResponse } from 'next/server'
import { requireAdminAnalyticsSession } from '@/lib/analytics/auth'
import {
  fetchAllOrdersInRange,
  fetchAllProductsMap,
  getAnalyticsCacheVersion,
  getErrorMessage,
  getOrderAmount,
  isVerifiedPaidOrder,
} from '@/lib/analytics/aggregation'
import { getDhakaDateKey, resolveDateRange } from '@/lib/analytics/dhakaTime'
import { cache } from '@/lib/cache'
import { extractCleanId } from '@/utils/extractId'

interface CourseStatBucket {
  id: string
  title: string
  slug: string
  listPrice: number
  views: number
  visitors: Set<string>
  addToCartCount: number
  purchases: number
  revenue: number
}

interface AnalyticsEventDoc {
  eventType?: string
  course?: string | { id?: string | number } | null
  visitorHash?: string | null
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminAnalyticsSession(req)
  if (!auth.ok) return auth.response

  try {
    const { searchParams } = new URL(req.url)
    const courseId = searchParams.get('courseId')?.trim()
    const sortBy = searchParams.get('sortBy') || 'revenue'
    const range = resolveDateRange(
      searchParams.get('preset'),
      searchParams.get('from'),
      searchParams.get('to'),
    )

    const version = await getAnalyticsCacheVersion()
    const cacheKey = `analytics:v${version}:courses:${courseId || 'all'}:${range.preset}:${range.fromKey || 'all'}:${range.toKey || 'all'}:${sortBy}`
    const cached = await cache.get<Record<string, unknown>>(cacheKey)
    if (cached) {
      return NextResponse.json(cached)
    }

    // 1. Fetch all courses (paginated)
    const productsMap = await fetchAllProductsMap(auth.payload)
    const courseMap = new Map<string, CourseStatBucket>()

    for (const [id, meta] of productsMap.entries()) {
      courseMap.set(id, {
        id,
        title: meta.title,
        slug: meta.slug,
        listPrice: meta.price,
        views: 0,
        visitors: new Set<string>(),
        addToCartCount: 0,
        purchases: 0,
        revenue: 0,
      })
    }

    // 2. Fetch analytics events (views & add_to_cart) in range
    const eventConditions: Record<string, unknown>[] = []
    if (courseId) eventConditions.push({ course: { equals: courseId } })
    if (range.fromKey) eventConditions.push({ dateKey: { greater_than_equal: range.fromKey } })
    if (range.toKey) eventConditions.push({ dateKey: { less_than_equal: range.toKey } })

    let evPage = 1
    while (true) {
      const evRes = await auth.payload.find({
        collection: 'analytics-events' as 'orders',
        where: (eventConditions.length > 0 ? { and: eventConditions } : undefined) as never,
        page: evPage,
        limit: 500,
        depth: 0,
        overrideAccess: true,
      })
      for (const ev of evRes.docs as unknown as AnalyticsEventDoc[]) {
        const cid = extractCleanId(ev.course)
        const stat = courseMap.get(cid)
        if (!stat) continue
        if (ev.eventType === 'course_view') {
          stat.views += 1
          if (ev.visitorHash) stat.visitors.add(String(ev.visitorHash))
        } else if (ev.eventType === 'add_to_cart') {
          stat.addToCartCount += 1
        }
      }
      if (!evRes.hasNextPage) break
      evPage += 1
    }

    // 3. Fetch verified paid orders in range (scoped to courseId when inspecting a single course)
    const extraOrderConditions: Record<string, unknown>[] = courseId
      ? [{ 'items.product': { equals: courseId } }]
      : []
    const orders = await fetchAllOrdersInRange(
      auth.payload,
      range.from,
      range.to,
      extraOrderConditions,
    )
    const detailSeriesMap = new Map<string, { label: string; revenue: number; purchases: number }>()

    for (const order of orders) {
      if (!isVerifiedPaidOrder(order)) continue
      const items = Array.isArray(order.items) ? order.items : []
      if (items.length === 0) continue

      const orderAmount = getOrderAmount(order)
      let totalListValue = 0
      const resolvedItems = items.map((it) => {
        const cid = extractCleanId(it.product)
        const qty = Math.max(1, Number(it.quantity) || 1)
        const stat = courseMap.get(cid)
        const itemVal = (stat?.listPrice || 0) * qty
        totalListValue += itemVal
        return { cid, qty, itemVal }
      })

      for (const it of resolvedItems) {
        const stat = courseMap.get(it.cid)
        if (!stat) continue
        const allocatedRevenue =
          totalListValue > 0
            ? Math.round((orderAmount * it.itemVal) / totalListValue)
            : Math.round(orderAmount / resolvedItems.length)

        stat.purchases += it.qty
        stat.revenue += allocatedRevenue

        if (courseId && it.cid === courseId && order.createdAt) {
          const dk = getDhakaDateKey(order.createdAt)
          const bucket = detailSeriesMap.get(dk) || { label: dk, revenue: 0, purchases: 0 }
          bucket.revenue += allocatedRevenue
          bucket.purchases += it.qty
          detailSeriesMap.set(dk, bucket)
        }
      }
    }

    if (courseId) {
      const stat = courseMap.get(courseId)
      if (!stat) {
        return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
      }
      const result = {
        success: true,
        course: {
          id: stat.id,
          title: stat.title,
          slug: stat.slug,
          listPrice: stat.listPrice,
          views: stat.views,
          uniqueVisitors: stat.visitors.size,
          addToCartCount: stat.addToCartCount,
          purchases: stat.purchases,
          conversionRate:
            stat.views > 0 ? Number(((stat.purchases / stat.views) * 100).toFixed(2)) : 0,
          revenue: stat.revenue,
          avgSellingPrice: stat.purchases > 0 ? Math.round(stat.revenue / stat.purchases) : stat.listPrice,
        },
        series: Array.from(detailSeriesMap.values()).sort((a, b) => a.label.localeCompare(b.label)),
      }
      await cache.set(cacheKey, result, 60)
      return NextResponse.json(result)
    }

    const courses = Array.from(courseMap.values()).map((stat) => {
      const conversionRate =
        stat.views > 0 ? Number(((stat.purchases / stat.views) * 100).toFixed(2)) : 0
      const avgSellingPrice =
        stat.purchases > 0 ? Math.round(stat.revenue / stat.purchases) : stat.listPrice

      return {
        id: stat.id,
        title: stat.title,
        slug: stat.slug,
        listPrice: stat.listPrice,
        views: stat.views,
        uniqueVisitors: stat.visitors.size,
        addToCartCount: stat.addToCartCount,
        purchases: stat.purchases,
        conversionRate,
        revenue: stat.revenue,
        avgSellingPrice,
      }
    })

    courses.sort((a, b) => {
      if (sortBy === 'views') return b.views - a.views || b.purchases - a.purchases
      if (sortBy === 'purchases') return b.purchases - a.purchases || b.revenue - a.revenue
      if (sortBy === 'conversionRate') return b.conversionRate - a.conversionRate || b.purchases - a.purchases
      return b.revenue - a.revenue || b.purchases - a.purchases
    })

    const result = {
      success: true,
      courses,
    }
    await cache.set(cacheKey, result, 60)
    return NextResponse.json(result)
  } catch (err: unknown) {
    console.error('GET /api/admin/analytics/courses error:', err)
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to load course analytics.') },
      { status: 500 },
    )
  }
}
