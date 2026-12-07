import cache from '@/payload/lib/cache'
import { sendSms } from '../../lib/sms'
import { normalizeBdPhoneNumber } from '@/payload/lib/sms/portaSms'

/**
 * Non-blocking periodic SMS digest to the LMS author.
 * Guarded by a 1-hour Redis gate (`sms:digest:checked`) so normal traffic does zero DB/SMS work.
 */
export async function sendAuthorSmsDigest(payload: any, { force = false }: { force?: boolean } = {}) {
  try {
    if (!force) {
      const recentlyChecked = await cache.get('sms:digest:checked').catch(() => null)
      if (recentlyChecked) return { skipped: true, reason: 'checked_recently' }
      await cache.set('sms:digest:checked', '1', 3600).catch(() => {})
    }

    const s: any = await payload.findGlobal({ slug: 'ai-settings', depth: 0, overrideAccess: true }).catch(() => null)
    if (!s) return { skipped: true, reason: 'no_settings' }
    if (!force && !s.smsDigestEnabled) return { skipped: true, reason: 'disabled' }

    const phone = normalizeBdPhoneNumber(String(s.smsDigestPhone || '').trim())
    if (!phone) return { skipped: true, reason: 'invalid_phone' }

    const intervalDays = Math.min(30, Math.max(1, Number(s.smsDigestIntervalDays ?? 3)))
    const lastSentMs = s.smsDigestLastSentAt ? new Date(s.smsDigestLastSentAt).getTime() : 0
    if (!force && lastSentMs > 0 && Date.now() - lastSentMs < intervalDays * 86400 * 1000) {
      return { skipped: true, reason: 'not_due_yet' }
    }

    const sinceIso = new Date(Date.now() - intervalDays * 86400 * 1000).toISOString()
    const parts: string[] = []
    if (s.smsDigestCustomNote && String(s.smsDigestCustomNote).trim()) {
      parts.push(String(s.smsDigestCustomNote).trim())
    } else {
      parts.push(`DelowarSir LMS (${intervalDays}d Report):`)
    }

    const needSales = s.smsDigestIncludeSales !== false
    const needOrders = s.smsDigestIncludeOrders !== false
    const needUsers = s.smsDigestIncludeUsers !== false
    const needCourses = s.smsDigestIncludeCourses !== false

    const [ordersRes, usersRes, coursesRes] = await Promise.all([
      needSales || needOrders
        ? payload.find({
            collection: 'orders',
            where: {
              and: [
                { paymentStatus: { equals: 'paid' } },
                { createdAt: { greater_than_equal: sinceIso } },
              ],
            },
            limit: 500,
            depth: 0,
            overrideAccess: true,
          }).catch(() => ({ docs: [], totalDocs: 0 }))
        : Promise.resolve({ docs: [], totalDocs: 0 }),
      needUsers
        ? payload.count({
            collection: 'users',
            where: { createdAt: { greater_than_equal: sinceIso } },
            overrideAccess: true,
          }).catch(() => ({ totalDocs: 0 }))
        : Promise.resolve({ totalDocs: 0 }),
      needCourses
        ? payload.count({
            collection: 'products',
            where: { _status: { equals: 'published' } },
            overrideAccess: true,
          }).catch(() => ({ totalDocs: 0 }))
        : Promise.resolve({ totalDocs: 0 }),
    ])

    if (needOrders) {
      parts.push(`Orders: ${ordersRes.totalDocs ?? ordersRes.docs.length}`)
    }
    if (needSales) {
      const revenue = (ordersRes.docs as any[]).reduce((sum, o) => sum + Number(o.amount || 0), 0)
      parts.push(`Sales: ${revenue} BDT`)
    }
    if (needUsers) {
      parts.push(`New Students: ${usersRes.totalDocs || 0}`)
    }
    if (needCourses) {
      parts.push(`Courses: ${coursesRes.totalDocs || 0}`)
    }

    const smsBody = parts.join(' | ').slice(0, 300)
    await sendSms({ to: phone, msg: smsBody })

    await payload
      .updateGlobal({
        slug: 'ai-settings',
        data: { smsDigestLastSentAt: new Date().toISOString() },
        overrideAccess: true,
      })
      .catch(() => {})

    return { sent: true, to: phone, message: smsBody }
  } catch (err: any) {
    console.warn('[SMS Digest] Error:', err?.message)
    return { skipped: true, error: err?.message }
  }
}
