import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest()
}

function getAllowedCorsOrigins(): Set<string> {
  const raw = process.env.ALLOWED_MANAGE_ORIGINS || ''
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
}

export function withManageHeaders(req: NextRequest, res: NextResponse): NextResponse {
  res.headers.set('Cache-Control', 'no-store')
  res.headers.set('X-Content-Type-Options', 'nosniff')

  const origin = req.headers.get('origin')
  if (origin) {
    const allowed = getAllowedCorsOrigins()
    if (allowed.has(origin)) {
      res.headers.set('Access-Control-Allow-Origin', origin)
      res.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
      res.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-api-key')
      res.headers.set('Vary', 'Origin')
    }
  }

  return res
}

export function handleManageOptions(req: NextRequest): NextResponse {
  const res = new NextResponse(null, { status: 204 })
  return withManageHeaders(req, res)
}

function extractProvidedApiKey(req: NextRequest): string | undefined {
  const headerKey = req.headers.get('x-api-key')?.trim()
  if (headerKey) return headerKey

  const authHeader = req.headers.get('authorization')?.trim()
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim()
    if (token) return token
  }

  return undefined
}

function isSameOriginRequest(req: NextRequest): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return true // Same-origin or non-browser client

  try {
    const originHost = new URL(origin).host
    const requestHost = req.headers.get('x-forwarded-host') || req.headers.get('host')
    if (requestHost && originHost === requestHost) {
      return true
    }

    const configuredUrls = [
      process.env.NEXT_PUBLIC_SERVER_URL,
      process.env.BETTER_AUTH_URL,
    ].filter(Boolean) as string[]

    for (const url of configuredUrls) {
      try {
        if (new URL(url).host === originHost) return true
      } catch {
        // ignore invalid env URL
      }
    }

    return false
  } catch {
    return false
  }
}

/**
 * Validates the API key from request headers:
 * - `x-api-key: <key>`
 * - `Authorization: Bearer <key>`
 *
 * Uses SHA-256 + constant-time comparison to prevent timing/side-channel attacks
 * (including length leaks).
 */
export function validateApiKey(req: NextRequest): { authorized: boolean; error?: string } {
  const configuredKey = process.env.LMS_API_KEY || process.env.ADMIN_API_KEY

  if (!configuredKey) {
    return {
      authorized: false,
      error: 'Server misconfiguration: LMS_API_KEY or ADMIN_API_KEY is not defined in environment variables.',
    }
  }

  const providedKey = extractProvidedApiKey(req)

  if (!providedKey) {
    return {
      authorized: false,
      error: 'Missing API Key. Provide it via "x-api-key" header or "Authorization: Bearer <token>".',
    }
  }

  const targetDigest = sha256(configuredKey)
  const providedDigest = sha256(providedKey)

  if (!crypto.timingSafeEqual(targetDigest, providedDigest)) {
    return { authorized: false, error: 'Invalid API Key.' }
  }

  return { authorized: true }
}

/**
 * Higher-order guard for Next.js Route Handlers requiring an API key.
 */
export function requireApiKey(
  handler: (req: NextRequest, context: any) => Promise<NextResponse>,
) {
  return async (req: NextRequest, context: any) => {
    const auth = validateApiKey(req)
    if (!auth.authorized) {
      return withManageHeaders(
        req,
        NextResponse.json(
          {
            success: false,
            error: auth.error,
          },
          { status: 401 },
        ),
      )
    }
    const res = await handler(req, context)
    return withManageHeaders(req, res)
  }
}

/**
 * Dual-auth guard for `/api/v1/manage/*` routes:
 * 1. External remote control via `LMS_API_KEY` (`x-api-key` or `Authorization: Bearer <token>`)
 * 2. Logged-in Admin session (`session.user.role === 'admin'`) with same-origin CSRF protection
 */
export function requireAdminOrApiKey(
  handler: (req: NextRequest, context: any) => Promise<NextResponse>,
) {
  return async (req: NextRequest, context: any) => {
    const providedKey = extractProvidedApiKey(req)

    if (providedKey) {
      const auth = validateApiKey(req)
      if (!auth.authorized) {
        return withManageHeaders(
          req,
          NextResponse.json({ success: false, error: auth.error }, { status: 401 }),
        )
      }
      const res = await handler(req, context)
      return withManageHeaders(req, res)
    }

    // Cookie-authenticated session path: enforce same-origin on state-changing requests
    if (MUTATING_METHODS.has(req.method.toUpperCase()) && !isSameOriginRequest(req)) {
      return withManageHeaders(
        req,
        NextResponse.json(
          { success: false, error: 'Forbidden: cross-origin state-changing request rejected.' },
          { status: 403 },
        ),
      )
    }

    try {
      const payload = await getPayload({ config })
      const session = await getServerSession(payload, req.headers)

      if (!session?.user) {
        return withManageHeaders(
          req,
          NextResponse.json(
            {
              success: false,
              error: 'Unauthorized. Sign in as an admin or provide a valid API key.',
            },
            { status: 401 },
          ),
        )
      }

      const role = (session.user as { role?: string }).role
      if (role !== 'admin') {
        return withManageHeaders(
          req,
          NextResponse.json(
            { success: false, error: 'Forbidden. Admin role required.' },
            { status: 403 },
          ),
        )
      }

      const res = await handler(req, context)
      return withManageHeaders(req, res)
    } catch (error) {
      console.error('Auth verification error:', error)
      return withManageHeaders(
        req,
        NextResponse.json(
          { success: false, error: 'Authentication verification failed.' },
          { status: 500 },
        ),
      )
    }
  }
}

