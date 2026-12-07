import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import cache from '@/payload/lib/cache'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const search = (searchParams.get('search') || '').trim()
    const filter = searchParams.get('filter') || 'all' // all | ai_banned | temp_blocked
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)))

    const where: any = {}
    if (search) {
      where.or = [
        { name: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
      ]
    }
    if (filter === 'ai_banned') {
      where.aiBanned = { equals: true }
    } else if (filter === 'temp_blocked') {
      where.aiBlockedUntil = { greater_than: new Date().toISOString() }
    }

    const res = await payload.find({
      collection: 'users',
      where,
      page,
      limit,
      depth: 0,
      sort: '-updatedAt',
      overrideAccess: true,
    })

    const nowMs = Date.now()
    const users = (res.docs as any[]).map((u) => {
      const blockedUntilMs = u.aiBlockedUntil ? new Date(u.aiBlockedUntil).getTime() : 0
      return {
        id: String(u.id),
        name: String(u.name || 'শিক্ষার্থী'),
        email: String(u.email || ''),
        phone: String(u.phone || ''),
        role: String(u.role || 'user'),
        aiBanned: Boolean(u.aiBanned),
        aiBlockedUntil: blockedUntilMs > nowMs ? u.aiBlockedUntil : null,
        aiBlockReason: String(u.aiBlockReason || ''),
      }
    })

    return NextResponse.json({
      success: true,
      users,
      totalDocs: res.totalDocs,
      totalPages: res.totalPages,
      page: res.page,
    })
  } catch (err: any) {
    console.error('GET /api/admin/ai/users error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load AI users' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const userId = typeof body.userId === 'string' ? body.userId.trim() : ''
    const action = typeof body.action === 'string' ? body.action.trim() : ''
    const reason = typeof body.reason === 'string' ? body.reason.trim() : ''

    if (!userId || !['ban_ai', 'unban_ai', 'clear_block'].includes(action)) {
      return NextResponse.json({ success: false, error: 'Invalid userId or action' }, { status: 400 })
    }

    if (String(session.user.id) === userId && action === 'ban_ai') {
      return NextResponse.json({ success: false, error: 'নিজেকে ব্যান করা যাবে না।' }, { status: 400 })
    }

    if (action === 'ban_ai') {
      await payload.update({
        collection: 'users',
        id: userId,
        data: {
          aiBanned: true,
          aiBlockReason: reason || 'Banned by Admin',
        } as any,
        overrideAccess: true,
      })
    } else {
      await Promise.all([
        payload.update({
          collection: 'users',
          id: userId,
          data: {
            aiBanned: false,
            aiBlockedUntil: null,
            aiBlockReason: '',
          } as any,
          overrideAccess: true,
        }),
        cache.del(`ai:nudity_block:${userId}`).catch(() => {}),
      ])
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('PATCH /api/admin/ai/users error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to update user AI status' }, { status: 500 })
  }
}
