export interface SendPulseEmailInput {
  to: string | Array<{ email: string; name?: string }>
  subject: string
  html: string
  text?: string
  fromEmail?: string
  fromName?: string
}

function getSendPulseConfig() {
  const apiKey = process.env.SENDPULSE_API_KEY?.trim()
  if (!apiKey) {
    throw new Error('SENDPULSE_API_KEY is required in environment variables.')
  }
  const baseUrl = (process.env.SENDPULSE_API_BASE_URL?.trim() || 'https://api.sendpulse.com').replace(/\/$/, '')
  const fromEmail = process.env.SENDPULSE_API_FROM_EMAIL?.trim() || 'devtest@sendpulseemail.com'
  const fromName = process.env.SENDPULSE_API_FROM_NAME?.trim() || 'DelowarSir LMS'
  return { apiKey, baseUrl, fromEmail, fromName }
}

async function parseErrorResponse(res: Response): Promise<string> {
  const raw = await res.text().catch(() => '')
  let detail = raw
  try {
    const json = JSON.parse(raw)
    detail = json?.message || json?.error || raw
  } catch {
    // keep raw text
  }
  if (res.status === 429) {
    return `SendPulse rate/quota limit exceeded (HTTP 429): ${detail || 'Please try again later.'}`
  }
  if (res.status === 422) {
    return `SendPulse validation error (HTTP 422): ${detail || 'Sender is not valid or payload invalid.'}`
  }
  return `SendPulse API error (HTTP ${res.status}): ${detail || res.statusText}`
}

export async function verifyAuth(): Promise<{ ok: boolean; user: unknown }> {
  const { apiKey, baseUrl } = getSendPulseConfig()
  const res = await fetch(`${baseUrl}/user/info`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(10000),
  })

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res))
  }

  const user = await res.json().catch(() => ({}))
  return { ok: true, user }
}

export async function sendEmail(input: SendPulseEmailInput): Promise<{ ok: boolean; data: unknown }> {
  const { apiKey, baseUrl, fromEmail, fromName } = getSendPulseConfig()

  const recipients = Array.isArray(input.to)
    ? input.to.map((r) => ({ email: r.email.trim(), ...(r.name ? { name: r.name } : {}) }))
    : [{ email: input.to.trim() }]

  if (recipients.length === 0 || !recipients[0].email) {
    throw new Error('At least one recipient email is required.')
  }

  const payload = {
    email: {
      subject: input.subject,
      html: input.html,
      text: input.text || input.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
      from: {
        email: input.fromEmail?.trim() || fromEmail,
        name: input.fromName?.trim() || fromName,
      },
      to: recipients,
    },
  }

  const res = await fetch(`${baseUrl}/smtp/emails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  })

  if (!res.ok) {
    throw new Error(await parseErrorResponse(res))
  }

  const data = await res.json().catch(() => ({}))
  return { ok: true, data }
}
