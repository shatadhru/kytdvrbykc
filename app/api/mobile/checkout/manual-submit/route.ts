import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireMobileOrWebAuth } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'
import { checkRateLimit, getClientIp } from '@/payload/lib/rateLimit'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function POST(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const auth = await requireMobileOrWebAuth(payload, req)
    if (!auth.ok) return auth.response

    const user = auth.user
    const ip = getClientIp(req)

    const [ipRl, userRl] = await Promise.all([
      checkRateLimit(`rl:manual_checkout:ip:${ip}`, 8, 600),
      checkRateLimit(`rl:manual_checkout:user:${user.id}`, 5, 600),
    ])
    if (!ipRl.allowed || !userRl.allowed) {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'অতিরিক্ত পেমেন্ট রিকোয়েস্ট। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।' },
          { status: 429 },
        ),
      )
    }

    if (!user.emailVerified) {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'কোর্স কেনার পূর্বে আপনার ইমেইল ভেরিফাই করা আবশ্যক।' },
          { status: 403 },
        ),
      )
    }

    const body = await req.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'Invalid request body.' }, { status: 400 }),
      )
    }

    const { items, method = 'nagad', trxId, senderNumber, couponCode, customerInfo, shippingAddress } = body as any

    if (method !== 'bkash' && method !== 'nagad') {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'Invalid payment method.' }, { status: 400 }),
      )
    }

    if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'আপনার কার্ট খালি বা সীমা অতিক্রম করেছে।' }, { status: 400 }),
      )
    }

    const cleanTrxId = typeof trxId === 'string' ? trxId.trim().toUpperCase() : ''
    if (!/^[A-Z0-9]{6,24}$/.test(cleanTrxId)) {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'সঠিক ট্রানজেকশন আইডি (TrxID) প্রদান করুন (৬-২৪ অক্ষর/সংখ্যা)।' },
          { status: 400 },
        ),
      )
    }

    const cleanSender = String(senderNumber || '').replace(/[^0-9]/g, '')
    if (cleanSender.length < 11 || cleanSender.length > 14) {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'সঠিক ১১ ডিজিটের প্রেরক মোবাইল নম্বর প্রদান করুন।' },
          { status: 400 },
        ),
      )
    }

    // Block duplicate / replayed TrxIDs
    const existingTrx = await payload.find({
      collection: 'orders',
      where: {
        or: [
          { 'bkash.trxID': { equals: cleanTrxId } },
          { 'nagad.manualTrxId': { equals: cleanTrxId } },
        ],
      },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })

    if (existingTrx.docs.length > 0) {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'এই ট্রানজেকশন আইডি (TrxID) ইতিমধ্যে ব্যবহৃত হয়েছে।' },
          { status: 409 },
        ),
      )
    }

    const seenPids = new Set<string>()
    const productIds: string[] = []
    for (const item of items) {
      const pid = String(
        typeof item?.product === 'object' && item.product !== null ? item.product.id : item?.product || '',
      )
      if (!pid || seenPids.has(pid)) {
        return withMobileCors(
          req,
          NextResponse.json({ success: false, error: 'অবৈধ বা ডুপ্লিকেট কোর্স আইটেম।' }, { status: 400 }),
        )
      }
      seenPids.add(pid)
      productIds.push(pid)
    }

    const existingEnrollments = await payload.find({
      collection: 'enrollments' as any,
      where: {
        and: [
          { student: { equals: user.id } },
          { course: { in: productIds } },
          { status: { equals: 'active' } },
        ],
      },
      limit: 10,
      depth: 0,
      overrideAccess: true,
    })

    if (existingEnrollments.docs.length > 0) {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'আপনি ইতিমধ্যে নির্বাচিত কোর্সগুলোর একটিতে ভর্তি আছেন।' },
          { status: 400 },
        ),
      )
    }

    const productsRes = await payload.find({
      collection: 'products',
      where: { id: { in: productIds } },
      limit: 50,
      depth: 0,
      overrideAccess: true,
    })
    const productMap = new Map(productsRes.docs.map((p: any) => [String(p.id), p]))

    let calculatedTotal = 0
    const orderItems: Array<{ product: string; quantity: number }> = []
    for (const item of items) {
      const pid = String(
        typeof item?.product === 'object' && item.product !== null ? item.product.id : item.product,
      )
      const dbProduct = productMap.get(pid)
      if (!dbProduct) {
        return withMobileCors(
          req,
          NextResponse.json({ success: false, error: 'নির্বাচিত কোর্সটি পাওয়া যায়নি।' }, { status: 404 }),
        )
      }
      const unitPrice =
        typeof dbProduct.priceInBDT === 'number'
          ? dbProduct.priceInBDT
          : typeof dbProduct.price === 'number'
            ? dbProduct.price
            : 0
      const quantity = Math.max(1, Number(item.quantity) || 1)
      calculatedTotal += unitPrice * quantity
      orderItems.push({ product: pid, quantity })
    }

    let discountAmount = 0
    if (couponCode && typeof couponCode === 'string') {
      const cleanCode = couponCode.trim().toUpperCase()
      const couponRes = await payload.find({
        collection: 'coupons',
        where: { code: { equals: cleanCode }, active: { equals: true } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      if (couponRes.docs.length > 0) {
        const c = couponRes.docs[0] as any
        const isNotExpired = !c.expiresAt || new Date(c.expiresAt).getTime() >= Date.now()
        const hasUsesLeft = !c.maxUses || (c.usageCount || 0) < c.maxUses
        if (isNotExpired && hasUsesLeft) {
          if (c.type === 'percentage') {
            discountAmount = Math.round((calculatedTotal * (Number(c.value) || 0)) / 100)
            if (c.maxDiscountAmount && discountAmount > c.maxDiscountAmount) {
              discountAmount = c.maxDiscountAmount
            }
          } else if (c.type === 'fixed') {
            discountAmount = Math.min(calculatedTotal, Number(c.value) || 0)
          }
        }
      }
    }

    const finalPayableTotal = Math.max(0, calculatedTotal - discountAmount)
    const customerEmail = (user.email || customerInfo?.email || '').trim().toLowerCase()
    const customerName = customerInfo?.firstName || user.name || 'Student'

    const order = await payload.create({
      collection: 'orders',
      data: {
        customer: user.id,
        customerEmail,
        paymentMethod: method,
        paymentStatus: 'pending',
        status: 'processing',
        amount: finalPayableTotal,
        currency: 'BDT',
        items: orderItems,
        ...(method === 'nagad'
          ? { nagad: { manualTrxId: cleanTrxId, senderNumber: cleanSender.slice(-11) } }
          : { bkash: { trxID: cleanTrxId } }),
        shippingAddress: {
          title: shippingAddress?.title || 'Mobile Course Enrollment',
          firstName: customerName,
          lastName: customerInfo?.lastName || '',
          company: '',
          phone: cleanSender.slice(-11),
          addressLine1: shippingAddress?.addressLine1 || 'Mobile App Delivery',
          addressLine2: shippingAddress?.addressLine2 || '',
          city: shippingAddress?.city || 'Dhaka',
          state: shippingAddress?.state || '',
          postalCode: shippingAddress?.postalCode || '1200',
          country: shippingAddress?.country || 'BD',
        },
      } as any,
      overrideAccess: true,
    })

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        orderId: String(order.id),
        status: 'pending',
        amount: finalPayableTotal,
        message: 'আপনার পেমেন্ট তথ্য সফলভাবে জমা হয়েছে। অ্যাডমিন যাচাইয়ের পর কোর্সটি সক্রিয় করা হবে।',
      }),
    )
  } catch (err: any) {
    console.error('POST /api/mobile/checkout/manual-submit error:', err)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: err?.message || 'পেমেন্ট রিকোয়েস্ট জমা দেওয়া যায়নি।' },
        { status: 500 },
      ),
    )
  }
}
