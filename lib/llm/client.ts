import { GoogleGenAI, createPartFromUri } from '@google/genai'
import {
  type AttachmentInput,
  type ValidatedAttachment,
  validateAndLoadAttachments,
} from './fileSecurity'
import {
  defaultQuotaStore,
  hashUserId,
  type QuotaDelta,
  type QuotaRemaining,
  type QuotaStore,
} from './quota'

export interface ChatMessageInput {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface GenerateChatCompletionParams {
  userId: string
  messages: ChatMessageInput[]
  attachments?: AttachmentInput[]
  model?: string
  timeoutMs?: number
  quotaStore?: QuotaStore
}

export interface GenerateChatCompletionResult {
  reply: string
  provider: 'primary' | 'gemini-backup'
  model: string
  usage: unknown | null
  quotaRemaining: QuotaRemaining
  latencyMs: number
}

const GEMINI_INLINE_LIMIT_BYTES = 15 * 1024 * 1024 // 15 MB

function sanitizeMessages(messages: ChatMessageInput[], hasAttachments: boolean): ChatMessageInput[] {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error('messages must be a non-empty array.')
  }

  const sanitized: ChatMessageInput[] = []
  let hasUserMessage = false

  for (const msg of messages) {
    if (!msg || typeof msg !== 'object') {
      throw new Error('Each message must be an object with role and content.')
    }
    if (msg.role !== 'system' && msg.role !== 'user' && msg.role !== 'assistant') {
      throw new Error(`Invalid message role: ${String(msg.role)}`)
    }
    if (typeof msg.content !== 'string' || !msg.content.trim()) {
      throw new Error('Each message content must be a non-empty string.')
    }
    if (msg.role === 'user') hasUserMessage = true
    sanitized.push({ role: msg.role, content: msg.content.trim() })
  }

  if (hasAttachments && !hasUserMessage) {
    throw new Error('At least one "user" message is required when attachments are provided.')
  }

  return sanitized
}

function buildPrimaryMessages(
  messages: ChatMessageInput[],
  attachments: ValidatedAttachment[],
): Array<{ role: string; content: string | Array<Record<string, unknown>> }> {
  if (attachments.length === 0) {
    return messages.map((m) => ({ role: m.role, content: m.content }))
  }

  let lastUserIdx = -1
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      lastUserIdx = i
      break
    }
  }

  return messages.map((m, idx) => {
    if (idx !== lastUserIdx) {
      return { role: m.role, content: m.content }
    }

    const parts: Array<Record<string, unknown>> = [{ type: 'text', text: m.content }]
    for (const att of attachments) {
      const dataUrl = `data:${att.mimeType};base64,${att.buffer.toString('base64')}`
      if (att.type === 'image') {
        parts.push({ type: 'image_url', image_url: { url: dataUrl } })
      } else {
        parts.push({
          type: 'file',
          file: {
            filename: att.fileName,
            file_data: dataUrl,
          },
        })
      }
    }

    return { role: m.role, content: parts }
  })
}

async function callPrimaryApi(
  messages: ChatMessageInput[],
  attachments: ValidatedAttachment[],
  model: string,
  timeoutMs: number,
): Promise<{ reply: string; model: string; usage: unknown | null }> {
  const apiKey = process.env.LLM_API_KEY
  const apiUrl = process.env.LLM_API_URL || 'https://llm.delowarsir.io/v1/chat/completions'

  if (!apiKey) {
    throw new Error('Primary LLM_API_KEY is not configured.')
  }

  const payloadMessages = buildPrimaryMessages(messages, attachments)
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: payloadMessages,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  })

  const rawText = await res.text()
  let data: any = null
  try {
    data = rawText ? JSON.parse(rawText) : null
  } catch {
    throw new Error(`Primary API returned invalid JSON (HTTP ${res.status}).`)
  }

  if (!res.ok) {
    const errMsg = data?.error?.message || data?.error || `HTTP ${res.status}`
    throw new Error(`Primary API error (${res.status}): ${String(errMsg).slice(0, 200)}`)
  }

  const reply = data?.choices?.[0]?.message?.content
  if (typeof reply !== 'string' || !reply.trim()) {
    throw new Error('Primary API returned empty choices[0].message.content.')
  }

  return {
    reply: reply.trim(),
    model: typeof data?.model === 'string' && data.model ? data.model : model,
    usage: data?.usage || null,
  }
}

