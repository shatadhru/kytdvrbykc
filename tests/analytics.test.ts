import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetServerSession = vi.fn()
const mockPayloadInstance = {
  find: vi.fn(),
  findByID: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}
const mockGetPayload = vi.fn().mockResolvedValue(mockPayloadInstance)

vi.mock('payload', () => ({
  getPayload: (...args: any[]) => mockGetPayload(...args),
}))

vi.mock('@payload-config', () => ({
  default: {},
}))

vi.mock('@delmaredigital/payload-better-auth', () => ({
  getServerSession: (...args: any[]) => mockGetServerSession(...args),
}))

vi.mock('@/lib/analytics/auth', async () => await import('../payload/lib/analytics/auth'))
vi.mock('@/lib/analytics/dhakaTime', async () => await import('../payload/lib/analytics/dhakaTime'))
vi.mock('@/lib/analytics/aggregation', async () => await import('../payload/lib/analytics/aggregation'))
vi.mock('@/lib/cache', async () => await import('../payload/lib/cache'))
vi.mock('@/utils/extractId', async () => await import('../payload/utils/extractId'))

import {
  getDhakaDateKey,
  getDhakaParts,
  resolveDateRange,
  getPreviousPeriodRange,
} from '../payload/lib/analytics/dhakaTime'
import {
  isVerifiedPaidOrder,
  isRefundedOrder,
  isPendingOrder,
  isFailedOrder,
  getOrderAmount,
  getOrderUnitsCount,
} from '../payload/lib/analytics/aggregation'
import { GET as getOverview } from '../app/api/admin/analytics/overview/route'
import { GET as getSales } from '../app/api/admin/analytics/sales/route'
import { GET as getCourses } from '../app/api/admin/analytics/courses/route'
import { GET as getCustomers } from '../app/api/admin/analytics/customers/route'
import { GET as getCarts } from '../app/api/admin/analytics/carts/route'
import { GET as getPayments } from '../app/api/admin/analytics/payments/route'
import { GET as getCalendar } from '../app/api/admin/analytics/calendar/route'
import { POST as trackEvent } from '../app/api/analytics/track/route'

function makeReq(url: string, method = 'GET', body?: any): NextRequest {
  return new NextRequest(url, {
    method,
    ...(body ? { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } } : {}),
  })
}

describe('Asia/Dhaka timezone utilities', () => {
  it('converts UTC timestamps near midnight to the correct Asia/Dhaka date', () => {
    // 2026-05-01T18:30:00.000Z is 2026-05-02 00:30:00 in Asia/Dhaka (UTC+6)
    expect(getDhakaDateKey('2026-05-01T18:30:00.000Z')).toBe('2026-05-02')
    // 2026-05-01T17:59:59.000Z is 2026-05-01 23:59:59 in Asia/Dhaka
    expect(getDhakaDateKey('2026-05-01T17:59:59.000Z')).toBe('2026-05-01')

    const parts = getDhakaParts('2026-12-31T18:05:00.000Z')
    expect(parts).toEqual({ year: 2027, month: 1, day: 1, dateKey: '2027-01-01' })
  })

  it('resolves date presets and previous equivalent period accurately', () => {
    const now = new Date('2026-06-15T10:00:00.000Z')
    const r7 = resolveDateRange('7d', null, null, now)
    expect(r7.fromKey).toBe('2026-06-09')
    expect(r7.toKey).toBe('2026-06-15')
    expect(r7.from).not.toBeNull()
    expect(r7.to).not.toBeNull()

    const prev = getPreviousPeriodRange(r7.from!, r7.to!)
    expect(prev.to.getTime()).toBe(r7.from!.getTime() - 1)

    const rAll = resolveDateRange('all', null, null, now)
    expect(rAll.from).toBeNull()
    expect(rAll.to).toBeNull()
  })
})

describe('Order status & revenue classification', () => {
  it('distinguishes paid, pending, failed, and refunded orders accurately', () => {
    const paid = { paymentStatus: 'paid', status: 'completed', amount: 1500, items: [{ quantity: 2 }] }
    const refunded = { paymentStatus: 'paid', status: 'refunded', amount: 1500 }
    const pending = { paymentStatus: 'pending', status: 'processing', amount: 1200 }
    const failed = { paymentStatus: 'failed', status: 'processing', amount: 1200 }

    expect(isVerifiedPaidOrder(paid)).toBe(true)
    expect(isVerifiedPaidOrder(refunded)).toBe(false)
    expect(isRefundedOrder(refunded)).toBe(true)
    expect(isPendingOrder(pending)).toBe(true)
    expect(isFailedOrder(failed)).toBe(true)
    expect(getOrderAmount(paid)).toBe(1500)
    expect(getOrderUnitsCount(paid)).toBe(2)
  })
})

