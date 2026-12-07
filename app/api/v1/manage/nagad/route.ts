import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

export const GET = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const payload = await getPayload({ config })
    const { searchParams } = new URL(req.url)
    const statusFilter = searchParams.get('status') || 'all' // all | pending | paid | failed

    const where: any = { paymentMethod: { equals: 'nagad' } }
    if (statusFilter !== 'all') {
      where.paymentStatus = { equals: statusFilter }
    }

    const ordersRes = await payload.find({
      collection: 'orders' as any,
      where,
      sort: '-createdAt',
      limit: 100,
      depth: 1,
      overrideAccess: true,
    })

    const orders = (ordersRes.docs as any[]).map((o) => {
      const customer = typeof o.customer === 'object' && o.customer ? o.customer : null
      const name = o.shippingAddress?.firstName
        ? `${o.shippingAddress.firstName} ${o.shippingAddress.lastName || ''}`.trim()
        : customer?.name || 'শিক্ষার্থী'
      const email = o.customerEmail || customer?.email || ''
      const courses = Array.isArray(o.items)
        ? o.items
            .map((i: any) =>
              typeof i.product === 'object' && i.product?.title ? i.product.title : 'কোর্স',
            )
            .filter(Boolean)
        : []

      return {
        id: String(o.id),
        invoiceNo: `UTM-${String(o.id).slice(-8).toUpperCase()}`,
        customerName: name,
        customerEmail: email,
        senderNumber: o.nagad?.senderNumber || o.shippingAddress?.phone || '—',
        manualTrxId: o.nagad?.manualTrxId || '—',
        verificationNote: o.nagad?.verificationNote || '',
        amount: Number(o.amount || 0),
        paymentStatus: o.paymentStatus || 'pending',
        status: o.status || 'processing',
        courses,
        createdAt: o.createdAt,
      }
    })

    return NextResponse.json({ success: true, orders })
  } catch (error: any) {
    console.error('GET /api/v1/manage/nagad error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'নগদ পেমেন্ট তালিকা লোড করা যায়নি।' },
      { status: 500 },
    )
  }
})

export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON' }, { status: 400 })
    }

    const orderId = typeof parsed.data.orderId === 'string' ? parsed.data.orderId.trim() : ''
    const action = parsed.data.action === 'approve' ? 'approve' : parsed.data.action === 'reject' ? 'reject' : ''
    const note = typeof parsed.data.note === 'string' ? parsed.data.note.trim().slice(0, 300) : ''

    if (!orderId || !action) {
      return NextResponse.json(
        { success: false, error: 'orderId এবং action (approve/reject) আবশ্যক।' },
        { status: 400 },
      )
    }

    const payload = await getPayload({ config })
    const order = (await payload.findByID({
      collection: 'orders' as any,
      id: orderId,
      depth: 1,
      overrideAccess: true,
    })) as any

    if (!order) {
      return NextResponse.json({ success: false, error: 'অর্ডারটি খুঁজে পাওয়া যায়নি।' }, { status: 404 })
    }

    if (action === 'reject') {
      await payload.update({
        collection: 'orders' as any,
        id: orderId,
        data: {
          paymentStatus: 'failed',
          status: 'cancelled',
          nagad: {
            ...(order.nagad || {}),
            verificationNote: note || 'Rejected by Admin',
          },
        },
        overrideAccess: true,
      })
      return NextResponse.json({ success: true, message: 'নগদ পেমেন্টটি বাতিল করা হয়েছে।' })
    }

    // Approve & Auto-Enroll
    await payload.update({
      collection: 'orders' as any,
      id: orderId,
      data: {
        paymentStatus: 'paid',
        status: 'completed',
        nagad: {
          ...(order.nagad || {}),
          verifiedAt: new Date().toISOString(),
          verificationNote: note || 'Approved by Admin',
        },
      },
      overrideAccess: true,
    })

    const studentId =
      typeof order.customer === 'object' && order.customer
        ? String(order.customer.id)
        : order.customer
          ? String(order.customer)
          : ''

    let enrolledCoursesCount = 0
    if (studentId && Array.isArray(order.items)) {
      for (const item of order.items) {
        const courseId =
          typeof item?.product === 'object' && item.product
            ? String(item.product.id)
            : item?.product
              ? String(item.product)
              : ''
        if (!courseId) continue

        const existingEnr = await payload.find({
          collection: 'enrollments' as any,
          where: {
            and: [
              { student: { equals: studentId } },
              { course: { equals: courseId } },
            ],
          },
          limit: 1,
          overrideAccess: true,
        })

        if (existingEnr.docs.length > 0) {
          const enrDoc = existingEnr.docs[0] as any
          if (enrDoc.status !== 'active') {
            await payload.update({
              collection: 'enrollments' as any,
              id: enrDoc.id,
              data: { status: 'active' },
              overrideAccess: true,
            })
          }
          enrolledCoursesCount++
        } else {
          await payload.create({
            collection: 'enrollments' as any,
            data: {
              student: studentId,
              course: courseId,
              order: orderId,
              status: 'active',
              enrolledAt: new Date().toISOString(),
            },
            overrideAccess: true,
          })
          enrolledCoursesCount++
        }
      }
    }

    return NextResponse.json({
      success: true,
      enrolledCoursesCount,
      message: `নগদ পেমেন্ট অনুমোদিত হয়েছে এবং ${enrolledCoursesCount}টি কোর্সে স্বয়ংক্রিয়ভাবে অ্যাক্সেস দেওয়া হয়েছে!`,
    })
  } catch (error: any) {
    console.error('POST /api/v1/manage/nagad error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'নগদ পেমেন্ট অনুমোদন করা যায়নি।' },
      { status: 500 },
    )
  }
})
