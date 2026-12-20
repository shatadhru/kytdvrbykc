import { NextResponse } from 'next/server'
import { trustedOrigins } from '../../config/trustedOrigins'

const ALLOWED_ORIGIN_SET = new Set(trustedOrigins.map((o) => o.toLowerCase()))

export function isAllowedMobileOrWebOrigin(origin: string | null): origin is string {
  if (!origin) return false
  return ALLOWED_ORIGIN_SET.has(origin.toLowerCase())
}

export function getMobileCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin')
  if (!isAllowedMobileOrWebOrigin(origin)) {
    return {}
  }

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    'Access-Control-Expose-Headers': 'set-auth-token',
    'Access-Control-Allow-Credentials': 'true',
    Vary: 'Origin',
  }
}

export function handleCorsPreflight(req: Request): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: getMobileCorsHeaders(req),
  })
}

export function withMobileCors<T extends NextResponse>(req: Request, res: T): T {
  const headers = getMobileCorsHeaders(req)
  for (const [key, value] of Object.entries(headers)) {
    res.headers.set(key, value)
  }
  return res
}

export function isValidMobileRedirectUri(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false
  if (raw.startsWith('delowarsir://')) {
    return /^delowarsir:\/\/[a-zA-Z0-9_./-]+$/.test(raw)
  }
  if (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1):1420(\/[a-zA-Z0-9_./-]*)?$/.test(raw)) {
    return true
  }
  return false
}
