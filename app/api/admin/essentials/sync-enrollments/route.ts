import fs from 'fs'
import path from 'path'
import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { validateApiKey } from '@/lib/apiKeyAuth'

export const dynamic = 'force-dynamic'

const COURSE_SLUG_BY_ID: Record<number, string> = {
  319: 'course-319',
  329: 'course-329',
  527: 'course-527',
  529: 'ssc-28-higher-math-basic-to-premium',
}

async function authorizeAdminOrKey(req: NextRequest, payload: any): Promise<boolean> {
  if (validateApiKey(req).authorized) return true
  const session = await getServerSession(payload, req.headers).catch(() => null)
  return Boolean(session?.user?.id && (session.user as { role?: string }).role === 'admin')
}

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    if (!(await authorizeAdminOrKey(req, payload))) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const enrollmentsFile = path.join(process.cwd(), 'data', 'enrollments.json')
    const rawEnrollments: any[] = fs.existsSync(enrollmentsFile)
      ? JSON.parse(fs.readFileSync(enrollmentsFile, 'utf8'))
      : []

    const dbCount = await payload.count({
      collection: 'enrollments' as any,
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      sourceCount: Array.isArray(rawEnrollments) ? rawEnrollments.length : 0,
      dbCount: dbCount.totalDocs || 0,
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to check enrollments' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    if (!(await authorizeAdminOrKey(req, payload))) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const enrollmentsFile = path.join(process.cwd(), 'data', 'enrollments.json')
    if (!fs.existsSync(enrollmentsFile)) {
      return NextResponse.json({ success: false, error: 'data/enrollments.json not found' }, { status: 404 })
    }

    const rawEnrollments: any[] = JSON.parse(fs.readFileSync(enrollmentsFile, 'utf8'))
    const usersFile = path.join(process.cwd(), 'data', 'users.json')
    const rawUsers: any[] = fs.existsSync(usersFile) ? JSON.parse(fs.readFileSync(usersFile, 'utf8')) : []
    const wpIdToEmail = new Map<number, string>()
    for (const u of rawUsers) {
      if (u?.ID && u?.user_email) wpIdToEmail.set(Number(u.ID), String(u.user_email).trim().toLowerCase())
    }

    const [dbUsers, dbProducts, dbEnrollments] = await Promise.all([
      payload.find({ collection: 'users', limit: 20000, depth: 0, select: { email: true }, overrideAccess: true }),
      payload.find({ collection: 'products', limit: 200, depth: 0, select: { slug: true, title: true }, overrideAccess: true }),
      payload.find({ collection: 'enrollments' as any, limit: 25000, depth: 0, select: { student: true, course: true }, overrideAccess: true }),
    ])

    const userIdByEmail = new Map<string, string>()
    for (const u of dbUsers.docs as any[]) {
      if (u.email) userIdByEmail.set(String(u.email).trim().toLowerCase(), String(u.id))
    }

    const courseIdBySlug = new Map<string, string>()
    const courseIdByTitle = new Map<string, string>()
    for (const p of dbProducts.docs as any[]) {
      if (p.slug) courseIdBySlug.set(String(p.slug).trim(), String(p.id))
      if (p.title) courseIdByTitle.set(String(p.title).trim().toLowerCase(), String(p.id))
    }

    const existingKeys = new Set<string>()
    for (const e of dbEnrollments.docs as any[]) {
      const sId = typeof e.student === 'object' ? e.student?.id : e.student
      const cId = typeof e.course === 'object' ? e.course?.id : e.course
      if (sId && cId) existingKeys.add(`${sId}_${cId}`)
    }

    let created = 0
    let skippedExisting = 0
    let skippedUnmatched = 0
    const BATCH_SIZE = 30

    for (let i = 0; i < rawEnrollments.length; i += BATCH_SIZE) {
      const chunk = rawEnrollments.slice(i, i + BATCH_SIZE)
      await Promise.all(
        chunk.map(async (en: any) => {
          const email = String(en.user_email || wpIdToEmail.get(Number(en.user_id)) || '')
            .trim()
            .toLowerCase()
          const studentId = email ? userIdByEmail.get(email) : undefined
          if (!studentId) {
            skippedUnmatched++
            return
          }

          const wpCourseId = Number(en.course_id)
          const slugCandidate = COURSE_SLUG_BY_ID[wpCourseId] || `course-${wpCourseId}`
          const titleCandidate = String(en.course_title || '').trim().toLowerCase()
          const courseId =
            courseIdBySlug.get(slugCandidate) ||
            (titleCandidate ? courseIdByTitle.get(titleCandidate) : undefined)
          if (!courseId) {
            skippedUnmatched++
            return
          }

          const key = `${studentId}_${courseId}`
          if (existingKeys.has(key)) {
            skippedExisting++
            return
          }

          const status =
            en.status === 'cancel' || en.status === 'cancelled'
              ? 'revoked'
              : en.status === 'on-hold'
              ? 'suspended'
              : 'active'

          await payload
            .create({
              collection: 'enrollments' as any,
              data: {
                student: studentId,
                course: courseId,
                status,
                enrolledAt: en.enrolled_at || new Date().toISOString(),
                completedLessons: [],
              } as any,
              overrideAccess: true,
            })
            .then(() => {
              existingKeys.add(key)
              created++
            })
            .catch(() => {
              skippedUnmatched++
            })
        }),
      )
    }

    return NextResponse.json({
      success: true,
      created,
      skippedExisting,
      skippedUnmatched,
      totalInDb: existingKeys.size,
      sourceCount: rawEnrollments.length,
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Enrollment sync failed' }, { status: 500 })
  }
}
