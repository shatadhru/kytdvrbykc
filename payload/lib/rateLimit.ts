import cache from '@/payload/lib/cache'

export function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1'
}

export async function checkRateLimit(
  key: string,
  maxHits: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number }> {
  try {
    const current = Number((await cache.get(key)) || 0)
    if (current >= maxHits) {
      return { allowed: false, remaining: 0 }
    }
    await cache.set(key, current + 1, windowSeconds)
    return { allowed: true, remaining: Math.max(0, maxHits - (current + 1)) }
  } catch {
    return { allowed: true, remaining: maxHits }
  }
}
