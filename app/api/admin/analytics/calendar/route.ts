import { NextRequest, NextResponse } from 'next/server'
import { requireAdminAnalyticsSession } from '@/lib/analytics/auth'
import {
  fetchAllOrdersInRange,
  getAnalyticsCacheVersion,
  getErrorMessage,
  getOrderAmount,
  getOrderUnitsCount,
  isRefundedOrder,
  isVerifiedPaidOrder,
  upsertDailyStat,
} from '@/lib/analytics/aggregation'
import {
  dhakaEndOfDayUTC,
  dhakaStartOfDayUTC,
  getDhakaParts,
} from '@/lib/analytics/dhakaTime'
import { cache } from '@/lib/cache'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

interface DailyStatDoc {
  dateKey: string
  year: number
  month: number
  day: number
  grossRevenue: number
  refundAmount: number
  netRevenue: number
  orderCount: number
  coursesSold: number
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminAnalyticsSession(req)
  if (!auth.ok) return auth.response

  try {
    const { searchParams } = new URL(req.url)
    const currentDhakaYear = getDhakaParts().year
    const year = Math.min(2100, Math.max(2020, Number(searchParams.get('year')) || currentDhakaYear))

    const version = await getAnalyticsCacheVersion()
    const cacheKey = `analytics:v${version}:calendar:${year}`
    const cached = await cache.get<Record<string, unknown>>(cacheKey)
    if (cached) {
      return NextResponse.json(cached)
    }

    // Determine available years from earliest & latest order
    const [earliestRes, latestRes, preAggregatedRes] = await Promise.all([
      auth.payload.find({ collection: 'orders', sort: 'createdAt', limit: 1, depth: 0, overrideAccess: true }),
      auth.payload.find({ collection: 'orders', sort: '-createdAt', limit: 1, depth: 0, overrideAccess: true }),
      auth.payload.find({
        collection: 'analytics-daily' as 'orders',
        where: { year: { equals: year } },
        limit: 400,
        depth: 0,
        overrideAccess: true,
      }),
    ])

    const minYear = earliestRes.docs[0]?.createdAt
      ? getDhakaParts(earliestRes.docs[0].createdAt).year
      : currentDhakaYear
    const maxYear = latestRes.docs[0]?.createdAt
      ? Math.max(currentDhakaYear, getDhakaParts(latestRes.docs[0].createdAt).year)
      : currentDhakaYear

    const availableYears: number[] = []
    for (let y = maxYear; y >= minYear; y -= 1) {
      availableYears.push(y)
    }
    if (!availableYears.includes(year)) {
      availableYears.push(year)
      availableYears.sort((a, b) => b - a)
    }

    const months = MONTH_NAMES.map((name, idx) => ({
      month: idx + 1,
      name,
      grossRevenue: 0,
      refundAmount: 0,
      netRevenue: 0,
      orders: 0,
      coursesSold: 0,
    }))

    const dailyMap: Record<
      string,
      {
        dateKey: string
        grossRevenue: number
        refundAmount: number
        netRevenue: number
        orders: number
        coursesSold: number
      }
    > = {}

    let yearlyGrossRevenue = 0
    let yearlyRefundAmount = 0
    let yearlyOrders = 0
    let yearlyCoursesSold = 0

    const preAggregatedDocs = preAggregatedRes.docs as unknown as DailyStatDoc[]

    if (preAggregatedDocs.length > 0) {
      // Fast path: aggregate from pre-computed AnalyticsDaily (at most 366 docs)
      for (const stat of preAggregatedDocs) {
        if (!stat.dateKey || stat.month < 1 || stat.month > 12) continue
        const mBucket = months[stat.month - 1]
        const gross = Number(stat.grossRevenue) || 0
        const refund = Number(stat.refundAmount) || 0
        const net = Number(stat.netRevenue) || Math.max(0, gross - refund)
        const ordersCount = Number(stat.orderCount) || 0
        const coursesSold = Number(stat.coursesSold) || 0

        mBucket.grossRevenue += gross
        mBucket.refundAmount += refund
        mBucket.netRevenue += net
        mBucket.orders += ordersCount
        mBucket.coursesSold += coursesSold

        dailyMap[stat.dateKey] = {
          dateKey: stat.dateKey,
          grossRevenue: gross,
          refundAmount: refund,
          netRevenue: net,
          orders: ordersCount,
          coursesSold,
        }

        yearlyGrossRevenue += gross
        yearlyRefundAmount += refund
        yearlyOrders += ordersCount
        yearlyCoursesSold += coursesSold
      }
    } else {
      // Cold-start fallback for historical years not yet synced into analytics-daily
      const yearStart = dhakaStartOfDayUTC(`${year}-01-01`)
      const yearEnd = dhakaEndOfDayUTC(`${year}-12-31`)
      const orders = await fetchAllOrdersInRange(auth.payload, yearStart, yearEnd)

      for (const order of orders) {
        if (!order.createdAt) continue
        const { month, dateKey } = getDhakaParts(order.createdAt)
        const amt = getOrderAmount(order)
        const mBucket = months[month - 1]

        if (!dailyMap[dateKey]) {
          dailyMap[dateKey] = {
            dateKey,
            grossRevenue: 0,
            refundAmount: 0,
            netRevenue: 0,
            orders: 0,
            coursesSold: 0,
          }
        }
        const dBucket = dailyMap[dateKey]

        if (isVerifiedPaidOrder(order)) {
          const units = getOrderUnitsCount(order)
          mBucket.grossRevenue += amt
          mBucket.orders += 1
          mBucket.coursesSold += units

          dBucket.grossRevenue += amt
          dBucket.orders += 1
          dBucket.coursesSold += units

          yearlyGrossRevenue += amt
          yearlyOrders += 1
          yearlyCoursesSold += units
        } else if (isRefundedOrder(order)) {
          mBucket.grossRevenue += amt
          mBucket.refundAmount += amt

          dBucket.grossRevenue += amt
          dBucket.refundAmount += amt

          yearlyGrossRevenue += amt
          yearlyRefundAmount += amt
        }
      }

      for (const m of months) {
        m.netRevenue = Math.max(0, m.grossRevenue - m.refundAmount)
      }
      for (const d of Object.values(dailyMap)) {
        d.netRevenue = Math.max(0, d.grossRevenue - d.refundAmount)
      }

      // Non-blocking lazy backfill so subsequent requests hit the fast path
      const entries = Object.values(dailyMap).filter((d) => d.orders > 0 || d.refundAmount > 0)
      if (entries.length > 0) {
        void Promise.all(
          entries.map((d) =>
            upsertDailyStat(auth.payload, d.dateKey, {
              grossRevenue: d.grossRevenue,
              refundAmount: d.refundAmount,
              netRevenue: d.netRevenue,
              orderCount: d.orders,
              coursesSold: d.coursesSold,
            }),
          ),
        ).catch(() => {})
      }
    }

    const result = {
      success: true,
      timezone: 'Asia/Dhaka',
      year,
      availableYears,
      yearlyTotals: {
        grossRevenue: yearlyGrossRevenue,
        refundAmount: yearlyRefundAmount,
        netRevenue: Math.max(0, yearlyGrossRevenue - yearlyRefundAmount),
        orders: yearlyOrders,
        coursesSold: yearlyCoursesSold,
      },
      months,
      daily: dailyMap,
    }

    await cache.set(cacheKey, result, 120)
    return NextResponse.json(result)
  } catch (err: unknown) {
    console.error('GET /api/admin/analytics/calendar error:', err)
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to load revenue calendar.') },
      { status: 500 },
    )
  }
}