async function callGeminiBackup(
  messages: ChatMessageInput[],
  attachments: ValidatedAttachment[],
  timeoutMs: number,
): Promise<{ reply: string; model: string; usage: unknown | null }> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('Backup GEMINI_API_KEY is not configured.')
  }

  const geminiModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  const ai = new GoogleGenAI({ apiKey })

  const systemParts = messages.filter((m) => m.role === 'system').map((m) => m.content)
  const nonSystem = messages.filter((m) => m.role !== 'system')

  let lastUserIdx = -1
  for (let i = nonSystem.length - 1; i >= 0; i--) {
    if (nonSystem[i].role === 'user') {
      lastUserIdx = i
      break
    }
  }

  const uploadedRemoteNames: string[] = []
  const deadline = Date.now() + timeoutMs

  try {
    const contents: Array<{ role: 'user' | 'model'; parts: Array<any> }> = []

    for (let i = 0; i < nonSystem.length; i++) {
      const m = nonSystem[i]
      const geminiRole: 'user' | 'model' = m.role === 'assistant' ? 'model' : 'user'
      const parts: Array<any> = [{ text: m.content }]

      if (i === lastUserIdx && attachments.length > 0) {
        for (const att of attachments) {
          const useFilesApi = att.type === 'video' || att.sizeBytes >= GEMINI_INLINE_LIMIT_BYTES
          if (!useFilesApi) {
            parts.push({
              inlineData: {
                data: att.buffer.toString('base64'),
                mimeType: att.mimeType,
              },
            })
          } else {
            const blob = new Blob([new Uint8Array(att.buffer)], { type: att.mimeType })
            const uploaded = await ai.files.upload({
              file: blob,
              config: {
                mimeType: att.mimeType,
                displayName: att.fileName,
              },
            })

            if (!uploaded?.name) {
              throw new Error('Gemini file upload did not return a remote file name.')
            }
            uploadedRemoteNames.push(uploaded.name)

            let currentFile = await ai.files.get({ name: uploaded.name })
            while (currentFile.state === 'PROCESSING') {
              if (Date.now() > deadline) {
                throw new Error('Timed out waiting for Gemini uploaded file processing.')
              }
              await new Promise((resolve) => setTimeout(resolve, 2000))
              currentFile = await ai.files.get({ name: uploaded.name })
            }

            if (currentFile.state === 'FAILED') {
              throw new Error('Gemini remote file processing failed.')
            }

            if (!currentFile.uri || !currentFile.mimeType) {
              throw new Error('Gemini uploaded file missing uri or mimeType.')
            }

            parts.push(createPartFromUri(currentFile.uri, currentFile.mimeType))
          }
        }
      }

      contents.push({ role: geminiRole, parts })
    }

    const config: Record<string, unknown> = {}
    if (systemParts.length > 0) {
      config.systemInstruction = systemParts.join('\n\n')
    }

    const response = await ai.models.generateContent({
      model: geminiModel,
      contents,
      config,
    })

    const replyText = response?.text
    if (typeof replyText !== 'string' || !replyText.trim()) {
      throw new Error('Gemini backup returned empty text response.')
    }

    return {
      reply: replyText.trim(),
      model: geminiModel,
      usage: response?.usageMetadata || null,
    }
  } finally {
    // Always delete uploaded remote files so user media never lingers on Google's servers
    for (const remoteName of uploadedRemoteNames) {
      await ai.files.delete({ name: remoteName }).catch(() => {
        // Ignore cleanup failures so primary/backup errors surface cleanly
      })
    }
  }
}

export async function generateChatCompletion({
  userId,
  messages,
  attachments = [],
  model = process.env.LLM_MODEL || 'auto',
  timeoutMs = 60000,
  quotaStore = defaultQuotaStore,
}: GenerateChatCompletionParams): Promise<GenerateChatCompletionResult> {
  const startedAt = Date.now()

  // 1. Hardened File Security & Multimodal Validation (Before Quota or API Calls)
  const validatedAttachments = await validateAndLoadAttachments(attachments)

  // 2. Per-User Daily Rate Limiting (UTC Day Window)
  const userIdHash = hashUserId(userId)
  const quotaDelta: QuotaDelta = {
    text: 1,
    image: validatedAttachments.filter((a) => a.type === 'image').length,
    pdf: validatedAttachments.filter((a) => a.type === 'pdf').length,
    video: validatedAttachments.filter((a) => a.type === 'video').length,
  }
  const quotaRemaining = await quotaStore.consume(userIdHash, quotaDelta)

  try {
    // 3. Input Sanitization
    const sanitizedMessages = sanitizeMessages(messages, validatedAttachments.length > 0)

    // 4. Primary API (llm.delowarsir.io)
    try {
      const primary = await callPrimaryApi(sanitizedMessages, validatedAttachments, model, timeoutMs)
      return {
        reply: primary.reply,
        provider: 'primary',
        model: primary.model,
        usage: primary.usage,
        quotaRemaining,
        latencyMs: Date.now() - startedAt,
      }
    } catch (primaryErr: unknown) {
      const primaryReason = primaryErr instanceof Error ? primaryErr.message : 'Unknown primary error'
      console.warn(`[LLM] Primary API failed (${primaryReason}); falling back to Gemini backup.`)

      // 5. Automatic Backup API (Google Gemini via @google/genai)
      try {
        const backup = await callGeminiBackup(sanitizedMessages, validatedAttachments, timeoutMs)
        return {
          reply: backup.reply,
          provider: 'gemini-backup',
          model: backup.model,
          usage: backup.usage,
          quotaRemaining,
          latencyMs: Date.now() - startedAt,
        }
      } catch (backupErr: unknown) {
        const backupReason = backupErr instanceof Error ? backupErr.message : 'Unknown Gemini backup error'
        throw new Error(
          `Both primary LLM API and Gemini backup failed. Primary: ${primaryReason} | Backup: ${backupReason}`,
        )
      }
    }
  } catch (err) {
    // 6. Refund daily quota on failure (upstream outages or invalid input post-consume)
    await quotaStore.refund(userIdHash, quotaDelta).catch(() => {})
    throw err
  }
}
