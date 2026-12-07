import type { Payload } from 'payload'
import { cache } from '../cache'
import {
  dhakaEndOfDayUTC,
  dhakaStartOfDayUTC,
  getDhakaParts,
} from './dhakaTime'
import { extractCleanId } from '@/utils/extractId'

const CACHE_VERSION_KEY = 'analytics:version'

export interface AnalyticsOrderItem {
  product?: string | { id?: string | number; title?: string } | null
  quantity?: number | null
}

export interface AnalyticsOrderLike {
  id?: string | number
  status?: string | null
  paymentStatus?: string | null
  paymentMethod?: string | null
  amount?: number | string | null
  currency?: string | null
  customer?: string | number | { id?: string | number; name?: string | null; email?: string | null } | null
  customerEmail?: string | null
  shippingAddress?: {
    firstName?: string | null
    lastName?: string | null
    city?: string | null
  } | null
  bkash?: {
    paymentID?: string | null
    trxID?: string | null
  } | null
  nagad?: {
    manualTrxId?: string | null
    senderNumber?: string | null
    verificationNote?: string | null
  } | null
  items?: AnalyticsOrderItem[] | null
  confirmationSmsSent?: boolean | null
  confirmationEmailSent?: boolean | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface AnalyticsProductMeta {
  id: string
  title: string
  slug: string
  price: number
}

export function getErrorMessage(err: unknown, fallback = 'An unexpected error occurred.'): string {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message
    if (typeof msg === 'string' && msg) return msg
  }
  return fallback
}

export async function getAnalyticsCacheVersion(): Promise<number> {
  const v = await cache.get<number>(CACHE_VERSION_KEY)
  return typeof v === 'number' ? v : 1
}

export async function invalidateAnalyticsCache(): Promise<void> {
  try {
    const current = await getAnalyticsCacheVersion()
    await cache.set(CACHE_VERSION_KEY, current + 1, 24 * 60 * 60)
  } catch {
    // Non-blocking: analytics cache invalidation failure must never break checkout
  }
}

export function isRefundedOrder(order: AnalyticsOrderLike | null | undefined): boolean {
  return order?.status === 'refunded' || order?.paymentStatus === 'refunded'
}

export function isVerifiedPaidOrder(order: AnalyticsOrderLike | null | undefined): boolean {
  return order?.paymentStatus === 'paid' && !isRefundedOrder(order)
}

export function isPendingOrder(order: AnalyticsOrderLike | null | undefined): boolean {
  return order?.paymentStatus === 'pending' && order?.status !== 'cancelled' && !isRefundedOrder(order)
}

export function isFailedOrder(order: AnalyticsOrderLike | null | undefined): boolean {
  return order?.paymentStatus === 'failed' || order?.status === 'cancelled'
}

export function getOrderAmount(order: AnalyticsOrderLike | null | undefined): number {
  const amt = Number(order?.amount)
  return Number.isFinite(amt) && amt > 0 ? amt : 0
}

export function getOrderUnitsCount(order: AnalyticsOrderLike | null | undefined): number {
  const items = Array.isArray(order?.items) ? order.items : []
  let units = 0
  for (const item of items) {
    units += Math.max(1, Number(item?.quantity) || 1)
  }
  return units
}

export function getOrderTrxId(order: AnalyticsOrderLike | null | undefined): string {
  return String(order?.bkash?.trxID || order?.nagad?.manualTrxId || '').trim()
}

export function getOrderPaymentRef(order: AnalyticsOrderLike | null | undefined): string {
  return String(order?.bkash?.paymentID || order?.nagad?.manualTrxId || '').trim()
}

export function getOrderCustomerKey(order: AnalyticsOrderLike | null | undefined): string {
  const custId =
    typeof order?.customer === 'object' && order?.customer !== null
      ? order.customer.id
      : order?.customer
  if (custId) return String(custId)
  const email = String(order?.customerEmail || '').trim().toLowerCase()
  return email || `guest:${order?.id}`
}

export function getOrderCustomerName(order: AnalyticsOrderLike | null | undefined): string {
  if (typeof order?.customer === 'object' && order?.customer?.name) {
    return String(order.customer.name)
  }
  const first = order?.shippingAddress?.firstName || ''
  const last = order?.shippingAddress?.lastName || ''
  const full = `${first} ${last}`.trim()
  if (full) return full
  return order?.customerEmail || 'Guest Customer'
}

/**
 * Upserts a single AnalyticsDaily document for a given Asia/Dhaka dateKey.
 */
