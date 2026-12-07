import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { getDhakaDateKey } from '@/lib/analytics/dhakaTime'

const ALLOWED_EVENTS = new Set(['course_view', 'add_to_cart'])
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/

function computeVisitorHash(req: NextRequest, dateKey: string, userId?: string): string {
  const forwarded = req.headers.get('x-forwarded-for') || ''
  const ip = forwarded.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'anon'
  const ua = req.headers.get('user-agent') || 'unknown'
  const secret = process.env.PAYLOAD_SECRET || process.env.BETTER_AUTH_SECRET || 'utm-analytics'
  const raw = userId ? `u:${userId}:${dateKey}:${secret}` : `g:${ip}:${ua}:${dateKey}:${secret}`
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24)
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    const rawEvents = Array.isArray(body?.events) ? body.events.slice(0, 10) : []

    if (rawEvents.length === 0) {
      return NextResponse.json({ accepted: 0 }, { status: 202 })
    }

    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers).catch(() => null)
    const userId = session?.user?.id ? String(session.user.id) : undefined
    const dateKey = getDhakaDateKey()
    const visitorHash = computeVisitorHash(req, dateKey, userId)

    let accepted = 0

    for (const ev of rawEvents) {
      const eventType = typeof ev?.type === 'string' ? ev.type : ''
      const courseId = typeof ev?.courseId === 'string' ? ev.courseId.trim() : ''

      if (!ALLOWED_EVENTS.has(eventType) || !SAFE_ID_RE.test(courseId)) {
        continue
      }

      if (eventType === 'course_view') {
        const dedupeKey = `view:${courseId}:${visitorHash}:${dateKey}`
        const existing = await payload.find({
          collection: 'analytics-events' as any,
          where: { dedupeKey: { equals: dedupeKey } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        if (existing.docs.length > 0) {
          continue
        }
        await payload.create({
          collection: 'analytics-events' as any,
          data: {
            eventType: 'course_view',
            course: courseId,
            visitorHash,
            ...(userId ? { user: userId } : {}),
            dateKey,
            dedupeKey,
          },
          overrideAccess: true,
        })
        accepted += 1
      } else if (eventType === 'add_to_cart') {
        const windowBucket = Math.floor(Date.now() / (10 * 1000))
        const dedupeKey = `cart:${courseId}:${visitorHash}:${windowBucket}`
        const existing = await payload.find({
          collection: 'analytics-events' as any,
          where: { dedupeKey: { equals: dedupeKey } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        if (existing.docs.length > 0) {
          continue
        }
        await payload.create({
          collection: 'analytics-events' as any,
          data: {
            eventType: 'add_to_cart',
            course: courseId,
            visitorHash,
            ...(userId ? { user: userId } : {}),
            dateKey,
            dedupeKey,
          },
          overrideAccess: true,
        })
        accepted += 1
      }
    }

    return NextResponse.json({ accepted }, { status: 202 })
  } catch {
    // Never fail loudly or block public UX
    return NextResponse.json({ accepted: 0 }, { status: 202 })
  }
}
