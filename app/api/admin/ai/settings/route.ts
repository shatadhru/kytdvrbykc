import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const s: any = await payload.findGlobal({ slug: 'ai-settings', depth: 0 })

    return NextResponse.json({
      success: true,
      settings: {
        enabled: s?.enabled !== false,
        botName: s?.botName || 'Nexa AI',
        customInstruction: s?.customInstruction || '',
        dailyChatPagesLimit: Number(s?.dailyChatPagesLimit ?? 4),
        maxMessagesPerChat: Number(s?.maxMessagesPerChat ?? 5),
        dailyImageUploadLimit: Number(s?.dailyImageUploadLimit ?? 3),
        nudityBlockHours: Number(s?.nudityBlockHours ?? 5),
        limitReachedMessage: s?.limitReachedMessage || '',
        whatsappNumber: s?.whatsappNumber || '',
        technicalWhatsapp: s?.technicalWhatsapp || s?.whatsappNumber || '8801883961956',
        nonTechnicalWhatsapp: s?.nonTechnicalWhatsapp || s?.whatsappNumber || '8801700000000',
        missingMaterialWhatsapp: s?.missingMaterialWhatsapp || '01892935949',
        messengerLink: s?.messengerLink || '',
        smsDigestEnabled: Boolean(s?.smsDigestEnabled),
        smsDigestPhone: s?.smsDigestPhone || '',
        smsDigestIntervalDays: Number(s?.smsDigestIntervalDays ?? 3),
        smsDigestIncludeSales: s?.smsDigestIncludeSales !== false,
        smsDigestIncludeOrders: s?.smsDigestIncludeOrders !== false,
        smsDigestIncludeUsers: s?.smsDigestIncludeUsers !== false,
        smsDigestIncludeCourses: s?.smsDigestIncludeCourses !== false,
        smsDigestCustomNote: s?.smsDigestCustomNote || '',
        smsDigestLastSentAt: s?.smsDigestLastSentAt || null,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load AI settings' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const data: Record<string, any> = {}

    if (typeof body.enabled === 'boolean') data.enabled = body.enabled
    if (typeof body.botName === 'string' && body.botName.trim()) data.botName = body.botName.trim().slice(0, 60)
    if (typeof body.customInstruction === 'string') data.customInstruction = body.customInstruction.slice(0, 4000)
    if (typeof body.limitReachedMessage === 'string') data.limitReachedMessage = body.limitReachedMessage.slice(0, 1000)
    if (typeof body.whatsappNumber === 'string') data.whatsappNumber = body.whatsappNumber.trim().slice(0, 120)
    if (typeof body.technicalWhatsapp === 'string') data.technicalWhatsapp = body.technicalWhatsapp.trim().slice(0, 120)
    if (typeof body.nonTechnicalWhatsapp === 'string') data.nonTechnicalWhatsapp = body.nonTechnicalWhatsapp.trim().slice(0, 120)
    if (typeof body.missingMaterialWhatsapp === 'string') data.missingMaterialWhatsapp = body.missingMaterialWhatsapp.trim().slice(0, 120)
    if (typeof body.messengerLink === 'string') data.messengerLink = body.messengerLink.trim().slice(0, 200)

    const clampInt = (v: unknown, min: number, max: number) => {
      const n = Number(v)
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : undefined
    }

    const pages = clampInt(body.dailyChatPagesLimit, 1, 50)
    if (pages !== undefined) data.dailyChatPagesLimit = pages
    const msgs = clampInt(body.maxMessagesPerChat, 1, 50)
    if (msgs !== undefined) data.maxMessagesPerChat = msgs
    const imgUpload = clampInt(body.dailyImageUploadLimit, 0, 20)
    if (imgUpload !== undefined) data.dailyImageUploadLimit = imgUpload
    const blockHrs = clampInt(body.nudityBlockHours, 1, 168)
    if (blockHrs !== undefined) data.nudityBlockHours = blockHrs

    if (typeof body.smsDigestEnabled === 'boolean') data.smsDigestEnabled = body.smsDigestEnabled
    if (typeof body.smsDigestPhone === 'string') data.smsDigestPhone = body.smsDigestPhone.trim().slice(0, 30)
    const digestDays = clampInt(body.smsDigestIntervalDays, 1, 30)
    if (digestDays !== undefined) data.smsDigestIntervalDays = digestDays
    if (typeof body.smsDigestIncludeSales === 'boolean') data.smsDigestIncludeSales = body.smsDigestIncludeSales
    if (typeof body.smsDigestIncludeOrders === 'boolean') data.smsDigestIncludeOrders = body.smsDigestIncludeOrders
    if (typeof body.smsDigestIncludeUsers === 'boolean') data.smsDigestIncludeUsers = body.smsDigestIncludeUsers
    if (typeof body.smsDigestIncludeCourses === 'boolean') data.smsDigestIncludeCourses = body.smsDigestIncludeCourses
    if (typeof body.smsDigestCustomNote === 'string') data.smsDigestCustomNote = body.smsDigestCustomNote.trim().slice(0, 120)

    await payload.updateGlobal({
      slug: 'ai-settings',
      data,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to update AI settings' }, { status: 500 })
  }
}