describe('Admin-only security enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 401 for unauthenticated requests across all analytics endpoints', async () => {
    mockGetServerSession.mockResolvedValue(null)
    const handlers = [
      getOverview(makeReq('http://localhost/api/admin/analytics/overview')),
      getSales(makeReq('http://localhost/api/admin/analytics/sales')),
      getCourses(makeReq('http://localhost/api/admin/analytics/courses')),
      getCustomers(makeReq('http://localhost/api/admin/analytics/customers')),
      getCarts(makeReq('http://localhost/api/admin/analytics/carts')),
      getPayments(makeReq('http://localhost/api/admin/analytics/payments')),
      getCalendar(makeReq('http://localhost/api/admin/analytics/calendar')),
    ]
    const responses = await Promise.all(handlers)
    for (const res of responses) {
      expect(res.status).toBe(401)
    }
  })

  it('returns 403 for non-admin authenticated users across all analytics endpoints', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'user-1', email: 'student@example.com', role: 'user' },
    })
    const handlers = [
      getOverview(makeReq('http://localhost/api/admin/analytics/overview')),
      getSales(makeReq('http://localhost/api/admin/analytics/sales')),
      getCourses(makeReq('http://localhost/api/admin/analytics/courses')),
      getCustomers(makeReq('http://localhost/api/admin/analytics/customers')),
      getCarts(makeReq('http://localhost/api/admin/analytics/carts')),
      getPayments(makeReq('http://localhost/api/admin/analytics/payments')),
      getCalendar(makeReq('http://localhost/api/admin/analytics/calendar')),
    ]
    const responses = await Promise.all(handlers)
    for (const res of responses) {
      expect(res.status).toBe(403)
    }
  })
})

