import crypto from 'crypto'

function getReceiptSecret(): string {
  const secret = process.env.PAYLOAD_SECRET || process.env.BETTER_AUTH_SECRET || ''
  if (!secret || secret.length < 16) {
    throw new Error('Receipt signing secret is not configured.')
  }
  return secret
}

export function signReceiptToken(orderId: string): string {
  const cleanId = String(orderId || '').trim()
  if (!cleanId) throw new Error('orderId is required')
  const payloadB64 = Buffer.from(cleanId, 'utf8').toString('base64url')
  const sig = crypto
    .createHmac('sha256', getReceiptSecret())
    .update(`receipt:${cleanId}`)
    .digest('base64url')
    .slice(0, 24)
  return `${payloadB64}.${sig}`
}

export function verifyReceiptToken(token: string): string | null {
  if (!token || typeof token !== 'string') return null
  const parts = token.trim().split('.')
  if (parts.length !== 2) return null
  const [payloadB64, providedSig] = parts
  if (!payloadB64 || !providedSig || providedSig.length !== 24) return null

  let orderId = ''
  try {
    orderId = Buffer.from(payloadB64, 'base64url').toString('utf8')
  } catch {
    return null
  }
  if (!orderId || orderId.length > 64) return null

  const expectedSig = crypto
    .createHmac('sha256', getReceiptSecret())
    .update(`receipt:${orderId}`)
    .digest('base64url')
    .slice(0, 24)

  const a = Buffer.from(providedSig, 'utf8')
  const b = Buffer.from(expectedSig, 'utf8')
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null
  }
  return orderId
}

export function maskPersonName(name?: string | null): string {
  const clean = String(name || '').trim()
  if (!clean) return 'শিক্ষার্থী'
  return clean
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 2) return `${word[0] || ''}*`
      return `${word.slice(0, 2)}${'*'.repeat(Math.min(4, word.length - 2))}`
    })
    .join(' ')
}
