import crypto from 'crypto'

function getSecret(): string {
  return (
    process.env.BETTER_AUTH_SECRET ||
    process.env.PAYLOAD_SECRET ||
    'utm-local-captcha-fallback-secret'
  )
}

export interface CaptchaChallenge {
  question: string
  token: string
}

export function createCaptchaChallenge(): CaptchaChallenge {
  const a = Math.floor(Math.random() * 18) + 3
  const b = Math.floor(Math.random() * 15) + 2
  const isSub = a > b && Math.random() > 0.5
  const answer = isSub ? a - b : a + b
  const op = isSub ? '-' : '+'
  const exp = Date.now() + 10 * 60 * 1000 // 10 minutes
  const nonce = crypto.randomBytes(6).toString('hex')

  const payload = Buffer.from(JSON.stringify({ answer, exp, nonce })).toString('base64url')
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url')

  return {
    question: `${a} ${op} ${b} = ?`,
    token: `${payload}.${sig}`,
  }
}

export function verifyCaptchaToken(token: unknown, userAnswer: unknown): boolean {
  if (typeof token !== 'string' || !token.includes('.')) return false
  const parsedAnswer = Number(String(userAnswer ?? '').trim())
  if (!Number.isFinite(parsedAnswer)) return false

  const [payload, sig] = token.split('.')
  if (!payload || !sig) return false

  const expectedSig = crypto
    .createHmac('sha256', getSecret())
    .update(payload)
    .digest('base64url')

  const sigBuf = Buffer.from(sig)
  const expBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!decoded || typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
      return false
    }
    return Number(decoded.answer) === parsedAnswer
  } catch {
    return false
  }
}
