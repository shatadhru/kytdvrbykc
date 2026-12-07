export async function verifyTurnstileToken(
  token?: string | null,
  ip?: string,
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim()
  if (!secret) {
    return { ok: true, skipped: true }
  }

  const cleanToken = typeof token === 'string' ? token.trim() : ''
  if (!cleanToken) {
    return { ok: false, error: 'অনুগ্রহ করে Cloudflare নিরাপত্তা যাচাই (CAPTCHA) সম্পন্ন করুন।' }
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: cleanToken,
      ...(ip ? { remoteip: ip } : {}),
    })

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(8000),
    })

    const data = (await res.json().catch(() => ({}))) as { success?: boolean }
    if (!res.ok || !data?.success) {
      return { ok: false, error: 'Cloudflare CAPTCHA যাচাই ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' }
    }

    return { ok: true }
  } catch {
    return { ok: false, error: 'CAPTCHA সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' }
  }
}
