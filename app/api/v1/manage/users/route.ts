import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { hashPassword } from 'better-auth/crypto'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

export const GET = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const payload = await getPayload({ config })
    const { searchParams } = new URL(req.url)
    const search = (searchParams.get('search') || '').trim()
    const filter = searchParams.get('filter') || 'all' // all | banned | enrolled | unassigned
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)))

    const where: any = {}
    if (search) {
      where.or = [
        { name: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
        { sscBatch: { contains: search } },
        { hscBatch: { contains: search } },
      ]
    }
    if (filter === 'banned') {
      where.isBanned = { equals: true }
    }

    const usersRes = await payload.find({
      collection: 'users',
      where,
      page,
      limit,
      depth: 0,
      sort: '-createdAt',
      overrideAccess: true,
    })

    const userIds = usersRes.docs.map((u: any) => String(u.id))

    // Batch fetch enrollments for these users (no N+1)
    const enrollmentsByUser = new Map<string, any[]>()
    if (userIds.length > 0) {
      const enrRes = await payload.find({
        collection: 'enrollments' as any,
        where: {
          student: { in: userIds },
        },
        depth: 1,
        limit: 500,
        overrideAccess: true,
      })

      for (const e of enrRes.docs as any[]) {
        const uid = typeof e.student === 'object' && e.student ? String(e.student.id) : String(e.student)
        const courseObj = typeof e.course === 'object' && e.course ? e.course : null
        const totalLessons = Array.isArray(courseObj?.lessons) ? courseObj.lessons.length : 0
        const completedCount = Array.isArray(e.completedLessons) ? e.completedLessons.length : 0
        const progressPercent =
          totalLessons > 0 ? Math.min(100, Math.round((completedCount / totalLessons) * 100)) : 0

        if (!enrollmentsByUser.has(uid)) enrollmentsByUser.set(uid, [])
        enrollmentsByUser.get(uid)!.push({
          enrollmentId: String(e.id),
          courseId: courseObj ? String(courseObj.id) : String(e.course || ''),
          courseTitle: courseObj?.title || 'কোর্স',
          courseSlug: courseObj?.slug || '',
          status: e.status || 'active',
          enrolledAt: e.enrolledAt || e.createdAt,
          completedCount,
          totalLessons,
          progressPercent,
        })
      }
    }

    let users = usersRes.docs.map((u: any) => {
      const uid = String(u.id)
      const userEnrollments = enrollmentsByUser.get(uid) || []
      return {
        id: uid,
        name: u.name || 'শিক্ষার্থী',
        email: u.email || '',
        phone: u.phone || '',
        sscBatch: u.sscBatch || '',
        hscBatch: u.hscBatch || '',
        emailVerified: Boolean(u.emailVerified),
        role: u.role || 'user',
        isBanned: Boolean(u.isBanned),
        banReason: u.banReason || '',
        createdAt: u.createdAt,
        enrollments: userEnrollments,
      }
    })

    if (filter === 'enrolled') {
      users = users.filter((u) => u.enrollments.length > 0)
    } else if (filter === 'unassigned') {
      users = users.filter((u) => u.enrollments.length === 0)
    }

    return NextResponse.json({
      success: true,
      users,
      totalDocs: usersRes.totalDocs,
      page: usersRes.page,
      totalPages: usersRes.totalPages,
    })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/users]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch users.' },
      { status: 500 },
    )
  }
})

