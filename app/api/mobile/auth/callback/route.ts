import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getMobileOrWebSession } from '@/payload/lib/mobileAuth'
import { handleCorsPreflight, isValidMobileRedirectUri, withMobileCors } from '@/payload/lib/mobileCors'

export const dynamic = 'force-dynamic'

const DEFAULT_MOBILE_CALLBACK = 'delowarsir://auth/callback'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const rawRedirect = url.searchParams.get('redirect') || DEFAULT_MOBILE_CALLBACK

    if (!isValidMobileRedirectUri(rawRedirect)) {
      return withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: 'Invalid mobile redirect URI.' },
          { status: 400 },
        ),
      )
    }

    const payload = await getPayload({ config })
    const auth = await getMobileOrWebSession(payload, req)

    if (!auth.user || !auth.session) {
      const target = new URL(rawRedirect)
      target.searchParams.set('error', auth.errorStatus === 403 ? 'banned' : 'unauthorized')
      return NextResponse.redirect(target.toString())
    }

    let token: string = auth.session?.token || ''
    if (!token && auth.session?.id) {
      try {
        const sessionDoc = await payload.findByID({
          collection: 'sessions' as any,
          id: auth.session.id,
          depth: 0,
          overrideAccess: true,
        })
        token = (sessionDoc as any)?.token || ''
      } catch {
        token = ''
      }
    }

    if (!token) {
      const target = new URL(rawRedirect)
      target.searchParams.set('error', 'missing_session_token')
      return NextResponse.redirect(target.toString())
    }

    const target = new URL(rawRedirect)
    target.searchParams.set('token', token)
    return NextResponse.redirect(target.toString())
  } catch (error: any) {
    console.error('GET /api/mobile/auth/callback error:', error)
    return withMobileCors(
      req,
      NextResponse.json(
        { success: false, error: error?.message || 'Internal server error.' },
        { status: 500 },
      ),
    )
  }
}
