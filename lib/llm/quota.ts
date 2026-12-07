import crypto from 'node:crypto'

export type QuotaType = 'text' | 'image' | 'pdf' | 'video'

export interface QuotaUsage {
  text: number
  image: number
  pdf: number
  video: number
}

export interface QuotaDelta {
  text?: number
  image?: number
  pdf?: number
  video?: number
}

export interface QuotaRemaining {
  text: number
  image: number
  pdf: number
  video: number
}

export interface QuotaStore {
  consume(userIdHash: string, delta: QuotaDelta): Promise<QuotaRemaining>
  refund(userIdHash: string, delta: QuotaDelta): Promise<void>
}

export const DAILY_QUOTA_LIMITS: Readonly<QuotaUsage> = {
  text: 25,
  image: 3,
  pdf: 3,
  video: 1,
}

export class DailyQuotaExceededError extends Error {
  readonly code = 'DAILY_QUOTA_EXCEEDED' as const
  readonly quotaType: QuotaType
  readonly remaining: number

  constructor(quotaType: QuotaType, remaining: number) {
    super(`Daily ${quotaType} quota exceeded. Remaining: ${remaining}. Resets at 00:00 UTC.`)
    this.name = 'DailyQuotaExceededError'
    this.quotaType = quotaType
    this.remaining = remaining
  }
}

export function hashUserId(userId: string): string {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new Error('A non-empty userId is required.')
  }
  return crypto.createHash('sha256').update(userId.trim()).digest('hex')
}

export function getUtcDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export class InMemoryQuotaStore implements QuotaStore {
  private readonly store = new Map<string, QuotaUsage>()
  private readonly nowFn: () => Date

  constructor(nowFn: () => Date = () => new Date()) {
    this.nowFn = nowFn
  }

  private getKey(userIdHash: string): string {
    return `${userIdHash}:${getUtcDayKey(this.nowFn())}`
  }

  private pruneOldDays(currentDayKey: string): void {
    if (this.store.size <= 5000) return
    for (const k of this.store.keys()) {
      if (!k.endsWith(`:${currentDayKey}`)) {
        this.store.delete(k)
      }
    }
  }

  async consume(userIdHash: string, delta: QuotaDelta): Promise<QuotaRemaining> {
    const dayKey = getUtcDayKey(this.nowFn())
    this.pruneOldDays(dayKey)

    const key = `${userIdHash}:${dayKey}`
    const current: QuotaUsage = this.store.get(key) ?? { text: 0, image: 0, pdf: 0, video: 0 }

    const reqText = Math.max(0, delta.text ?? 0)
    const reqImage = Math.max(0, delta.image ?? 0)
    const reqPdf = Math.max(0, delta.pdf ?? 0)
    const reqVideo = Math.max(0, delta.video ?? 0)

    // Atomic pre-check across all quota buckets before mutating any counter
    const checks: Array<[QuotaType, number, number]> = [
      ['text', current.text + reqText, DAILY_QUOTA_LIMITS.text],
      ['image', current.image + reqImage, DAILY_QUOTA_LIMITS.image],
      ['pdf', current.pdf + reqPdf, DAILY_QUOTA_LIMITS.pdf],
      ['video', current.video + reqVideo, DAILY_QUOTA_LIMITS.video],
    ]

    for (const [qType, nextVal, limit] of checks) {
      if (nextVal > limit) {
        const remaining = Math.max(0, limit - current[qType])
        throw new DailyQuotaExceededError(qType, remaining)
      }
    }

    const updated: QuotaUsage = {
      text: current.text + reqText,
      image: current.image + reqImage,
      pdf: current.pdf + reqPdf,
      video: current.video + reqVideo,
    }
    this.store.set(key, updated)

    return {
      text: DAILY_QUOTA_LIMITS.text - updated.text,
      image: DAILY_QUOTA_LIMITS.image - updated.image,
      pdf: DAILY_QUOTA_LIMITS.pdf - updated.pdf,
      video: DAILY_QUOTA_LIMITS.video - updated.video,
    }
  }

  async refund(userIdHash: string, delta: QuotaDelta): Promise<void> {
    const key = this.getKey(userIdHash)
    const current = this.store.get(key)
    if (!current) return

    this.store.set(key, {
      text: Math.max(0, current.text - Math.max(0, delta.text ?? 0)),
      image: Math.max(0, current.image - Math.max(0, delta.image ?? 0)),
      pdf: Math.max(0, current.pdf - Math.max(0, delta.pdf ?? 0)),
      video: Math.max(0, current.video - Math.max(0, delta.video ?? 0)),
    })
  }
}

export const defaultQuotaStore = new InMemoryQuotaStore()
