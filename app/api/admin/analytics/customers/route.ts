import { NextRequest, NextResponse } from 'next/server'
import { requireAdminAnalyticsSession } from '@/lib/analytics/auth'
import {
  fetchAllOrdersInRange,
  fetchAllProductsMap,
  getAnalyticsCacheVersion,
  getErrorMessage,
  getOrderAmount,
  getOrderCustomerKey,
  getOrderCustomerName,
  getOrderTrxId,
  getOrderUnitsCount,
  isVerifiedPaidOrder,
  type AnalyticsOrderLike,
} from '@/lib/analytics/aggregation'
import { cache } from '@/lib/cache'
import { extractCleanId } from '@/utils/extractId'

interface CustomerSummary {
  customerKey: string
  name: string
  email: string
  totalOrders: number
  totalSpent: number
  coursesPurchased: number
  courseTitles: string[]
  firstPurchaseAt: string
  lastPurchaseAt: string
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminAnalyticsSession(req)
  if (!auth.ok) return auth.response

  try {
    const { searchParams } = new URL(req.url)
    const customerKey = searchParams.get('customerKey')?.trim()
    const page = Math.max(1, Number(searchParams.get('page')) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit')) || 15))
    const search = (searchParams.get('search') || '').trim().toLowerCase()
    const sortBy = searchParams.get('sortBy') || 'totalSpent'
    const sortDir = searchParams.get('sortDir') === 'asc' ? 1 : -1

    const version = await getAnalyticsCacheVersion()
    const cacheKey = `analytics:v${version}:customers:all`

    let customerList = await cache.get<CustomerSummary[]>(cacheKey)
    let ordersCache: AnalyticsOrderLike[] | null = null

    if (!customerList || customerKey) {
      ordersCache = await fetchAllOrdersInRange(auth.payload, null, null)
      const productMap = await fetchAllProductsMap(auth.payload)

      if (!customerList) {
        const map = new Map<
          string,
          {
            customerKey: string
            name: string
            email: string
            totalOrders: number
            totalSpent: number
            coursesPurchased: number
            courseTitles: Set<string>
            firstPurchaseAt: string
            lastPurchaseAt: string
          }
        >()

        for (const order of ordersCache) {
          if (!isVerifiedPaidOrder(order)) continue
          const key = getOrderCustomerKey(order)
          const amt = getOrderAmount(order)
          const units = getOrderUnitsCount(order)
          const createdAt = String(order.createdAt || '')

          const existing = map.get(key) || {
            customerKey: key,
            name: getOrderCustomerName(order),
            email: String(order.customerEmail || '').toLowerCase(),
            totalOrders: 0,
            totalSpent: 0,
            coursesPurchased: 0,
            courseTitles: new Set<string>(),
            firstPurchaseAt: createdAt,
            lastPurchaseAt: createdAt,
          }

          existing.totalOrders += 1
          existing.totalSpent += amt
          existing.coursesPurchased += units
          if (createdAt && (!existing.firstPurchaseAt || createdAt < existing.firstPurchaseAt)) {
            existing.firstPurchaseAt = createdAt
          }
          if (createdAt && (!existing.lastPurchaseAt || createdAt > existing.lastPurchaseAt)) {
            existing.lastPurchaseAt = createdAt
          }

          const items = Array.isArray(order.items) ? order.items : []
          for (const it of items) {
            const pid = extractCleanId(it.product)
            existing.courseTitles.add(productMap.get(pid)?.title || 'Course')
          }

          map.set(key, existing)
        }

        customerList = Array.from(map.values()).map((c) => ({
          customerKey: c.customerKey,
          name: c.name,
          email: c.email,
          totalOrders: c.totalOrders,
          totalSpent: c.totalSpent,
          coursesPurchased: c.coursesPurchased,
          courseTitles: Array.from(c.courseTitles),
          firstPurchaseAt: c.firstPurchaseAt,
          lastPurchaseAt: c.lastPurchaseAt,
        }))

        await cache.set(cacheKey, customerList, 60)
      }

      if (customerKey) {
        const customer = customerList.find((c) => c.customerKey === customerKey)
        if (!customer) {
          return NextResponse.json({ error: 'Customer not found.' }, { status: 404 })
        }

        const customerOrders = ordersCache
          .filter((o) => getOrderCustomerKey(o) === customerKey)
          .map((o) => ({
            id: String(o.id),
            orderNumber: `UTM-${String(o.id).slice(-8).toUpperCase()}`,
            amount: getOrderAmount(o),
            paymentMethod: o.paymentMethod || 'bkash',
            paymentStatus: o.status === 'refunded' ? 'refunded' : o.paymentStatus || 'pending',
            trxId: getOrderTrxId(o),
            createdAt: o.createdAt || '',
            courses: (Array.isArray(o.items) ? o.items : []).map((it) => ({
              id: extractCleanId(it.product),
              title: productMap.get(extractCleanId(it.product))?.title || 'Course',
              quantity: Math.max(1, Number(it.quantity) || 1),
            })),
          }))

        return NextResponse.json({
          success: true,
          customer,
          orders: customerOrders,
        })
      }
    }

    let filtered = customerList
    if (search) {
      filtered = customerList.filter(
        (c) =>
          c.name.toLowerCase().includes(search) ||
          c.email.toLowerCase().includes(search),
      )
    }

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === 'totalOrders') return (a.totalOrders - b.totalOrders) * sortDir
      if (sortBy === 'coursesPurchased') return (a.coursesPurchased - b.coursesPurchased) * sortDir
      if (sortBy === 'lastPurchaseAt') {
        return a.lastPurchaseAt.localeCompare(b.lastPurchaseAt) * sortDir
      }
      return (a.totalSpent - b.totalSpent) * sortDir
    })

    const totalDocs = sorted.length
    const totalPages = Math.max(1, Math.ceil(totalDocs / limit))
    const paginated = sorted.slice((page - 1) * limit, page * limit)

    return NextResponse.json({
      success: true,
      customers: paginated,
      pagination: {
        page,
        limit,
        totalDocs,
        totalPages,
      },
    })
  } catch (err: unknown) {
    console.error('GET /api/admin/analytics/customers error:', err)
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to load customer analytics.') },
      { status: 500 },
    )
  }
}
