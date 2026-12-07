import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { hashPassword } from 'better-auth/crypto'
import cache from '@/payload/lib/cache'
import { sendEmail as sendSiteEmail } from '@/payload/utils/sendEmail'
import { verifyTurnstileToken } from '@/payload/lib/turnstile'

export const dynamic = 'force-dynamic'

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for')
  if (fwd) return fwd.split(',')[0].trim()
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1'
}

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex')
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req)
    const body = await req.json().catch(() => ({}))
    const action = String(body.action || '').trim()
    const email = String(body.email || '').trim().toLowerCase()

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ success: false, error: 'সঠিক ইমেইল ঠিকানা দিন।' }, { status: 400 })
    }

    const emailHash = sha256(email)
    const otpKey = `ai_reset:otp:${emailHash}`
    const tokenKey = `ai_reset:token:${emailHash}`
    const rlIpKey = `ai_reset:rl:ip:${ip}`

    const ipHits = ((await cache.get(rlIpKey).catch(() => 0)) as number) || 0
    if (ipHits >= 15) {
      return NextResponse.json(
        { success: false, error: 'অতিরিক্ত চেষ্টা করা হয়েছে। অনুগ্রহ করে ১৫ মিনিট পর আবার চেষ্টা করুন।' },
        { status: 429 },
      )
    }
    await cache.set(rlIpKey, ipHits + 1, 900).catch(() => {})

    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers).catch(() => null)
    if (session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'আপনি ইতোমধ্যেই লগইন অবস্থায় আছেন। প্রোফাইল সেটিংস থেকে পাসওয়ার্ড পরিবর্তন করুন।' },
        { status: 400 },
      )
    }

    if (action === 'send_otp') {
      const rlEmailKey = `ai_reset:rl:email:${emailHash}`
      const emailHits = ((await cache.get(rlEmailKey).catch(() => 0)) as number) || 0
      if (emailHits >= 3) {
        return NextResponse.json(
          { success: false, error: 'এই ইমেইলে বারবার কোড পাঠানো হয়েছে। ১৫ মিনিট পর চেষ্টা করুন।' },
          { status: 429 },
        )
      }
      await cache.set(rlEmailKey, emailHits + 1, 900).catch(() => {})

      const otp = String(crypto.randomInt(100000, 999999))
      await cache.set(otpKey, { hash: sha256(otp), attempts: 0 }, 600)

      const userRes = await payload
        .find({
          collection: 'users',
          where: { email: { equals: email } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] }))

      if (userRes.docs[0]) {
        const emailHtml = `<div style="font-family:sans-serif;padding:16px">
            <h2>পাসওয়ার্ড রিসেট কোড</h2>
            <p>আপনার ৬-সংখ্যার ভেরিফিকেশন কোডটি হলো:</p>
            <p style="font-size:26px;font-weight:bold;letter-spacing:4px;color:#059669">${otp}</p>
            <p>কোডটি ১০ মিনিটের জন্য কার্যকর থাকবে। আপনি অনুরোধ না করে থাকলে এটি এড়িয়ে যান।</p>
          </div>`
        const emailText = `আপনার পাসওয়ার্ড রিসেট কোড: ${otp} (১০ মিনিটের জন্য কার্যকর)`

        await sendSiteEmail({
          to: email,
          subject: 'Nexa AI পাসওয়ার্ড রিসেট কোড (OTP)',
          html: emailHtml,
          text: emailText,
        }).catch(() => {})
      }

      return NextResponse.json({
        success: true,
        message: 'যদি এই ইমেইল দিয়ে অ্যাকাউন্ট থাকে, তাহলে ৬-সংখ্যার কোড পাঠানো হয়েছে।',
      })
    }

    if (action === 'verify_otp') {
      const otp = String(body.otp || '').trim()
      if (!/^\d{6}$/.test(otp)) {
        return NextResponse.json({ success: false, error: '৬-সংখ্যার সঠিক কোড দিন।' }, { status: 400 })
      }

      const stored = (await cache.get(otpKey).catch(() => null)) as { hash?: string; attempts?: number } | null
      if (!stored?.hash) {
        return NextResponse.json({ success: false, error: 'কোডটির মেয়াদ শেষ বা পাওয়া যায়নি।' }, { status: 400 })
      }

      if ((stored.attempts || 0) >= 5) {
        await cache.del(otpKey).catch(() => {})
        return NextResponse.json(
          { success: false, error: 'ভুল কোড দেওয়ার কারণে কোডটি বাতিল করা হয়েছে। নতুন কোড নিন।' },
          { status: 429 },
        )
      }

      const a = Buffer.from(sha256(otp), 'utf8')
      const b = Buffer.from(stored.hash, 'utf8')
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        await cache.set(otpKey, { ...stored, attempts: (stored.attempts || 0) + 1 }, 600).catch(() => {})
        return NextResponse.json({ success: false, error: 'ভুল কোড। আবার চেষ্টা করুন।' }, { status: 400 })
      }

      const resetToken = crypto.randomBytes(24).toString('hex')
      await Promise.all([
        cache.del(otpKey).catch(() => {}),
        cache.set(tokenKey, sha256(resetToken), 600),
      ])

      return NextResponse.json({ success: true, resetToken })
    }

    if (action === 'reset_password') {
      const resetToken = String(body.resetToken || '').trim()
      const newPassword = String(body.newPassword || '')
      const confirmPassword = String(body.confirmPassword || '')
      const turnstileToken = String(body.turnstileToken || '')

      const cf = await verifyTurnstileToken(turnstileToken, ip)
      if (!cf.ok) {
        return NextResponse.json({ success: false, error: cf.error }, { status: 400 })
      }

      if (newPassword.length < 6) {
        return NextResponse.json({ success: false, error: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' }, { status: 400 })
      }
      if (newPassword !== confirmPassword) {
        return NextResponse.json({ success: false, error: 'দুটি পাসওয়ার্ড মেলেনি।' }, { status: 400 })
      }

      const storedTokenHash = (await cache.get(tokenKey).catch(() => null)) as string | null
      if (!storedTokenHash || !resetToken) {
        return NextResponse.json({ success: false, error: 'সেশনের মেয়াদ শেষ। আবার কোড নিন।' }, { status: 400 })
      }

      const a = Buffer.from(sha256(resetToken), 'utf8')
      const b = Buffer.from(storedTokenHash, 'utf8')
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return NextResponse.json({ success: false, error: 'অবৈধ রিসেট টোকেন।' }, { status: 403 })
      }

      const userRes = await payload.find({
        collection: 'users',
        where: { email: { equals: email } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })

      const user = userRes.docs[0]
      if (!user) {
        return NextResponse.json({ success: false, error: 'অ্যাকাউন্ট পাওয়া যায়নি।' }, { status: 404 })
      }

      const hashedPassword = await hashPassword(newPassword)
      const accRes = await payload
        .find({
          collection: 'accounts' as any,
          where: {
            and: [
              { user: { equals: user.id } },
              { providerId: { equals: 'credential' } },
            ],
          },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] }))

      if (accRes.docs[0]) {
        await payload.update({
          collection: 'accounts' as any,
          id: accRes.docs[0].id,
          data: { password: hashedPassword } as any,
          overrideAccess: true,
        })
      } else {
        await payload.create({
          collection: 'accounts' as any,
          data: {
            user: user.id,
            accountId: String(user.id),
            providerId: 'credential',
            password: hashedPassword,
          } as any,
          overrideAccess: true,
        })
      }

      await cache.del(tokenKey).catch(() => {})

      return NextResponse.json({
        success: true,
        message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
      })
    }

    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    console.error('POST /api/auth/ai-reset error:', err)
    return NextResponse.json({ success: false, error: 'পাসওয়ার্ড রিসেট করা যায়নি।' }, { status: 500 })
  }
}
