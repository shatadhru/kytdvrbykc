import { NextRequest, NextResponse } from 'next/server'
import { requireAdminAnalyticsSession } from '@/lib/analytics/auth'
import {
  fetchAllOrdersInRange,
  getErrorMessage,
  getOrderAmount,
  getOrderCustomerName,
  getOrderPaymentRef,
  getOrderTrxId,
  isFailedOrder,
  isPendingOrder,
  isRefundedOrder,
  isVerifiedPaidOrder,
} from '@/lib/analytics/aggregation'
import { resolveDateRange } from '@/lib/analytics/dhakaTime'

interface PaymentTxRecord {
  orderId: string
  orderNumber: string
  customerName: string
  customerEmail: string
  paymentMethod: string
  amount: number
  currency: string
  paymentStatus: 'paid' | 'pending' | 'failed' | 'refunded'
  trxId: string
  paymentRef: string
  createdAt: string
  verifiedAt: string | null
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminAnalyticsSession(req)
  if (!auth.ok) return auth.response

  try {
    const { searchParams } = new URL(req.url)
    const methodFilter = searchParams.get('method') || 'all'
    const statusFilter = searchParams.get('status') || 'all'
    const page = Math.max(1, Number(searchParams.get('page')) || 1)
    const limit = Math.min(50, Math.max(1, Number(searchParams.get('limit')) || 15))

    const range = resolveDateRange(
      searchParams.get('preset') || 'all',
      searchParams.get('from'),
      searchParams.get('to'),
    )

    const orders = await fetchAllOrdersInRange(auth.payload, range.from, range.to)

    const methodMap = new Map<
      string,
      {
        method: string
        label: string
        verificationMode: string
        attempts: number
        successful: number
        pending: number
        failed: number
        refunded: number
        collectedAmount: number
      }
    >()

    const ensureMethod = (m: string) => {
      if (!methodMap.has(m)) {
        const label =
          m === 'bkash' ? 'bKash' : m === 'nagad' ? 'Nagad' : m.charAt(0).toUpperCase() + m.slice(1)
        const verificationMode =
          m === 'bkash'
            ? 'Server-to-server executeBkashPayment & amount check'
            : m === 'nagad'
            ? 'Manual admin verification'
            : 'Platform order record'
        methodMap.set(m, {
          method: m,
          label,
          verificationMode,
          attempts: 0,
          successful: 0,
          pending: 0,
          failed: 0,
          refunded: 0,
          collectedAmount: 0,
        })
      }
      return methodMap.get(m)!
    }

    const transactions: PaymentTxRecord[] = []

    for (const order of orders) {
      const method = String(order.paymentMethod || 'bkash').toLowerCase()
      const mStat = ensureMethod(method)
      const amt = getOrderAmount(order)

      mStat.attempts += 1
      let resolvedStatus: 'paid' | 'pending' | 'failed' | 'refunded' = 'pending'

      if (isVerifiedPaidOrder(order)) {
        mStat.successful += 1
        mStat.collectedAmount += amt
        resolvedStatus = 'paid'
      } else if (isRefundedOrder(order)) {
        mStat.refunded += 1
        resolvedStatus = 'refunded'
      } else if (isPendingOrder(order)) {
        mStat.pending += 1
        resolvedStatus = 'pending'
      } else if (isFailedOrder(order)) {
        mStat.failed += 1
        resolvedStatus = 'failed'
      }

      if (methodFilter !== 'all' && method !== methodFilter) continue
      if (statusFilter !== 'all' && resolvedStatus !== statusFilter) continue

      transactions.push({
        orderId: String(order.id),
        orderNumber: `UTM-${String(order.id).slice(-8).toUpperCase()}`,
        customerName: getOrderCustomerName(order),
        customerEmail: order.customerEmail || '',
        paymentMethod: method,
        amount: amt,
        currency: order.currency || 'BDT',
        paymentStatus: resolvedStatus,
        trxId: getOrderTrxId(order),
        paymentRef: getOrderPaymentRef(order),
        createdAt: order.createdAt || '',
        verifiedAt: resolvedStatus === 'paid' ? order.updatedAt || order.createdAt || null : null,
      })
    }

    const totalDocs = transactions.length
    const totalPages = Math.max(1, Math.ceil(totalDocs / limit))
    const paginated = transactions.slice((page - 1) * limit, page * limit)

    return NextResponse.json({
      success: true,
      methods: Array.from(methodMap.values()),
      transactions: paginated,
      pagination: {
        page,
        limit,
        totalDocs,
        totalPages,
      },
    })
  } catch (err: unknown) {
    console.error('GET /api/admin/analytics/payments error:', err)
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to load payment analytics.') },
      { status: 500 },
    )
  }
}
