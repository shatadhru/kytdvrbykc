import { NextRequest, NextResponse } from 'next/server'
import { getMobileCorsHeaders } from '@/payload/lib/mobileCors'

export function middleware(req: NextRequest) {
  if (req.method === 'OPTIONS') {
    return new NextResponse(null, {
      status: 204,
      headers: getMobileCorsHeaders(req),
    })
  }

  const res = NextResponse.next()
  const corsHeaders = getMobileCorsHeaders(req)
  for (const [key, value] of Object.entries(corsHeaders)) {
    res.headers.set(key, value)
  }
  return res
}

export const config = {
  matcher: '/api/:path*',
}
