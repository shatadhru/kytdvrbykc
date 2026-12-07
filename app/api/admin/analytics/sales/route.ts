import { NextRequest, NextResponse } from 'next/server'
import { requireAdminAnalyticsSession } from '@/lib/analytics/auth'
import {
  fetchAllProductsMap,
  getErrorMessage,
  getOrderAmount,
  getOrderCustomerName,
  getOrderPaymentRef,
  getOrderTrxId,
  type AnalyticsOrderLike,
} from '@/lib/analytics/aggregation'
import { resolveDateRange } from '@/lib/analytics/dhakaTime'
import { extractCleanId } from '@/utils/extractId'

export async function GET(req: NextRequest) {
  const auth = await requireAdminAnalyticsSession(req)
  if (!auth.ok) return auth.response

  try {
    const { searchParams } = new URL(req.url)
    const orderId = searchParams.get('orderId')?.trim()

    const productTitleMap = await fetchAllProductsMap(auth.payload)

    // Single order detail view
    if (orderId) {
      const order = (await auth.payload
        .findByID({
          collection: 'orders',
          id: orderId,
          depth: 1,
          overrideAccess: true,
        })
        .catch(() => null)) as AnalyticsOrderLike | null

      if (!order) {
        return NextResponse.json({ error: 'Order not found.' }, { status: 404 })
      }

      const items = (Array.isArray(order.items) ? order.items : []).map((it) => {
        const pid = extractCleanId(it.product)
        const meta = productTitleMap.get(pid)
        const objTitle =
          typeof it.product === 'object' && it.product !== null ? it.product.title : undefined
        return {
          productId: pid,
          title: objTitle || meta?.title || 'Course',
          quantity: Math.max(1, Number(it.quantity) || 1),
          unitPrice: meta?.price || 0,
        }
      })

      return NextResponse.json({
        success: true,
        order: {
          id: String(order.id),
          orderNumber: `UTM-${String(order.id).slice(-8).toUpperCase()}`,
          customerName: getOrderCustomerName(order),
          customerEmail: order.customerEmail || '',
          city: order.shippingAddress?.city || '',
          items,
          amount: getOrderAmount(order),
          currency: order.currency || 'BDT',
          paymentMethod: order.paymentMethod || 'bkash',
          paymentStatus: order.status === 'refunded' ? 'refunded' : order.paymentStatus || 'pending',
          orderStatus: order.status || 'processing',
          trxId: getOrderTrxId(order),
          paymentRef: getOrderPaymentRef(order),
          nagadSender: order.nagad?.senderNumber || '',
          verificationNote: order.nagad?.verificationNote || '',
          confirmationSmsSent: Boolean(order.confirmationSmsSent),
          confirmationEmailSent: Boolean(order.confirmationEmailSent),
          createdAt: order.createdAt || '',
          updatedAt: order.updatedAt || '',
        },
      })
    }

    // List mode with filters, sorting, pagination
    const page = Math.max(1, Number(searchParams.get('page')) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit')) || 15))
    const search = (searchParams.get('search') || '').trim().toLowerCase()
    const normalizedIdSearch = search.replace(/^utm-/, '')
    const statusFilter = searchParams.get('status') || 'all'
    const methodFilter = searchParams.get('method') || 'all'
    const sortBy = searchParams.get('sortBy') === 'amount' ? 'amount' : 'createdAt'
    const sortDir = searchParams.get('sortDir') === 'asc' ? '' : '-'
    const preset = searchParams.get('preset') || 'all'

    const range = resolveDateRange(
      preset,
      searchParams.get('from'),
      searchParams.get('to'),
    )

    const baseConditions: Record<string, unknown>[] = []
    if (range.from) baseConditions.push({ createdAt: { greater_than_equal: range.from.toISOString() } })
    if (range.to) baseConditions.push({ createdAt: { less_than_equal: range.to.toISOString() } })

    if (statusFilter === 'refunded') {
      baseConditions.push({ status: { equals: 'refunded' } })
    } else if (['paid', 'pending', 'failed'].includes(statusFilter)) {
      baseConditions.push({ paymentStatus: { equals: statusFilter } })
    }

    if (methodFilter !== 'all') {
      baseConditions.push({ paymentMethod: { equals: methodFilter } })
    }

    const queryConditions = [...baseConditions]
    if (search) {
      queryConditions.push({
        or: [
          { customerEmail: { contains: search } },
          { 'shippingAddress.firstName': { contains: search } },
          { 'shippingAddress.lastName': { contains: search } },
          { 'bkash.trxID': { contains: search } },
          { 'nagad.manualTrxId': { contains: search } },
        ],
      })
    }

    const where = queryConditions.length > 0 ? { and: queryConditions } : undefined

    const ordersRes = await auth.payload.find({
      collection: 'orders',
      where: where as never,
      page,
      limit,
      sort: `${sortDir}${sortBy}`,
      depth: 1,
      overrideAccess: true,
    })

    let docs = ordersRes.docs as unknown as AnalyticsOrderLike[]
    let totalDocs = ordersRes.totalDocs
    let totalPages = ordersRes.totalPages

    // Fallback for partial/display Order ID (e.g. UTM-1A2B3C4D) or customer.name while preserving active filters
    if (search && docs.length === 0) {
      const baseWhere = baseConditions.length > 0 ? { and: baseConditions } : undefined
      const fallbackRes = await auth.payload.find({
        collection: 'orders',
        where: baseWhere as never,
        limit: 250,
        sort: `${sortDir}${sortBy}`,
        depth: 1,
        overrideAccess: true,
      })
      const matched = (fallbackRes.docs as unknown as AnalyticsOrderLike[]).filter((o) => {
        const rawId = String(o.id).toLowerCase()
        const displayId = `utm-${rawId.slice(-8)}`
        const idMatch =
          rawId.includes(normalizedIdSearch) ||
          displayId.includes(search)
        const nameMatch = getOrderCustomerName(o).toLowerCase().includes(search)
        const emailMatch = String(o.customerEmail || '').toLowerCase().includes(search)
        const trxMatch = getOrderTrxId(o).toLowerCase().includes(search)
        return idMatch || nameMatch || emailMatch || trxMatch
      })
      totalDocs = matched.length
      totalPages = Math.max(1, Math.ceil(totalDocs / limit))
      docs = matched.slice((page - 1) * limit, page * limit)
    }

    const rows = docs.map((order) => {
      const courses = (Array.isArray(order.items) ? order.items : []).map((it) => {
        const pid = extractCleanId(it.product)
        const meta = productTitleMap.get(pid)
        const objTitle =
          typeof it.product === 'object' && it.product !== null ? it.product.title : undefined
        return {
          id: pid,
          title: objTitle || meta?.title || 'Course',
          quantity: Math.max(1, Number(it.quantity) || 1),
        }
      })

      return {
        id: String(order.id),
        orderNumber: `UTM-${String(order.id).slice(-8).toUpperCase()}`,
        customerName: getOrderCustomerName(order),
        customerEmail: order.customerEmail || '',
        courses,
        amount: getOrderAmount(order),
        currency: order.currency || 'BDT',
        paymentMethod: order.paymentMethod || 'bkash',
        paymentStatus: order.status === 'refunded' ? 'refunded' : order.paymentStatus || 'pending',
        orderStatus: order.status || 'processing',
        trxId: getOrderTrxId(order),
        createdAt: order.createdAt || '',
      }
    })

    return NextResponse.json({
      success: true,
      orders: rows,
      pagination: {
        page,
        limit,
        totalDocs,
        totalPages,
      },
    })
  } catch (err: unknown) {
    console.error('GET /api/admin/analytics/sales error:', err)
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to load sales orders.') },
      { status: 500 },
    )
  }
}
