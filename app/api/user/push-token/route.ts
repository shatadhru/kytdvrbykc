import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import cache from '@/payload/lib/cache'
import { requireMobileOrWebAuth } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'

export const dynamic = 'force-dynamic'

interface StoredPushToken {
  token: string
  platform: 'android' | 'ios'
  deviceName: string
  updatedAt: string
}

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function POST(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const auth = await requireMobileOrWebAuth(payload, req)
    if (!auth.ok) return auth.response

    const body = await req.json().catch(() => null)
    const token = typeof body?.token === 'string' ? body.token.trim() : ''
    const platform = body?.platform
    const deviceName = typeof body?.deviceName === 'string' ? body.deviceName.trim().slice(0, 100) : 'Mobile Device'

    if (!token || token.length > 512) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'Valid push token is required.' }, { status: 400 }),
      )
    }

    if (platform !== 'android' && platform !== 'ios') {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'platform must be "android" or "ios".' }, { status: 400 }),
      )
    }

    const key = `push:tokens:${auth.user.id}`
    const existing = ((await cache.get(key).catch(() => null)) as StoredPushToken[] | null) || []
    const filtered = Array.isArray(existing) ? existing.filter((t) => t.token !== token) : []
    const updated: StoredPushToken[] = [
      { token, platform, deviceName, updatedAt: new Date().toISOString() },
      ...filtered,
    ].slice(0, 5)

    await cache.set(key, updated, 60 * 60 * 24 * 180)

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        message: 'Push notification token registered.',
      }),
    )
  } catch (error: any) {
    console.error('POST /api/user/push-token error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to save push token.' },
        { status: 500 },
      ),
    )
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const auth = await requireMobileOrWebAuth(payload, req)
    if (!auth.ok) return auth.response

    const body = await req.json().catch(() => null)
    const token = typeof body?.token === 'string' ? body.token.trim() : ''
    const key = `push:tokens:${auth.user.id}`

    if (token) {
      const existing = ((await cache.get(key).catch(() => null)) as StoredPushToken[] | null) || []
      const filtered = Array.isArray(existing) ? existing.filter((t) => t.token !== token) : []
      await cache.set(key, filtered, 60 * 60 * 24 * 180)
    } else {
      await cache.del(key).catch(() => {})
    }

    return withMobileCors(req, NextResponse.json({ success: true }))
  } catch (error: any) {
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to remove push token.' },
        { status: 500 },
      ),
    )
  }
}
