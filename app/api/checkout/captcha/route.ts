import { NextResponse } from 'next/server'
import { createCaptchaChallenge } from '@/lib/captcha'

export const dynamic = 'force-dynamic'

export async function GET() {
  const challenge = createCaptchaChallenge()
  return NextResponse.json({
    success: true,
    question: challenge.question,
    token: challenge.token,
  })
}
