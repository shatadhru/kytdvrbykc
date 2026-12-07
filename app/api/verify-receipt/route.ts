import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import cache from '@/payload/lib/cache'
import { maskPersonName, verifyReceiptToken } from '@/lib/receiptSecurity'

export const dynamic = 'force-dynamic'

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1'
}

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req)
    const rlKey = `verify_receipt:rl:${ip}`
    const hits = ((await cache.get(rlKey).catch(() => 0)) as number) || 0
    if (hits >= 20) {
      return NextResponse.json(
        { success: false, error: 'অতিরিক্ত অনুরোধ। অনুগ্রহ করে ১ মিনিট পর চেষ্টা করুন।' },
        { status: 429 },
      )
    }
    await cache.set(rlKey, hits + 1, 60).catch(() => {})

    const code = (req.nextUrl.searchParams.get('code') || '').trim()
    const orderId = verifyReceiptToken(code)
    if (!orderId) {
      return NextResponse.json(
        { success: false, verified: false, error: 'অবৈধ বা পরিবর্তিত QR কোড।' },
        { status: 400 },
      )
    }

    const payload = await getPayload({ config })
    const order: any = await payload
      .findByID({ collection: 'orders', id: orderId, depth: 1, overrideAccess: true })
      .catch(() => null)

    if (!order) {
      return NextResponse.json(
        { success: false, verified: false, error: 'রসিদটি পাওয়া যায়নি।' },
        { status: 404 },
      )
    }

    const isPaid = order.paymentStatus === 'paid' || order.status === 'completed'
    const rawName =
      order.shippingAddress?.firstName
        ? `${order.shippingAddress.firstName} ${order.shippingAddress.lastName || ''}`
        : typeof order.customer === 'object' && order.customer?.name
        ? order.customer.name
        : 'শিক্ষার্থী'

    const courses = Array.isArray(order.items)
      ? order.items
          .map((item: any) =>
            typeof item?.product === 'object' && item.product?.title ? String(item.product.title) : 'কোর্স এনরোলমেন্ট',
          )
          .filter(Boolean)
      : []

    return NextResponse.json({
      success: true,
      verified: true,
      receipt: {
        invoiceNumber: `UTM-${String(order.id).slice(-8).toUpperCase()}`,
        isPaid,
        paymentStatus: order.paymentStatus || (isPaid ? 'paid' : 'pending'),
        amount: Number(order.amount || 0),
        paymentMethod: order.amount === 0 ? 'Free' : String(order.paymentMethod || 'online').toUpperCase(),
        paidAt: order.createdAt,
        studentName: maskPersonName(rawName),
        courses,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: 'Verification failed' }, { status: 500 })
  }
}
