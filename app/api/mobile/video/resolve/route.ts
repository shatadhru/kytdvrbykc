import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getMobileOrWebSession } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'
import { decryptVideoHash } from '@/utils/videoHash'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    const token = typeof body?.token === 'string' ? body.token.trim() : ''
    const classId = typeof body?.classId === 'string' ? body.classId.trim() : undefined

    if (!token) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: 'Missing playback token.' }, { status: 400 }),
      )
    }

    const payload = await getPayload({ config })
    const auth = await getMobileOrWebSession(payload, req)

    if (auth.errorStatus === 403) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: auth.errorMessage || 'Forbidden' }, { status: 403 }),
      )
    }

    const result = decryptVideoHash(token, {
      currentUserId: auth.user?.id,
      classId,
    })

    if (!result.success) {
      return withMobileCors(
        req,
        NextResponse.json({ success: false, error: result.error }, { status: 403 }),
      )
    }

    return withMobileCors(
      req,
      NextResponse.json({
        success: true,
        streamUrl: result.url,
      }),
    )
  } catch (error: any) {
    console.error('POST /api/mobile/video/resolve error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Failed to resolve playback stream.' },
        { status: 500 },
      ),
    )
  }
}
