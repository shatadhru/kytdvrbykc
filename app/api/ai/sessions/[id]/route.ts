import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'

export const dynamic = 'force-dynamic'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const doc: any = await payload
      .findByID({
        collection: 'ai-chat-sessions' as any,
        id,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null)

    if (!doc) {
      return NextResponse.json({ success: false, error: 'চ্যাট পাওয়া যায়নি।' }, { status: 404 })
    }

    const isAdmin = (session.user as { role?: string }).role === 'admin'
    const ownerId = typeof doc.student === 'object' && doc.student ? doc.student.id : doc.student
    if (!isAdmin && String(ownerId) !== String(session.user.id)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    return NextResponse.json({
      success: true,
      session: {
        id: String(doc.id),
        title: String(doc.title || 'নতুন আলোচনা'),
        userMessageCount: Number(doc.userMessageCount || 0),
        isLocked: Boolean(doc.isLocked),
        messages: Array.isArray(doc.messages) ? doc.messages : [],
      },
    })
  } catch (error: any) {
    console.error('GET /api/ai/sessions/[id] error:', error)
    return NextResponse.json({ success: false, error: 'লোড করা যায়নি।' }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const doc: any = await payload
      .findByID({
        collection: 'ai-chat-sessions' as any,
        id,
        depth: 0,
        overrideAccess: true,
      })
      .catch(() => null)

    if (!doc) {
      return NextResponse.json({ success: false, error: 'Not found' }, { status: 404 })
    }

    const isAdmin = (session.user as { role?: string }).role === 'admin'
    const ownerId = typeof doc.student === 'object' && doc.student ? doc.student.id : doc.student
    if (!isAdmin && String(ownerId) !== String(session.user.id)) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    await payload.delete({
      collection: 'ai-chat-sessions' as any,
      id,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('DELETE /api/ai/sessions/[id] error:', error)
    return NextResponse.json({ success: false, error: 'ডিলিট করা যায়নি।' }, { status: 500 })
  }
}