describe('Analytics tracking & revenue accuracy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects fake purchase/revenue events in /api/analytics/track and accepts valid course_view', async () => {
    mockGetServerSession.mockResolvedValue(null)
    mockPayloadInstance.find.mockResolvedValue({ docs: [] })
    mockPayloadInstance.create.mockResolvedValue({ id: 'ev-1' })

    const res = await trackEvent(
      makeReq('http://localhost/api/analytics/track', 'POST', {
        events: [
          { type: 'purchase', courseId: 'course1234' },
          { type: 'payment_success', courseId: 'course1234' },
          { type: 'course_view', courseId: 'course1234' },
        ],
      }),
    )

    expect(res.status).toBe(202)
    const json = await res.json()
    expect(json.accepted).toBe(1)
    expect(mockPayloadInstance.create).toHaveBeenCalledTimes(1)
    expect(mockPayloadInstance.create.mock.calls[0][0].data.eventType).toBe('course_view')
  })

  it('calculates overview revenue strictly from verified paid orders and excludes pending/failed', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@example.com', role: 'admin' },
    })

    mockPayloadInstance.find.mockResolvedValue({
      docs: [
        {
          id: 'o1',
          paymentStatus: 'paid',
          status: 'completed',
          amount: 2000,
          items: [{ product: 'c1', quantity: 1 }],
          customer: 'u1',
          customerEmail: 'a@test.com',
          createdAt: '2026-06-10T10:00:00.000Z',
        },
        {
          id: 'o2',
          paymentStatus: 'pending',
          status: 'processing',
          amount: 1500,
          items: [{ product: 'c1', quantity: 1 }],
          customer: 'u2',
          customerEmail: 'b@test.com',
          createdAt: '2026-06-10T11:00:00.000Z',
        },
        {
          id: 'o3',
          paymentStatus: 'failed',
          status: 'processing',
          amount: 3000,
          items: [{ product: 'c1', quantity: 1 }],
          customer: 'u3',
          customerEmail: 'c@test.com',
          createdAt: '2026-06-10T12:00:00.000Z',
        },
        {
          id: 'o4',
          paymentStatus: 'paid',
          status: 'refunded',
          amount: 500,
          items: [{ product: 'c1', quantity: 1 }],
          customer: 'u4',
          customerEmail: 'd@test.com',
          createdAt: '2026-06-10T13:00:00.000Z',
        },
      ],
      hasNextPage: false,
    })

    const res = await getOverview(makeReq('http://localhost/api/admin/analytics/overview?preset=all'))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.metrics.totalOrders).toBe(1)
    expect(json.metrics.grossRevenue).toBe(2500)
    expect(json.metrics.refundAmount).toBe(500)
    expect(json.metrics.netRevenue).toBe(2000)
    expect(json.metrics.pendingAmount).toBe(1500)
    expect(json.metrics.pendingCount).toBe(1)
    expect(json.metrics.failedCount).toBe(1)
    expect(json.metrics.refundedCount).toBe(1)
  })

  it('anonymizes guest carts and never exposes cart secret', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@example.com', role: 'admin' },
    })

    mockPayloadInstance.find
      .mockResolvedValueOnce({
        docs: [{ id: 'c1', title: 'Physics 101', priceInBDT: 1200 }],
      })
      .mockResolvedValueOnce({
        docs: [
          {
            id: 'cart-xyz-123',
            secret: 'super-secret-token-do-not-leak',
            customer: null,
            items: [{ product: 'c1', quantity: 1 }],
            subtotal: 1200,
            status: 'active',
            updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
            createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
          },
        ],
      })

    const res = await getCarts(makeReq('http://localhost/api/admin/analytics/carts?abandonedMinutes=60'))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.carts).toHaveLength(1)
    expect(json.carts[0].customerLabel).toMatch(/^Guest #[A-F0-9]{6}$/)
    expect(json.carts[0].cartStatus).toBe('abandoned')
    expect(JSON.stringify(json)).not.toContain('super-secret-token-do-not-leak')
  })

  it('matches UTM-prefixed order IDs in sales search while preserving active filters', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@example.com', role: 'admin' },
    })

    mockPayloadInstance.find
      // fetchAllProductsMap
      .mockResolvedValueOnce({
        docs: [{ id: 'c1', title: 'Math 101', priceInBDT: 1000 }],
        hasNextPage: false,
      })
      // primary search query returns 0 docs (since id isn't in the DB OR clause)
      .mockResolvedValueOnce({
        docs: [],
        totalDocs: 0,
        totalPages: 1,
      })
      // fallback query with preserved filters
      .mockResolvedValueOnce({
        docs: [
          {
            id: '65a1b2c3d4e5f60012345678',
            paymentStatus: 'paid',
            status: 'completed',
            paymentMethod: 'bkash',
            amount: 1000,
            customerEmail: 'student@test.com',
            items: [{ product: 'c1', quantity: 1 }],
            createdAt: '2026-06-10T10:00:00.000Z',
          },
        ],
      })

    const res = await getSales(
      makeReq('http://localhost/api/admin/analytics/sales?search=UTM-12345678&status=paid&method=bkash'),
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.orders).toHaveLength(1)
    expect(json.orders[0].orderNumber).toBe('UTM-12345678')

    // Verify fallback query preserved status=paid and method=bkash
    const fallbackCall = mockPayloadInstance.find.mock.calls[2][0]
    expect(JSON.stringify(fallbackCall.where)).toContain('"paymentStatus":{"equals":"paid"}')
    expect(JSON.stringify(fallbackCall.where)).toContain('"paymentMethod":{"equals":"bkash"}')
  })

  it('uses pre-aggregated analytics-daily in calendar API without fetching all orders', async () => {
    mockGetServerSession.mockResolvedValue({
      user: { id: 'admin-1', email: 'admin@example.com', role: 'admin' },
    })

    mockPayloadInstance.find
      // earliest order
      .mockResolvedValueOnce({ docs: [{ createdAt: '2026-01-05T10:00:00.000Z' }] })
      // latest order
      .mockResolvedValueOnce({ docs: [{ createdAt: '2026-06-10T10:00:00.000Z' }] })
      // analytics-daily for year 2026
      .mockResolvedValueOnce({
        docs: [
          {
            dateKey: '2026-06-10',
            year: 2026,
            month: 6,
            day: 10,
            grossRevenue: 3500,
            refundAmount: 500,
            netRevenue: 3000,
            orderCount: 2,
            coursesSold: 3,
          },
        ],
      })

    const res = await getCalendar(makeReq('http://localhost/api/admin/analytics/calendar?year=2026'))
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.yearlyTotals.netRevenue).toBe(3000)
    expect(json.yearlyTotals.orders).toBe(2)
    expect(json.months[5].netRevenue).toBe(3000) // June
    expect(json.daily['2026-06-10'].netRevenue).toBe(3000)
    // Only 3 find calls (earliest, latest, analytics-daily) — no full-year orders scan!
    expect(mockPayloadInstance.find).toHaveBeenCalledTimes(3)
  })
})
