import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'

function parseDeviceLabel(ua: string): string {
  const s = ua || ''
  let os = 'অজানা ডিভাইস'
  if (/android/i.test(s)) os = 'Android'
  else if (/iphone|ipad|ipod/i.test(s)) os = 'iOS (iPhone/iPad)'
  else if (/windows/i.test(s)) os = 'Windows PC'
  else if (/mac os|macintosh/i.test(s)) os = 'Mac'
  else if (/linux/i.test(s)) os = 'Linux'

  let browser = ''
  if (/edg\//i.test(s)) browser = 'Edge'
  else if (/chrome|crios/i.test(s)) browser = 'Chrome'
  else if (/firefox|fxios/i.test(s)) browser = 'Firefox'
  else if (/safari/i.test(s)) browser = 'Safari'

  return browser ? `${os} • ${browser}` : os
}

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const res = await payload.find({
      collection: 'sessions' as any,
      where: { user: { equals: session.user.id } },
      sort: '-createdAt',
      limit: 20,
      overrideAccess: true,
    })

    const currentSessionId = String((session as any).session?.id || '')
    const devices = (res.docs || []).map((s: any) => ({
      id: String(s.id),
      deviceName: parseDeviceLabel(s.userAgent || ''),
      ipAddress: s.ipAddress || '—',
      createdAt: s.createdAt,
      expiresAt: s.expiresAt,
      isCurrent: String(s.id) === currentSessionId,
    }))

    return NextResponse.json({
      success: true,
      maxDevices: 3,
      devices,
    })
  } catch (error: any) {
    console.error('GET /api/user/devices error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'ডিভাইস তালিকা লোড করা যায়নি।' },
      { status: 500 },
    )
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const targetId = searchParams.get('id')
    const currentSessionId = String((session as any).session?.id || '')

    if (targetId === 'others') {
      const res = await payload.find({
        collection: 'sessions' as any,
        where: { user: { equals: session.user.id } },
        limit: 50,
        overrideAccess: true,
      })
      for (const s of res.docs || []) {
        if (String(s.id) !== currentSessionId) {
          await payload.delete({
            collection: 'sessions' as any,
            id: s.id,
            overrideAccess: true,
          })
        }
      }
      return NextResponse.json({ success: true, message: 'অন্যান্য সব ডিভাইস লগআউট করা হয়েছে।' })
    }

    if (!targetId) {
      return NextResponse.json({ success: false, error: 'Session ID is required.' }, { status: 400 })
    }

    const found = await payload.find({
      collection: 'sessions' as any,
      where: {
        and: [
          { id: { equals: targetId } },
          { user: { equals: session.user.id } },
        ],
      },
      limit: 1,
      overrideAccess: true,
    })

    if (found.docs.length === 0) {
      return NextResponse.json({ success: false, error: 'ডিভাইস সেশন পাওয়া যায়নি।' }, { status: 404 })
    }

    await payload.delete({
      collection: 'sessions' as any,
      id: targetId,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, message: 'ডিভাইসটি লগআউট করা হয়েছে।' })
  } catch (error: any) {
    console.error('DELETE /api/user/devices error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'ডিভাইস লগআউট করা যায়নি।' },
      { status: 500 },
    )
  }
}
