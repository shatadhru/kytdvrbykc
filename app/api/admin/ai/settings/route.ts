import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'

export const dynamic = 'force-dynamic'

function maskSecret(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : ''
  if (!s) return ''
  if (s.length <= 8) return '••••••••'
  return `${s.slice(0, 4)}••••${s.slice(-4)}`
}

function isSafeHttpsApiUrl(raw: string): boolean {
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:') return false
    const h = u.hostname.toLowerCase()
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false
    }
    return true
  } catch {
    return false
  }
}

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const s: any = await payload.findGlobal({ slug: 'ai-settings', depth: 0 })

    const customProviders = Array.isArray(s?.customProviders)
      ? s.customProviders.map((p: any) => ({
          providerId: String(p?.providerId || p?.id || ''),
          label: String(p?.label || ''),
          baseUrl: String(p?.baseUrl || ''),
          model: String(p?.model || ''),
          enabled: p?.enabled !== false,
          hasKey: Boolean(typeof p?.apiKey === 'string' && p.apiKey.trim().length > 0),
          maskedKey: maskSecret(p?.apiKey),
        }))
      : []

    const geminiKeys = Array.isArray(s?.geminiKeys)
      ? s.geminiKeys.map((k: any, idx: number) => ({
          id: String(k?.id || `gk-${idx}`),
          label: String(k?.label || `Key #${idx + 1}`),
          hasKey: Boolean(typeof k?.key === 'string' && k.key.trim().length > 0),
          maskedKey: maskSecret(k?.key),
        }))
      : []

    return NextResponse.json({
      success: true,
      settings: {
        enabled: s?.enabled !== false,
        botName: s?.botName || 'Nexa AI',
        customInstruction: s?.customInstruction || '',
        providerMode: s?.providerMode === 'fixed' ? 'fixed' : 'auto-failover',
        fixedProvider:
          s?.fixedProvider === 'gemini' || s?.fixedProvider === 'custom'
            ? s.fixedProvider
            : 'freellm',
        fixedModel: s?.fixedModel || 'auto',
        geminiModel: s?.model || 'gemini-2.5-flash',
        activeCustomProviderId: s?.activeCustomProviderId || '',
        customProviders,
        geminiKeys,
        hasBuiltInFreeLlm: Boolean(process.env.LLM_API_KEY),
        hasEnvGeminiKeys: Boolean(process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEYS),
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

    const existing: any = await payload.findGlobal({ slug: 'ai-settings', depth: 0 }).catch(() => ({}))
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

    if (body.providerMode === 'fixed' || body.providerMode === 'auto-failover') {
      data.providerMode = body.providerMode
    }
    if (body.fixedProvider === 'freellm' || body.fixedProvider === 'gemini' || body.fixedProvider === 'custom') {
      data.fixedProvider = body.fixedProvider
    }
    if (typeof body.fixedModel === 'string' && body.fixedModel.trim()) {
      data.fixedModel = body.fixedModel.trim().slice(0, 100)
    }
    if (typeof body.geminiModel === 'string' && body.geminiModel.trim()) {
      data.model = body.geminiModel.trim().slice(0, 100)
    }
    if (typeof body.activeCustomProviderId === 'string') {
      data.activeCustomProviderId = body.activeCustomProviderId.trim().slice(0, 80)
    }

    // Safely merge customProviders (preserve existing apiKey if omitted or masked)
    if (Array.isArray(body.customProviders)) {
      const existingMap = new Map<string, any>()
      if (Array.isArray(existing?.customProviders)) {
        for (const p of existing.customProviders) {
          if (p?.providerId) existingMap.set(String(p.providerId), p)
        }
      }

      const cleanedProviders: any[] = []
      for (const raw of body.customProviders.slice(0, 10)) {
        const providerId = String(raw?.providerId || '').trim().slice(0, 60)
        const label = String(raw?.label || '').trim().slice(0, 80)
        const baseUrl = String(raw?.baseUrl || '').trim().slice(0, 300)
        const model = String(raw?.model || '').trim().slice(0, 100)
        if (!providerId || !label || !baseUrl || !model) continue
        if (!isSafeHttpsApiUrl(baseUrl)) {
          return NextResponse.json(
            { success: false, error: `অনিরাপদ বা অবৈধ HTTPS API URL: ${baseUrl}` },
            { status: 400 },
          )
        }
        const incomingKey = typeof raw?.apiKey === 'string' ? raw.apiKey.trim() : ''
        const prevKey = String(existingMap.get(providerId)?.apiKey || '')
        const resolvedKey = incomingKey && !incomingKey.includes('••••') ? incomingKey : prevKey
        if (!resolvedKey) {
          return NextResponse.json(
            { success: false, error: `${label}-এর জন্য API Key প্রদান করুন।` },
            { status: 400 },
          )
        }
        cleanedProviders.push({
          providerId,
          label,
          baseUrl,
          apiKey: resolvedKey,
          model,
          enabled: raw?.enabled !== false,
        })
      }
      data.customProviders = cleanedProviders
    }

    // Optional: add a new Gemini key safely without exposing existing ones
    if (typeof body.newGeminiKey === 'string' && body.newGeminiKey.trim().length > 10) {
      const prevKeys = Array.isArray(existing?.geminiKeys) ? existing.geminiKeys : []
      data.geminiKeys = [
        ...prevKeys.map((k: any) => ({ key: k.key, label: k.label || '' })),
        {
          key: body.newGeminiKey.trim(),
          label: String(body.newGeminiKeyLabel || `Key #${prevKeys.length + 1}`).trim().slice(0, 60),
        },
      ]
    }
    if (typeof body.removeGeminiKeyId === 'string' && body.removeGeminiKeyId.trim()) {
      const prevKeys = Array.isArray(existing?.geminiKeys) ? existing.geminiKeys : []
      data.geminiKeys = prevKeys
        .filter((k: any, idx: number) => String(k?.id || `gk-${idx}`) !== body.removeGeminiKeyId)
        .map((k: any) => ({ key: k.key, label: k.label || '' }))
    }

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
