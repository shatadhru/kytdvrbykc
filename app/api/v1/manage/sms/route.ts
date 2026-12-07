import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'
import { sendSms } from '../../../../../lib/sms'
import { normalizeBdPhoneNumber } from '@/payload/lib/sms/portaSms'

export const OPTIONS = handleManageOptions

export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON body.' }, { status: 400 })
    }

    const { recipients, courseId, message, dryRun = false, confirmSend = false } = parsed.data

    let rawList: string[] = Array.isArray(recipients)
      ? recipients.map((r: unknown) => String(r ?? '').trim()).filter(Boolean)
      : typeof recipients === 'string'
        ? recipients
            .split(/[\s,;]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : []

    if (courseId && typeof courseId === 'string' && courseId.trim()) {
      const payload = await getPayload({ config })
      const enrollments = await payload.find({
        collection: 'enrollments' as any,
        where: {
          and: [
            { course: { equals: courseId.trim() } },
            { status: { equals: 'active' } },
          ],
        },
        depth: 1,
        limit: 5000,
        overrideAccess: true,
      })
      for (const enr of enrollments.docs as any[]) {
        const phone = typeof enr.student === 'object' && enr.student ? enr.student.phone : ''
        if (phone && typeof phone === 'string') {
          rawList.push(phone.trim())
        }
      }
    }

    if (rawList.length === 0) {
      return NextResponse.json(
        { success: false, error: 'কমপক্ষে ১টি সঠিক মোবাইল নম্বর দিন অথবা মোবাইল নম্বরযুক্ত কোর্স নির্বাচন করুন।' },
        { status: 400 },
      )
    }

    const validNumbers: string[] = []
    const invalidNumbers: string[] = []
    for (const num of rawList) {
      const normalized = normalizeBdPhoneNumber(num)
      if (normalized) {
        if (!validNumbers.includes(normalized)) validNumbers.push(normalized)
      } else {
        invalidNumbers.push(num)
      }
    }

    if (invalidNumbers.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `ভুল মোবাইল নম্বর পাওয়া গেছে: ${invalidNumbers.join(', ')} (সঠিক ফরম্যাট: 017XXXXXXXX)`,
        },
        { status: 400 },
      )
    }

    const cleanMessage = typeof message === 'string' ? message.trim() : ''
    if (!cleanMessage || cleanMessage.length > 320) {
      return NextResponse.json(
        { success: false, error: 'SMS বার্তা ১ থেকে ৩২০ অক্ষরের মধ্যে হতে হবে।' },
        { status: 400 },
      )
    }

    // Dry-run / Preview mode (0 cost)
    if (dryRun || !confirmSend) {
      return NextResponse.json({
        success: true,
        dryRun: true,
        recipientCount: validNumbers.length,
        recipients: validNumbers,
        messageLength: cleanMessage.length,
      })
    }

    const results: Array<{ to: string; ok: boolean; error?: string }> = []
    for (const to of validNumbers) {
      try {
        await sendSms({ to, msg: cleanMessage })
        results.push({ to, ok: true })
      } catch (err: any) {
        results.push({ to, ok: false, error: err?.message || 'Send failed' })
      }
    }

    const sentCount = results.filter((r) => r.ok).length
    return NextResponse.json({
      success: sentCount > 0,
      dryRun: false,
      sentCount,
      total: validNumbers.length,
      results,
    })
  } catch (error: any) {
    console.error('API Error [POST /api/v1/manage/sms]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'SMS পাঠাতে সমস্যা হয়েছে।' },
      { status: 500 },
    )
  }
})
