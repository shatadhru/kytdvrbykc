import { NextResponse } from 'next/server'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { withMobileCors } from '@/payload/lib/mobileCors'

export const MAX_ACTIVE_DEVICES = 3

export interface MobileOrWebUser {
  id: string
  email?: string
  name?: string
  role?: string
  isBanned?: boolean
  emailVerified?: boolean
  sscBatch?: string
  hscBatch?: string
  phone?: string
  image?: string
}

export interface MobileOrWebSessionResult {
  user: MobileOrWebUser | null
  session: any | null
  errorStatus?: 401 | 403
  errorMessage?: string
}

/**
 * Resolves the authenticated user from either Better Auth cookies OR
 * `Authorization: Bearer <token>` (via Better Auth's bearer() plugin),
 * checks `isBanned`, enforces the active device limit (max 3 devices),
 * and never trusts client-supplied userId or role.
 */
export async function getMobileOrWebSession(
  payload: any,
  req: Request,
): Promise<MobileOrWebSessionResult> {
  const session = await getServerSession(payload, req.headers)

  if (!session?.user?.id) {
    return {
      user: null,
      session: null,
      errorStatus: 401,
      errorMessage: 'Authentication required.',
    }
  }

  // Fetch authoritative user record from DB so role/isBanned cannot be stale or spoofed
  let dbUser: any = null
  try {
    dbUser = await payload.findByID({
      collection: 'users',
      id: session.user.id,
      depth: 0,
      overrideAccess: true,
    })
  } catch {
    dbUser = null
  }

  if (!dbUser || dbUser.isBanned || (session.user as { isBanned?: boolean }).isBanned) {
    return {
      user: null,
      session: null,
      errorStatus: 403,
      errorMessage: 'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে।',
    }
  }

  // Enforce active device limit (max 3 active sessions per user)
  const currentSessionId = String((session as any).session?.id || '')
  try {
    const activeSessions = await payload.find({
      collection: 'sessions' as any,
      where: {
        and: [
          { user: { equals: session.user.id } },
          { expiresAt: { greater_than: new Date().toISOString() } },
        ],
      },
      sort: 'createdAt',
      limit: 10,
      depth: 0,
      overrideAccess: true,
    })

    const docs = activeSessions.docs || []
    if (docs.length > MAX_ACTIVE_DEVICES) {
      const oldestCount = docs.length - MAX_ACTIVE_DEVICES
      const toRevoke = docs
        .filter((s: any) => String(s.id) !== currentSessionId)
        .slice(0, oldestCount)
      for (const old of toRevoke) {
        await payload.delete({
          collection: 'sessions' as any,
          id: old.id,
          overrideAccess: true,
        }).catch(() => {})
      }
    }
  } catch {
    // Non-fatal if sessions collection query fails
  }

  return {
    user: {
      id: String(dbUser.id),
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role || 'user',
      isBanned: Boolean(dbUser.isBanned),
      emailVerified: Boolean(dbUser.emailVerified),
      sscBatch: dbUser.sscBatch,
      hscBatch: dbUser.hscBatch,
      phone: dbUser.phone,
      image: dbUser.image,
    },
    session: (session as any).session || session,
  }
}

export async function requireMobileOrWebAuth(
  payload: any,
  req: Request,
): Promise<
  | { ok: true; user: MobileOrWebUser; session: any }
  | { ok: false; response: NextResponse }
> {
  const result = await getMobileOrWebSession(payload, req)
  if (!result.user) {
    return {
      ok: false,
      response: withMobileCors(
        req,
        NextResponse.json(
          { success: false, error: result.errorMessage || 'Unauthorized' },
          { status: result.errorStatus || 401 },
        ),
      ),
    }
  }
  return { ok: true, user: result.user, session: result.session }
}
