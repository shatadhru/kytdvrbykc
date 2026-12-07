import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { searchBkashTransaction } from '@/payload/lib/bkash/client'

export const OPTIONS = handleManageOptions

export const GET = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const { searchParams } = new URL(req.url)
    const trxID = (searchParams.get('trxID') || '').trim()

    if (trxID) {
      const tx = await searchBkashTransaction(trxID)
      return NextResponse.json({ success: true, mode: 'live_bkash_search', transaction: tx })
    }

    const payload = await getPayload({ config })
    const ordersRes = await payload.find({
      collection: 'orders' as any,
      where: {
        paymentMethod: { equals: 'bkash' },
      },
      sort: '-createdAt',
      limit: 2000,
      depth: 1,
      overrideAccess: true,
    })

    const rows = (ordersRes.docs as any[]).map((o) => {
      const customer = typeof o.customer === 'object' && o.customer ? o.customer : null
      const name = o.shippingAddress?.firstName
        ? `${o.shippingAddress.firstName} ${o.shippingAddress.lastName || ''}`.trim()
        : customer?.name || 'শিক্ষার্থী'
      const email = o.customerEmail || customer?.email || ''
      const phone = o.shippingAddress?.phone || customer?.phone || ''
      const courses = Array.isArray(o.items)
        ? o.items
            .map((i: any) => (typeof i.product === 'object' && i.product?.title ? i.product.title : 'কোর্স'))
            .join(', ')
        : ''
      return {
        orderId: String(o.id),
        invoiceNo: `UTM-${String(o.id).slice(-8).toUpperCase()}`,
        customerName: name,
        customerEmail: email,
        phone,
        courses,
        amount: Number(o.amount || 0),
        paymentStatus: o.paymentStatus || 'pending',
        trxID: o.bkash?.trxID || '',
        paymentID: o.bkash?.paymentID || '',
        createdAt: o.createdAt,
      }
    })

    return NextResponse.json({ success: true, mode: 'report', rows })
  } catch (error: any) {
    console.error('GET /api/v1/manage/bkash/report error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'bKash রিপোর্ট লোড করা যায়নি।' },
      { status: 500 },
    )
  }
})
