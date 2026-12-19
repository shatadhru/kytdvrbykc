import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import cache from '@/payload/lib/cache'
import { requireMobileOrWebAuth } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'
import { markNotificationAsRead } from '@/utils/notifications/storage'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const payload = await getPayload({ config })
    const auth = await requireMobileOrWebAuth(payload, req)
    if (!auth.ok) return auth.response

    const email = (auth.user.email || '').toLowerCase()
    if (email && id) {
      markNotificationAsRead(id, email)
      const key = `notif:read:${email}`
      const existing = (await cache.get(key).catch(() => null)) as string[] | null
      const merged = Array.from(new Set([...(Array.isArray(existing) ? existing : []), id])).slice(-200)
      await cache.set(key, merged, 60 * 60 * 24 * 90).catch(() => {})
    }

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        id,
        isRead: true,
      }),
    )
  } catch (error: any) {
    console.error('PATCH /api/mobile/notifications/[id]/read error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to mark notification as read.' },
        { status: 500 },
      ),
    )
  }
}
