import { NextRequest, NextResponse } from "next/server"
import { getPayload } from "payload"
import config from "@payload-config"
import { requireMobileOrWebAuth } from "@/payload/lib/mobileAuth"
import { withMobileCors } from "@/payload/lib/mobileCors"
import { checkRateLimit, getClientIp } from "@/payload/lib/rateLimit"
import cache from "@/payload/lib/cache"
import { createBkashPayment } from "@/payload/lib/bkash/client"
import { createEnrollmentsForOrder } from "@/utils/enrollment"

export async function POST(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const auth = await requireMobileOrWebAuth(payload, req)
    if (!auth.ok) return auth.response

    const ip = getClientIp(req)
    const [ipRl, userRl] = await Promise.all([
      checkRateLimit(`rl:bkash_checkout:ip:${ip}`, 12, 300),
      checkRateLimit(`rl:bkash_checkout:user:${auth.user.id}`, 8, 300),
    ])
    if (!ipRl.allowed || !userRl.allowed) {
      return withMobileCors(
        req,
        NextResponse.json(
          { error: "অতিরিক্ত পেমেন্ট চেষ্টা করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।" },
          { status: 429 }
        )
      )
    }

    const session = { user: auth.user }

    // Verify user email in database before allowing checkout
    const dbUser = await payload.findByID({
      collection: "users",
      id: session.user.id,
      depth: 0,
    })

    if (!dbUser || !dbUser.emailVerified) {
      return withMobileCors(
        req,
        NextResponse.json(
          { error: "কোর্স কেনার পূর্বে আপনার ইমেইল ভেরিফাই করা আবশ্যক। অনুগ্রহ করে আপনার ইমেইল ভেরিফাই করুন।" },
          { status: 403 }
        )
      )
    }

    const body = await req.json()
    const { items, customerInfo, shippingAddress, cartID, couponCode, platform } = body
    const isMobile = platform === "mobile"

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "আপনার কার্ট খালি। কোর্স যুক্ত করার পর চেকআউট করুন।" },
        { status: 400 }
      )
    }

    // 1. Secure Server-Side Price Calculation from Database
    const productIds = items
      .map((item: any) =>
        typeof item.product === "object" && item.product !== null
          ? item.product.id
          : item.product
      )
      .filter(Boolean)

    // Check if user is already enrolled in any of these courses (Requirements 5 & 6)
    const existingEnrollments = await payload.find({
      collection: "enrollments" as any,
      where: {
        and: [
          { student: { equals: session.user.id } },
          { course: { in: productIds } },
          { status: { equals: "active" } },
        ],
      },
      limit: 10,
      depth: 1,
    })

    if (existingEnrollments.docs.length > 0) {
      const alreadyEnrolledCourse = existingEnrollments.docs[0].course as any
      const courseTitle = alreadyEnrolledCourse?.title || "এই"
      return NextResponse.json(
        {
          error: `আপনি ইতিমধ্যে '${courseTitle}' কোর্সে ভর্তি আছেন। একই কোর্স পুনরায় কেনার প্রয়োজন নেই।`,
        },
        { status: 400 }
      )
    }

    // Check for duplicate course items in cart (Requirements 5 & 7)
    const seenPids = new Set<string>()
    for (const item of items) {
      const pid = String(
        typeof item.product === "object" && item.product !== null
          ? item.product.id
          : item.product
      )
      if (seenPids.has(pid)) {
        return NextResponse.json(
          { error: "একই কোর্স একাধিকবার কেনার সুযোগ নেই।" },
          { status: 400 }
        )
      }
      seenPids.add(pid)
    }

    const productsRes = await payload.find({
      collection: "products",
      where: {
        id: {
          in: productIds,
        },
      },
      limit: 100,
      depth: 0,
    })

    const productMap = new Map(productsRes.docs.map((p) => [String(p.id), p]))

    let calculatedTotal = 0
    const orderItems: Array<{ product: string; quantity: number }> = []

    for (const item of items) {
      const pid = String(
        typeof item.product === "object" && item.product !== null
          ? item.product.id
          : item.product
      )
      const dbProduct = productMap.get(pid)
      if (!dbProduct) {
        return NextResponse.json(
          { error: "নির্বাচিত কোর্সটি পাওয়া যায়নি।" },
          { status: 404 }
        )
      }

      const unitPrice =
        typeof (dbProduct as any).priceInBDT === "number"
          ? (dbProduct as any).priceInBDT
          : typeof (dbProduct as any).price === "number"
          ? (dbProduct as any).price
          : 0

      const quantity = Math.max(1, Number(item.quantity) || 1)
      calculatedTotal += unitPrice * quantity

      orderItems.push({
        product: pid,
        quantity,
      })
    }

    // 1.5. Apply Coupon Discount if provided
    let discountAmount = 0
    let appliedCouponDoc: any = null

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
          appliedCouponDoc = c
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

    const customerEmail = (session.user.email || customerInfo?.email || "").trim().toLowerCase()
    const customerPhone = customerInfo?.phone || (session.user as any).phone || ""
    const customerName = customerInfo?.firstName || session.user.name || "Student"

    // If total is 0 (100% coupon discount or free courses), immediately enroll student
    if (finalPayableTotal <= 0) {
      const freeOrder = await payload.create({
        collection: "orders",
        data: {
          customer: session.user.id,
          customerEmail,
          paymentMethod: "bkash",
          paymentStatus: "paid",
          status: "completed",
          amount: 0,
          currency: "BDT",
          items: orderItems,
          shippingAddress: {
            title: shippingAddress?.title || "Digital Course Enrollment",
            firstName: customerName,
            lastName: customerInfo?.lastName || "",
            company: "",
            phone: customerPhone,
            addressLine1: shippingAddress?.addressLine1 || "Online LMS Delivery",
            addressLine2: shippingAddress?.addressLine2 || "",
            city: shippingAddress?.city || "Dhaka",
            state: shippingAddress?.state || "",
            postalCode: shippingAddress?.postalCode || "1200",
            country: shippingAddress?.country || "BD",
          },
        },
        overrideAccess: true,
      })

      await createEnrollmentsForOrder(payload, freeOrder)

      if (appliedCouponDoc) {
        await payload.update({
          collection: 'coupons',
          id: appliedCouponDoc.id,
          data: { usageCount: (appliedCouponDoc.usageCount || 0) + 1 },
          overrideAccess: true,
        }).catch(() => {})
      }

      return withMobileCors(req, NextResponse.json({
        success: true,
        freeEnrollment: true,
        orderID: freeOrder.id,
        ...(isMobile
          ? { redirectUrl: `delowarsir://payment/success?orderId=${freeOrder.id}&trxId=FREE` }
          : {}),
      }))
    }

    // 2. Create Pending Order in Payload CMS
    const order = await payload.create({
      collection: "orders",
      data: {
        customer: session.user.id,
        customerEmail,
        paymentMethod: "bkash",
        paymentStatus: "pending",
        status: "processing",
        amount: finalPayableTotal,
        currency: "BDT",
        items: orderItems,
        shippingAddress: {
          title: shippingAddress?.title || "Digital Course Enrollment",
          firstName: customerName,
          lastName: customerInfo?.lastName || "",
          company: "",
          phone: customerPhone,
          addressLine1: shippingAddress?.addressLine1 || "Online LMS Delivery",
          addressLine2: shippingAddress?.addressLine2 || "",
          city: shippingAddress?.city || "Dhaka",
          state: shippingAddress?.state || "",
          postalCode: shippingAddress?.postalCode || "1200",
          country: shippingAddress?.country || "BD",
        },
      },
    })

    // 3. Initiate bKash Payment with Provider
    const invoiceNumber = `UTM-${order.id}`
    const bkashRes = await createBkashPayment({
      amount: finalPayableTotal.toString(),
      invoiceNumber,
      payerReference: customerEmail || customerPhone || "student",
    })

    if (!bkashRes.success || !bkashRes.paymentID || !bkashRes.bkashURL) {
      await payload.update({
        collection: "orders",
        id: order.id,
        data: {
          paymentStatus: "failed",
        },
      })

      return NextResponse.json(
        { error: (bkashRes as any)?.statusMessage || "বিকাশ পেমেন্ট গেটওয়েতে সংযোগ করতে সমস্যা হচ্ছে।" },
        { status: 502 }
      )
    }

    // 4. Attach bKash Payment ID to the Order
    await payload.update({
      collection: "orders",
      id: order.id,
      data: {
        bkash: {
          paymentID: bkashRes.paymentID,
        },
      },
    })

    if (isMobile) {
      await cache.set(`bkash:mobile:${bkashRes.paymentID}`, true, 7200).catch(() => {})
    }

    return withMobileCors(req, NextResponse.json({
      success: true,
      orderID: order.id,
      paymentID: bkashRes.paymentID,
      bkashURL: bkashRes.bkashURL,
    }))
  } catch (err: any) {
    console.error("POST /api/checkout/bkash error:", err)
    return NextResponse.json(
      { error: err?.message || "বিকাশ পেমেন্ট শুরু করতে ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।" },
      { status: 500 }
    )
  }
}

