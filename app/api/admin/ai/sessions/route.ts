import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'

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
    const filter = searchParams.get('filter') || 'all'
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10))
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)))

    const where: any = {}
    if (filter === 'locked') {
      where.isLocked = { equals: true }
    }

    if (search) {
      const matchedUsers = await payload.find({
        collection: 'users',
        where: {
          or: [
            { name: { contains: search } },
            { email: { contains: search } },
            { phone: { contains: search } },
          ],
        },
        limit: 30,
        depth: 0,
        overrideAccess: true,
      })
      const userIds = matchedUsers.docs.map((u: any) => u.id)
      where.or = [{ title: { contains: search } }]
      if (userIds.length > 0) {
        where.or.push({ student: { in: userIds } })
      }
    }

    const res = await payload.find({
      collection: 'ai-chat-sessions' as any,
      where,
      page,
      limit,
      depth: 1,
      sort: '-updatedAt',
      overrideAccess: true,
    })

    const sessions = (res.docs as any[]).map((doc) => {
      const stu = typeof doc.student === 'object' && doc.student ? doc.student : null
      const msgs = Array.isArray(doc.messages) ? doc.messages : []
      return {
        id: String(doc.id),
        title: String(doc.title || 'নতুন আলোচনা'),
        utcDay: String(doc.utcDay || ''),
        userMessageCount: Number(doc.userMessageCount || 0),
        isLocked: Boolean(doc.isLocked),
        updatedAt: doc.updatedAt,
        messages: msgs,
        student: stu
          ? {
              id: String(stu.id),
              name: String(stu.name || 'শিক্ষার্থী'),
              email: String(stu.email || ''),
              phone: String(stu.phone || ''),
              aiBanned: Boolean(stu.aiBanned),
              aiBlockedUntil: stu.aiBlockedUntil || null,
              aiBlockReason: stu.aiBlockReason || '',
            }
          : {
              id: String(doc.student || ''),
              name: 'অজানা শিক্ষার্থী',
              email: '',
              phone: '',
              aiBanned: false,
              aiBlockedUntil: null,
              aiBlockReason: '',
            },
      }
    })

    return NextResponse.json({
      success: true,
      sessions,
      totalDocs: res.totalDocs,
      totalPages: res.totalPages,
      page: res.page,
    })
  } catch (err: any) {
    console.error('GET /api/admin/ai/sessions error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load AI sessions' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing session id' }, { status: 400 })
    }

    await payload.delete({
      collection: 'ai-chat-sessions' as any,
      id,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Delete failed' }, { status: 500 })
  }
}
