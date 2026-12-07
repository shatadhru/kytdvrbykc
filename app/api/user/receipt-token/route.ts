import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import QRCode from 'qrcode'
import { signReceiptToken } from '@/lib/receiptSecurity'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const orderId = (req.nextUrl.searchParams.get('orderId') || '').trim()
    if (!orderId) {
      return NextResponse.json({ success: false, error: 'Missing orderId' }, { status: 400 })
    }

    const order: any = await payload
      .findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true })
      .catch(() => null)

    if (!order) {
      return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 })
    }

    const isAdmin = (session.user as { role?: string }).role === 'admin'
    const customerId = typeof order.customer === 'object' && order.customer ? order.customer.id : order.customer
    if (!isAdmin && String(customerId || '') !== String(session.user.id)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const token = signReceiptToken(String(order.id))
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://delowarsir.io').replace(/\/$/, '')
    const verifyUrl = `${baseUrl}/verify-receipt?code=${encodeURIComponent(token)}`
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      margin: 1,
      width: 160,
      errorCorrectionLevel: 'M',
    })

    return NextResponse.json({
      success: true,
      token,
      verifyUrl,
      qrDataUrl,
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to sign receipt' }, { status: 500 })
  }
}
