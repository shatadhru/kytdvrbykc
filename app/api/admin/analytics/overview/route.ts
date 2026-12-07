import { NextRequest, NextResponse } from 'next/server'
import { requireAdminAnalyticsSession } from '@/lib/analytics/auth'
import {
  fetchAllOrdersInRange,
  getAnalyticsCacheVersion,
  getErrorMessage,
  getOrderAmount,
  getOrderCustomerKey,
  getOrderUnitsCount,
  isFailedOrder,
  isPendingOrder,
  isRefundedOrder,
  isVerifiedPaidOrder,
  type AnalyticsOrderLike,
} from '@/lib/analytics/aggregation'
import {
  getDhakaDateKey,
  getPreviousPeriodRange,
  resolveDateRange,
} from '@/lib/analytics/dhakaTime'
import { cache } from '@/lib/cache'

interface OverviewMetrics {
  grossRevenue: number
  refundAmount: number
  netRevenue: number
  totalOrders: number
  coursesSold: number
  uniqueCustomers: number
  averageOrderValue: number
  pendingAmount: number
  pendingCount: number
  failedCount: number
  refundedCount: number
}

function computeMetrics(orders: AnalyticsOrderLike[]): OverviewMetrics {
  let grossRevenue = 0
  let refundAmount = 0
  let totalOrders = 0
  let coursesSold = 0
  let pendingAmount = 0
  let pendingCount = 0
  let failedCount = 0
  let refundedCount = 0
  const customers = new Set<string>()

  for (const order of orders) {
    const amt = getOrderAmount(order)
    if (isVerifiedPaidOrder(order)) {
      grossRevenue += amt
      totalOrders += 1
      coursesSold += getOrderUnitsCount(order)
      customers.add(getOrderCustomerKey(order))
    } else if (isRefundedOrder(order)) {
      grossRevenue += amt
      refundAmount += amt
      refundedCount += 1
    } else if (isPendingOrder(order)) {
      pendingAmount += amt
      pendingCount += 1
    } else if (isFailedOrder(order)) {
      failedCount += 1
    }
  }

  const netRevenue = Math.max(0, grossRevenue - refundAmount)
  const averageOrderValue = totalOrders > 0 ? Math.round(netRevenue / totalOrders) : 0

  return {
    grossRevenue,
    refundAmount,
    netRevenue,
    totalOrders,
    coursesSold,
    uniqueCustomers: customers.size,
    averageOrderValue,
    pendingAmount,
    pendingCount,
    failedCount,
    refundedCount,
  }
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminAnalyticsSession(req)
  if (!auth.ok) return auth.response

  try {
    const { searchParams } = new URL(req.url)
    const range = resolveDateRange(
      searchParams.get('preset'),
      searchParams.get('from'),
      searchParams.get('to'),
    )

    const version = await getAnalyticsCacheVersion()
    const cacheKey = `analytics:v${version}:overview:${range.preset}:${range.fromKey || 'all'}:${range.toKey || 'all'}`
    const cached = await cache.get<Record<string, unknown>>(cacheKey)
    if (cached) {
      return NextResponse.json(cached)
    }

    const orders = await fetchAllOrdersInRange(auth.payload, range.from, range.to)
    const metrics = computeMetrics(orders)

    // Build time-series in Asia/Dhaka
    const useMonthlyBuckets = range.preset === 'year' || range.preset === 'all'
    const bucketMap = new Map<string, { label: string; revenue: number; orders: number }>()

    for (const order of orders) {
      if (!isVerifiedPaidOrder(order) || !order.createdAt) continue
      const dateKey = getDhakaDateKey(order.createdAt)
      const bucketKey = useMonthlyBuckets ? dateKey.slice(0, 7) : dateKey
      const existing = bucketMap.get(bucketKey) || {
        label: bucketKey,
        revenue: 0,
        orders: 0,
      }
      existing.revenue += getOrderAmount(order)
      existing.orders += 1
      bucketMap.set(bucketKey, existing)
    }

    // Fill missing days for short daily presets so chart has continuous axis
    if (!useMonthlyBuckets && range.fromKey && range.toKey) {
      const start = new Date(`${range.fromKey}T00:00:00.000+06:00`).getTime()
      const end = new Date(`${range.toKey}T00:00:00.000+06:00`).getTime()
      const dayMs = 24 * 60 * 60 * 1000
      if (end - start <= 90 * dayMs) {
        for (let t = start; t <= end; t += dayMs) {
          const dk = getDhakaDateKey(new Date(t))
          if (!bucketMap.has(dk)) {
            bucketMap.set(dk, { label: dk, revenue: 0, orders: 0 })
          }
        }
      }
    }

    const series = Array.from(bucketMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v)

    // Previous equivalent period comparison (only when bounded & data exists)
    let previous: OverviewMetrics | null = null
    if (range.from && range.to) {
      const prevRange = getPreviousPeriodRange(range.from, range.to)
      const prevOrders = await fetchAllOrdersInRange(auth.payload, prevRange.from, prevRange.to)
      if (prevOrders.length > 0) {
        previous = computeMetrics(prevOrders)
      }
    }

    const result = {
      success: true,
      range: {
        preset: range.preset,
        fromKey: range.fromKey,
        toKey: range.toKey,
      },
      metrics,
      previous,
      series,
    }

    await cache.set(cacheKey, result, 60)
    return NextResponse.json(result)
  } catch (err: unknown) {
    console.error('GET /api/admin/analytics/overview error:', err)
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to load analytics overview.') },
      { status: 500 },
    )
  }
}
