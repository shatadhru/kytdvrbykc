import { NextRequest, NextResponse } from 'next/server'
import { getPayload, type Payload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'

export interface AdminAuthResult {
  ok: true
  payload: Payload
  user: { id: string; email?: string; name?: string; role: string }
}

export interface AdminAuthError {
  ok: false
  response: NextResponse
}

export async function requireAdminAnalyticsSession(
  req: NextRequest,
): Promise<AdminAuthResult | AdminAuthError> {
  const payload = await getPayload({ config })
  const session = await getServerSession(payload, req.headers)

  if (!session?.user?.id) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unauthorized: Authentication required.' },
        { status: 401 },
      ),
    }
  }

  const role = (session.user as { role?: string }).role
  if (role !== 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Forbidden: Admin access required.' },
        { status: 403 },
      ),
    }
  }

  return {
    ok: true,
    payload,
    user: {
      id: String(session.user.id),
      email: session.user.email || undefined,
      name: session.user.name || undefined,
      role,
    },
  }
}
