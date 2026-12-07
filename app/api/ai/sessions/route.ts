import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import cache from '@/payload/lib/cache'

export const dynamic = 'force-dynamic'

const DAILY_SESSIONS_LIMIT = 4
const MAX_MESSAGES_PER_CHAT = 5
const DAILY_IMAGES_LIMIT = 3

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const userId = String(session.user.id)
    const isAdmin = (session.user as { role?: string }).role === 'admin'
    const today = new Date().toISOString().slice(0, 10)

    const sessionsCacheKey = `ai:sessions:${userId}:${today}`
    const imagesCacheKey = `ai:media:${userId}:${today}:image`
    const textLimitKey = `ai:limit:user:${userId}:${today}`
    const nudityBlockKey = `ai:nudity_block:${userId}`

    const [listRes, cachedDailySessions, cachedImagesUsed, cachedTextCount, cachedBlock, aiSettings, userDoc, enrollmentsRes] =
      await Promise.all([
        payload.find({
          collection: 'ai-chat-sessions' as any,
          where: { student: { equals: userId } },
          sort: '-updatedAt',
          limit: 25,
          depth: 0,
          select: {
            title: true,
            userMessageCount: true,
            isLocked: true,
            utcDay: true,
            updatedAt: true,
          },
          overrideAccess: true,
        }),
        cache.get(sessionsCacheKey),
        cache.get(imagesCacheKey),
        cache.get(textLimitKey),
        cache.get(nudityBlockKey),
        payload.findGlobal({ slug: 'ai-settings', depth: 0, overrideAccess: true }).catch(() => null),
        payload.findByID({ collection: 'users', id: userId, depth: 0, overrideAccess: true }).catch(() => null),
        payload.find({
          collection: 'enrollments' as any,
          where: { and: [{ student: { equals: userId } }, { status: { equals: 'active' } }] },
          depth: 1,
          limit: 20,
          overrideAccess: true,
        }).catch(() => ({ docs: [] })),
      ])

    const isPaidEnrolled = (enrollmentsRes.docs as any[]).some((enr) => {
      const course = typeof enr.course === 'object' && enr.course ? enr.course : null
      const order = typeof enr.order === 'object' && enr.order ? enr.order : null
      const price = Number(course?.priceInBDT ?? course?.priceInBdt ?? course?.price ?? 0)
      const paid = Number(order?.total ?? order?.amount ?? 0)
      return price > 0 || paid > 0
    })

    const sessionsLimit = isPaidEnrolled
      ? Number((aiSettings as any)?.dailyChatPagesLimit ?? DAILY_SESSIONS_LIMIT)
      : 3
    const maxMsgsPerChat = Number((aiSettings as any)?.maxMessagesPerChat ?? MAX_MESSAGES_PER_CHAT)
    const imagesUploadLimit = Number((aiSettings as any)?.dailyImageUploadLimit ?? DAILY_IMAGES_LIMIT)
    const dailyTokenLimit = isPaidEnrolled ? 20 : Number((aiSettings as any)?.unpaidDailyLimit ?? 3)

    let dailySessionsUsed = typeof cachedDailySessions === 'number' ? cachedDailySessions : null
    if (dailySessionsUsed === null) {
      const countRes = await payload.count({
        collection: 'ai-chat-sessions' as any,
        where: {
          and: [
            { student: { equals: userId } },
            { utcDay: { equals: today } },
          ],
        },
        overrideAccess: true,
      })
      dailySessionsUsed = countRes.totalDocs || 0
      await cache.set(sessionsCacheKey, dailySessionsUsed, 86400).catch(() => {})
    }

    const imagesUsed = typeof cachedImagesUsed === 'number' ? cachedImagesUsed : 0
    const imagesRemaining = isAdmin ? null : Math.max(0, imagesUploadLimit - imagesUsed)

    const textUsed = typeof cachedTextCount === 'number' ? cachedTextCount : 0
    const tokensRemaining = isAdmin ? null : Math.max(0, dailyTokenLimit - textUsed)

    const aiBanned = Boolean((userDoc as any)?.aiBanned)
    const dbBlockedUntil = (userDoc as any)?.aiBlockedUntil ? new Date((userDoc as any).aiBlockedUntil).getTime() : 0
    const redisBlockedUntil =
      cachedBlock && typeof (cachedBlock as any).blockedUntil === 'string'
        ? new Date((cachedBlock as any).blockedUntil).getTime()
        : 0
    const effectiveBlockMs = Math.max(dbBlockedUntil, redisBlockedUntil)
    const isTempBlocked = !isAdmin && effectiveBlockMs > Date.now()
    const blockedUntil = isTempBlocked ? new Date(effectiveBlockMs).toISOString() : null
    const blockReason = (userDoc as any)?.aiBlockReason || (cachedBlock as any)?.reason || ''

    const sessions = (listRes.docs as any[]).map((d) => ({
      id: String(d.id),
      title: String(d.title || 'নতুন আলোচনা'),
      userMessageCount: Number(d.userMessageCount || 0),
      isLocked: Boolean(d.isLocked),
      updatedAt: d.updatedAt,
    }))

    return NextResponse.json({
      success: true,
      sessions,
      blockStatus: isAdmin
        ? { aiBanned: false, isBlocked: false }
        : {
            aiBanned,
            isBlocked: aiBanned || isTempBlocked,
            blockedUntil,
            reason: blockReason,
          },
      quota: {
        isAdmin,
        unlimited: isAdmin,
        isPaidEnrolled,
        tokensRemaining,
        dailyLimit: isAdmin ? null : dailyTokenLimit,
        dailySessionsUsed,
        dailySessionsLimit: isAdmin ? null : sessionsLimit,
        dailySessionsRemaining: isAdmin ? null : Math.max(0, sessionsLimit - dailySessionsUsed),
        imagesRemaining,
        imagesLimit: isAdmin ? null : imagesUploadLimit,
        maxMessagesPerChat: isAdmin ? null : maxMsgsPerChat,
      },
    })
  } catch (error: any) {
    console.error('GET /api/ai/sessions error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'চ্যাট হিস্ট্রি লোড করা যায়নি।' },
      { status: 500 },
    )
  }
}
