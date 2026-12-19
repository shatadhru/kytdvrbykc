import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import cache from '@/payload/lib/cache'
import { requireMobileOrWebAuth } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'
import { getBroadcastHistory } from '@/utils/notifications/storage'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const auth = await requireMobileOrWebAuth(payload, req)
    if (!auth.ok) return auth.response

    const email = (auth.user.email || '').toLowerCase()
    const role = (auth.user.role || 'user').toLowerCase()

    const [dRaw, rRaw] = await Promise.all([
      email ? cache.get(`notif:dismissed:${email}`).catch(() => null) : null,
      email ? cache.get(`notif:read:${email}`).catch(() => null) : null,
    ])
    const dismissed = new Set(Array.isArray(dRaw) ? dRaw.map(String) : [])
    const read = new Set(Array.isArray(rRaw) ? rRaw.map(String) : [])

    const allBroadcasts = getBroadcastHistory()
    const notifications = allBroadcasts
      .filter(
        (b) =>
          b.channels?.includes('in_app') &&
          (!email || (!b.deletedBy?.includes(email) && !dismissed.has(String(b.id)))),
      )
      .filter((b) => {
        if (b.target === 'all') return true
        if (b.target === 'role') return b.targetValue?.toLowerCase().includes(role) || false
        if (b.target === 'specific') {
          return (
            b.targetValue?.toLowerCase() === email ||
            b.recipientEmails?.includes(email) ||
            false
          )
        }
        if (b.target === 'bulk') return b.recipientEmails?.includes(email) || false
        return false
      })
      .slice(0, 50)
      .map((b) => ({
        id: b.id,
        title: b.title,
        message: b.message,
        priority: b.priority,
        actionUrl: b.actionUrl,
        actionText: b.actionText,
        imageUrl: b.imageUrl,
        sentAt: b.sentAt,
        isRead: email ? Boolean(b.readBy?.includes(email) || read.has(String(b.id))) : false,
      }))

    const unreadCount = notifications.filter((n) => !n.isRead).length

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        notifications,
        unreadCount,
      }),
    )
  } catch (error: any) {
    console.error('GET /api/mobile/notifications error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to fetch notifications.' },
        { status: 500 },
      ),
    )
  }
}
