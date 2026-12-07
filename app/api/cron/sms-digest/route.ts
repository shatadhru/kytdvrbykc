import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { sendAuthorSmsDigest } from '@/lib/smsDigest'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const secret = req.headers.get('x-cron-secret') || req.nextUrl.searchParams.get('secret') || ''
  const expected = process.env.LMS_API_KEY || process.env.CRON_SECRET || ''
  const payload = await getPayload({ config })
  const session = await getServerSession(payload, req.headers).catch(() => null)
  const isAdmin = (session?.user as { role?: string } | undefined)?.role === 'admin'

  if (!isAdmin && (!expected || secret !== expected)) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const result = await sendAuthorSmsDigest(payload, { force: false })
  return NextResponse.json({ success: true, ...result })
}

export async function POST(req: NextRequest) {
  const payload = await getPayload({ config })
  const session = await getServerSession(payload, req.headers)
  if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
  }

  const result = await sendAuthorSmsDigest(payload, { force: true })
  return NextResponse.json({ success: true, ...result })
}