// PATCH /api/v1/manage/users — Ban/Unban, profile update, or password reset
export const PATCH = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON.' }, { status: 400 })
    }
    const { userId, isBanned, banReason, name, phone, sscBatch, hscBatch, role, emailVerified, newPassword } = parsed.data
    if (!userId || typeof userId !== 'string') {
      return NextResponse.json({ success: false, error: '"userId" is required.' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers).catch(() => null)
    if (session?.user?.id && String(session.user.id) === userId && isBanned) {
      return NextResponse.json({ success: false, error: 'নিজের অ্যাডমিন অ্যাকাউন্ট ব্যান করা যাবে না।' }, { status: 400 })
    }

    const updateData: Record<string, any> = {}
    if (isBanned !== undefined) {
      updateData.isBanned = Boolean(isBanned)
      updateData.banReason = Boolean(isBanned) ? String(banReason || 'অ্যাডমিন কর্তৃক স্থগিত').trim() : ''
    }
    if (typeof name === 'string' && name.trim()) updateData.name = name.trim()
    if (typeof phone === 'string') updateData.phone = phone.trim()
    if (typeof sscBatch === 'string') updateData.sscBatch = sscBatch.trim()
    if (typeof hscBatch === 'string') updateData.hscBatch = hscBatch.trim()
    if (typeof emailVerified === 'boolean') updateData.emailVerified = emailVerified
    if (typeof role === 'string' && ['user', 'admin', 'teacher', 'coordinator'].includes(role)) {
      updateData.role = role
    }

    let updated: any = null
    if (Object.keys(updateData).length > 0) {
      updated = await payload.update({
        collection: 'users',
        id: userId,
        data: updateData,
        overrideAccess: true,
      })
    }

    // Optional Admin Password Reset via Better Auth credential account
    if (typeof newPassword === 'string' && newPassword.trim().length > 0) {
      if (newPassword.trim().length < 6) {
        return NextResponse.json({ success: false, error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' }, { status: 400 })
      }
      const hashedPassword = await hashPassword(newPassword.trim())
      const accountsRes = await payload.find({
        collection: 'accounts' as any,
        where: {
          and: [
            { userId: { equals: userId } },
            { providerId: { equals: 'credential' } },
          ],
        },
        limit: 1,
        overrideAccess: true,
      })

      if (accountsRes.docs.length > 0) {
        await payload.update({
          collection: 'accounts' as any,
          id: accountsRes.docs[0].id,
          data: { password: hashedPassword },
          overrideAccess: true,
        })
      } else {
        await payload.create({
          collection: 'accounts' as any,
          data: {
            userId,
            accountId: userId,
            providerId: 'credential',
            password: hashedPassword,
          },
          overrideAccess: true,
        })
      }
    }

    return NextResponse.json({
      success: true,
      user: {
        id: userId,
        isBanned: updated ? Boolean(updated.isBanned) : undefined,
        banReason: updated ? updated.banReason || '' : undefined,
      },
    })
  } catch (error: any) {
    console.error('API Error [PATCH /api/v1/manage/users]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update user.' },
      { status: 500 },
    )
  }
})

// POST /api/v1/manage/users — Enroll, suspend/activate, or remove enrollment
export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON.' }, { status: 400 })
    }
    const { action, userId, courseId, enrollmentId, status } = parsed.data
    const payload = await getPayload({ config })

    if (action === 'enroll') {
      if (!userId || !courseId) {
        return NextResponse.json({ success: false, error: '"userId" and "courseId" are required.' }, { status: 400 })
      }
      const existing = await payload.find({
        collection: 'enrollments' as any,
        where: {
          and: [
            { student: { equals: userId } },
            { course: { equals: courseId } },
          ],
        },
        limit: 1,
        overrideAccess: true,
      })

      if (existing.docs.length > 0) {
        const updated = await payload.update({
          collection: 'enrollments' as any,
          id: existing.docs[0].id,
          data: { status: 'active' },
          overrideAccess: true,
        })
        return NextResponse.json({ success: true, enrollmentId: String(updated.id) })
      }

      const created = await payload.create({
        collection: 'enrollments' as any,
        data: {
          student: userId,
          course: courseId,
          status: 'active',
          enrolledAt: new Date().toISOString(),
        },
        overrideAccess: true,
      })
      return NextResponse.json({ success: true, enrollmentId: String(created.id) }, { status: 201 })
    }

    if (action === 'update_enrollment') {
      if (!enrollmentId || !['active', 'suspended', 'revoked'].includes(status)) {
        return NextResponse.json({ success: false, error: 'Valid "enrollmentId" and "status" required.' }, { status: 400 })
      }
      await payload.update({
        collection: 'enrollments' as any,
        id: enrollmentId,
        data: { status },
        overrideAccess: true,
      })
      return NextResponse.json({ success: true })
    }

    if (action === 'remove_enrollment') {
      if (!enrollmentId) {
        return NextResponse.json({ success: false, error: '"enrollmentId" is required.' }, { status: 400 })
      }
      await payload.delete({
        collection: 'enrollments' as any,
        id: enrollmentId,
        overrideAccess: true,
      })
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ success: false, error: 'Unsupported action.' }, { status: 400 })
  } catch (error: any) {
    console.error('API Error [POST /api/v1/manage/users]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Enrollment action failed.' },
      { status: 500 },
    )
  }
})
