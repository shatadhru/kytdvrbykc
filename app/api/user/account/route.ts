import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireMobileOrWebAuth } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'
import cache from '@/payload/lib/cache'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

/**
 * DELETE /api/user/account
 * Mandatory for Google Play Store & Apple App Store:
 * Permanently anonymizes the authenticated user's PII, revokes all active
 * sessions/devices, deletes linked auth accounts, and clears push tokens.
 */
export async function DELETE(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const auth = await requireMobileOrWebAuth(payload, req)
    if (!auth.ok) return auth.response

    const userId = auth.user.id

    // 1. Revoke all active sessions/devices for this user
    const sessionsRes = await payload.find({
      collection: 'sessions' as any,
      where: { user: { equals: userId } },
      limit: 100,
      depth: 0,
      overrideAccess: true,
    })
    for (const s of sessionsRes.docs || []) {
      await payload.delete({
        collection: 'sessions' as any,
        id: s.id,
        overrideAccess: true,
      }).catch(() => {})
    }

    // 2. Delete linked OAuth / credential accounts so user cannot sign back in
    const accountsRes = await payload.find({
      collection: 'accounts' as any,
      where: { user: { equals: userId } },
      limit: 50,
      depth: 0,
      overrideAccess: true,
    }).catch(() => ({ docs: [] }))
    for (const acc of (accountsRes as any).docs || []) {
      await payload.delete({
        collection: 'accounts' as any,
        id: acc.id,
        overrideAccess: true,
      }).catch(() => {})
    }

    // 3. Clear push tokens & notification state in Redis
    await cache.del(`push:tokens:${userId}`).catch(() => {})

    // 4. Anonymize user record (preserves order/enrollment referential integrity while erasing PII)
    await payload.update({
      collection: 'users',
      id: userId,
      data: {
        email: `deleted_${userId}_${Date.now()}@deleted.local`,
        name: 'Deleted User',
        phone: '',
        image: '',
        sscBatch: '',
        hscBatch: '',
        emailVerified: false,
        isBanned: true,
        banReason: 'Account deleted by user',
      } as any,
      overrideAccess: true,
    })

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        message: 'Your account has been permanently deleted and all sessions revoked.',
      }),
    )
  } catch (error: any) {
    console.error('DELETE /api/user/account error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to delete account.' },
        { status: 500 },
      ),
    )
  }
}
