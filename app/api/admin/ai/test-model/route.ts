import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'

export const dynamic = 'force-dynamic'

function isSafeHttpsUrl(raw: string): boolean {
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

export async function POST(req: NextRequest) {
  const startedAt = Date.now()
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user || (session.user as { role?: string }).role !== 'admin') {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const provider: 'freellm' | 'gemini' | 'custom' =
      body.provider === 'gemini' || body.provider === 'custom' ? body.provider : 'freellm'
    const requestedModel = typeof body.model === 'string' && body.model.trim() ? body.model.trim() : ''

    const aiSettings: any = await payload.findGlobal({ slug: 'ai-settings', depth: 0 }).catch(() => ({}))

    if (provider === 'freellm') {
      const apiKey = process.env.LLM_API_KEY?.trim() || ''
      const apiUrl = process.env.LLM_API_URL?.trim() || 'https://llm.delowarsir.io/v1/chat/completions'
      const model = requestedModel || process.env.LLM_MODEL || 'auto'
      if (!apiKey) {
        return NextResponse.json({
          success: true,
          ok: false,
          latencyMs: Date.now() - startedAt,
          model,
          error: 'সার্ভারে LLM_API_KEY সেট করা নেই।',
        })
      }
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: 'Reply with: OK' }],
        }),
        signal: AbortSignal.timeout(15000),
      })
      const raw = await res.text()
      let data: any = null
      try {
        data = raw ? JSON.parse(raw) : null
      } catch {
        // ignore
      }
      const reply = data?.choices?.[0]?.message?.content
      if (!res.ok || !reply) {
        return NextResponse.json({
          success: true,
          ok: false,
          latencyMs: Date.now() - startedAt,
          model,
          error: data?.error?.message || `HTTP ${res.status}`,
        })
      }
      return NextResponse.json({
        success: true,
        ok: true,
        latencyMs: Date.now() - startedAt,
        model: data?.model || model,
        sampleReply: String(reply).trim().slice(0, 120),
      })
    }

    if (provider === 'gemini') {
      const model = requestedModel || aiSettings?.model || 'gemini-2.5-flash'
      let apiKey = typeof body.apiKey === 'string' && !body.apiKey.includes('••••') ? body.apiKey.trim() : ''
      if (!apiKey && Array.isArray(aiSettings?.geminiKeys)) {
        const first = aiSettings.geminiKeys.find((k: any) => typeof k?.key === 'string' && k.key.trim().length > 10)
        if (first) apiKey = first.key.trim()
      }
      if (!apiKey) {
        apiKey =
          process.env.GEMINI_API_KEY?.trim() ||
          (process.env.GEMINI_API_KEYS || '').split(',').map((s) => s.trim()).find(Boolean) ||
          ''
      }
      if (!apiKey) {
        return NextResponse.json({
          success: true,
          ok: false,
          latencyMs: Date.now() - startedAt,
          model,
          error: 'কোনো Gemini API Key পাওয়া যায়নি।',
        })
      }
      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Reply with: OK' }] }],
        }),
        signal: AbortSignal.timeout(15000),
      })
      const data = await res.json().catch(() => null)
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text
      if (!res.ok || !reply) {
        return NextResponse.json({
          success: true,
          ok: false,
          latencyMs: Date.now() - startedAt,
          model,
          error: data?.error?.message || `HTTP ${res.status}`,
        })
      }
      return NextResponse.json({
        success: true,
        ok: true,
        latencyMs: Date.now() - startedAt,
        model,
        sampleReply: String(reply).trim().slice(0, 120),
      })
    }

    // Custom OpenAI-compatible provider
    const saved = Array.isArray(aiSettings?.customProviders)
      ? aiSettings.customProviders.find((p: any) => p?.providerId === body.customProviderId)
      : null
    const baseUrl = String(body.baseUrl || saved?.baseUrl || '').trim()
    const model = String(requestedModel || saved?.model || '').trim()
    const incomingKey = typeof body.apiKey === 'string' && !body.apiKey.includes('••••') ? body.apiKey.trim() : ''
    const apiKey = incomingKey || String(saved?.apiKey || '').trim()

    if (!baseUrl || !isSafeHttpsUrl(baseUrl)) {
      return NextResponse.json({
        success: true,
        ok: false,
        latencyMs: Date.now() - startedAt,
        model,
        error: 'বৈধ HTTPS Chat Completions URL দিন।',
      })
    }
    if (!apiKey || !model) {
      return NextResponse.json({
        success: true,
        ok: false,
        latencyMs: Date.now() - startedAt,
        model,
        error: 'API Key এবং Model ID উভয়ই আবশ্যক।',
      })
    }

    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Reply with: OK' }],
        max_tokens: 16,
      }),
      signal: AbortSignal.timeout(15000),
    })
    const raw = await res.text()
    let data: any = null
    try {
      data = raw ? JSON.parse(raw) : null
    } catch {
      // ignore
    }
    const reply = data?.choices?.[0]?.message?.content
    if (!res.ok || !reply) {
      return NextResponse.json({
        success: true,
        ok: false,
        latencyMs: Date.now() - startedAt,
        model,
        error: data?.error?.message || `HTTP ${res.status}`,
      })
    }

    return NextResponse.json({
      success: true,
      ok: true,
      latencyMs: Date.now() - startedAt,
      model: data?.model || model,
      sampleReply: String(reply).trim().slice(0, 120),
    })
  } catch (err: any) {
    return NextResponse.json({
      success: true,
      ok: false,
      latencyMs: Date.now() - startedAt,
      error: err?.message || 'কানেকশন টেস্ট ব্যর্থ হয়েছে।',
    })
  }
}
