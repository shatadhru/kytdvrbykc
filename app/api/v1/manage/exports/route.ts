import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'

export const OPTIONS = handleManageOptions

export const GET = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const payload = await getPayload({ config })
    const { searchParams } = new URL(req.url)
    const type = searchParams.get('type') || 'users' // users | enrollments | transactions

    if (type === 'enrollments') {
      const enrRes = await payload.find({
        collection: 'enrollments' as any,
        limit: 2000,
        depth: 1,
        sort: '-createdAt',
        overrideAccess: true,
      })
      const rows = (enrRes.docs as any[]).map((e) => {
        const student = typeof e.student === 'object' && e.student ? e.student : null
        const course = typeof e.course === 'object' && e.course ? e.course : null
        const totalLessons = Array.isArray(course?.lessons) ? course.lessons.length : 0
        const completed = Array.isArray(e.completedLessons) ? e.completedLessons.length : 0
        const progress = totalLessons > 0 ? Math.min(100, Math.round((completed / totalLessons) * 100)) : 0
        return {
          id: String(e.id),
          studentName: student?.name || 'শিক্ষার্থী',
          studentEmail: student?.email || '',
          phone: student?.phone || '',
          sscBatch: student?.sscBatch || '',
          hscBatch: student?.hscBatch || '',
          courseTitle: course?.title || 'কোর্স',
          status: e.status || 'active',
          progressPercent: progress,
          enrolledAt: e.enrolledAt || e.createdAt,
        }
      })
      return NextResponse.json({ success: true, type, rows })
    }

    if (type === 'transactions') {
      const ordersRes = await payload.find({
        collection: 'orders' as any,
        limit: 2000,
        depth: 1,
        sort: '-createdAt',
        overrideAccess: true,
      })
      const rows = (ordersRes.docs as any[]).map((o) => {
        const customer = typeof o.customer === 'object' && o.customer ? o.customer : null
        const name = o.shippingAddress?.firstName
          ? `${o.shippingAddress.firstName} ${o.shippingAddress.lastName || ''}`.trim()
          : customer?.name || 'শিক্ষার্থী'
        const email = o.customerEmail || customer?.email || ''
        const phone = o.shippingAddress?.phone || o.nagad?.senderNumber || customer?.phone || ''
        const courses = Array.isArray(o.items)
          ? o.items
              .map((i: any) => (typeof i.product === 'object' && i.product?.title ? i.product.title : 'কোর্স'))
              .join(', ')
          : ''
        const trxId = o.bkash?.trxID || o.nagad?.manualTrxId || o.bkash?.paymentID || ''
        return {
          id: String(o.id),
          invoiceNo: `UTM-${String(o.id).slice(-8).toUpperCase()}`,
          customerName: name,
          customerEmail: email,
          phone,
          courses,
          amount: Number(o.amount || 0),
          paymentMethod: o.paymentMethod || 'online',
          paymentStatus: o.paymentStatus || 'pending',
          status: o.status || 'processing',
          trxId,
          createdAt: o.createdAt,
        }
      })
      return NextResponse.json({ success: true, type, rows })
    }

    // Default: users with SSC, HSC, Batch & Enrolled Course Names
    const [usersRes, enrRes] = await Promise.all([
      payload.find({
        collection: 'users',
        limit: 2000,
        depth: 0,
        sort: '-createdAt',
        overrideAccess: true,
      }),
      payload.find({
        collection: 'enrollments' as any,
        limit: 5000,
        depth: 1,
        overrideAccess: true,
      }),
    ])

    const coursesByUser = new Map<string, string[]>()
    for (const e of enrRes.docs as any[]) {
      const uid = typeof e.student === 'object' && e.student ? String(e.student.id) : String(e.student)
      const courseTitle = typeof e.course === 'object' && e.course ? e.course.title : ''
      if (courseTitle) {
        if (!coursesByUser.has(uid)) coursesByUser.set(uid, [])
        coursesByUser.get(uid)!.push(`${courseTitle} (${e.status || 'active'})`)
      }
    }

    const rows = (usersRes.docs as any[]).map((u) => {
      const uid = String(u.id)
      const enrolledCourses = coursesByUser.get(uid) || []
      return {
        id: uid,
        name: u.name || 'শিক্ষার্থী',
        email: u.email || '',
        phone: u.phone || '',
        sscBatch: u.sscBatch || '',
        hscBatch: u.hscBatch || '',
        role: u.role || 'user',
        isBanned: Boolean(u.isBanned),
        courses: enrolledCourses.join('; ') || 'কোনো কোর্স নেই',
        courseCount: enrolledCourses.length,
        createdAt: u.createdAt,
      }
    })

    return NextResponse.json({ success: true, type: 'users', rows })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/exports]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to generate export data.' },
      { status: 500 },
    )
  }
})