export async function upsertDailyStat(
  payload: Payload,
  dateKey: string,
  stats: {
    grossRevenue: number
    refundAmount: number
    netRevenue: number
    orderCount: number
    coursesSold: number
  },
): Promise<void> {
  const [y, m, d] = dateKey.split('-').map(Number)
  const existing = await payload.find({
    collection: 'analytics-daily' as 'orders',
    where: { dateKey: { equals: dateKey } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })

  const data = {
    dateKey,
    year: y,
    month: m,
    day: d,
    grossRevenue: stats.grossRevenue,
    refundAmount: stats.refundAmount,
    netRevenue: stats.netRevenue,
    orderCount: stats.orderCount,
    coursesSold: stats.coursesSold,
  }

  if (existing.docs.length > 0) {
    await payload.update({
      collection: 'analytics-daily' as 'orders',
      id: existing.docs[0].id,
      data: data as Record<string, unknown>,
      overrideAccess: true,
    })
  } else {
    await payload.create({
      collection: 'analytics-daily' as 'orders',
      data: data as Record<string, unknown>,
      overrideAccess: true,
    })
  }
}

/**
 * Idempotently recomputes the AnalyticsDaily document for the order's Asia/Dhaka date.
 * Safe to call on retries or order updates; never throws to callers.
 */
export async function syncDailyStatForOrder(
  payload: Payload,
  order: AnalyticsOrderLike | null | undefined,
): Promise<void> {
  try {
    if (!order?.createdAt) return
    const { dateKey } = getDhakaParts(order.createdAt)
    const startUTC = dhakaStartOfDayUTC(dateKey)
    const endUTC = dhakaEndOfDayUTC(dateKey)

    const dayOrders = await fetchAllOrdersInRange(payload, startUTC, endUTC)

    let grossRevenue = 0
    let refundAmount = 0
    let orderCount = 0
    let coursesSold = 0

    for (const o of dayOrders) {
      const amt = getOrderAmount(o)
      if (isVerifiedPaidOrder(o)) {
        grossRevenue += amt
        orderCount += 1
        coursesSold += getOrderUnitsCount(o)
      } else if (isRefundedOrder(o)) {
        grossRevenue += amt
        refundAmount += amt
      }
    }

    const netRevenue = Math.max(0, grossRevenue - refundAmount)
    await upsertDailyStat(payload, dateKey, {
      grossRevenue,
      refundAmount,
      netRevenue,
      orderCount,
      coursesSold,
    })

    await invalidateAnalyticsCache()
  } catch (err) {
    console.warn('[Analytics] Non-blocking syncDailyStatForOrder warning:', err)
  }
}

/**
 * Fetches all orders in a date range using paginated queries.
 */
export async function fetchAllOrdersInRange(
  payload: Payload,
  from: Date | null,
  to: Date | null,
  extraConditions: Record<string, unknown>[] = [],
): Promise<AnalyticsOrderLike[]> {
  const conditions: Record<string, unknown>[] = [...extraConditions]
  if (from) conditions.push({ createdAt: { greater_than_equal: from.toISOString() } })
  if (to) conditions.push({ createdAt: { less_than_equal: to.toISOString() } })

  const where = conditions.length > 0 ? { and: conditions } : undefined
  const docs: AnalyticsOrderLike[] = []
  let page = 1
  const limit = 250

  while (true) {
    const res = await payload.find({
      collection: 'orders',
      where: where as never,
      page,
      limit,
      depth: 0,
      sort: '-createdAt',
      overrideAccess: true,
    })
    docs.push(...(res.docs as unknown as AnalyticsOrderLike[]))
    if (!res.hasNextPage) break
    page += 1
  }

  return docs
}

/**
 * Fetches all products into a lookup Map using paginated queries.
 */
export async function fetchAllProductsMap(
  payload: Payload,
): Promise<Map<string, AnalyticsProductMeta>> {
  const productMap = new Map<string, AnalyticsProductMeta>()
  let page = 1
  const limit = 250

  while (true) {
    const res = await payload.find({
      collection: 'products',
      page,
      limit,
      depth: 0,
      overrideAccess: true,
    })
    for (const p of res.docs as unknown as Array<Record<string, unknown>>) {
      const id = extractCleanId(p.id)
      productMap.set(id, {
        id,
        title: String(p.title || 'Untitled Course'),
        slug: String(p.slug || ''),
        price: Number(p.priceInBDT ?? p.price ?? 0) || 0,
      })
    }
    if (!res.hasNextPage) break
    page += 1
  }

  return productMap
}
