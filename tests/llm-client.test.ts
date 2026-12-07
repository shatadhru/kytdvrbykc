import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  generateChatCompletion,
  validateAndLoadAttachments,
  verifyMagicBytes,
  sanitizeFileName,
  resolveSafeUploadPath,
  InMemoryQuotaStore,
  DailyQuotaExceededError,
  hashUserId,
} from '../lib/llm'

const mockGenerateContent = vi.fn()
const mockFilesUpload = vi.fn()
const mockFilesGet = vi.fn()
const mockFilesDelete = vi.fn()

vi.mock('@google/genai', () => ({
  GoogleGenAI: class MockGoogleGenAI {
    models = { generateContent: mockGenerateContent }
    files = {
      upload: mockFilesUpload,
      get: mockFilesGet,
      delete: mockFilesDelete,
    }
  },
  createPartFromUri: (uri: string, mimeType: string) => ({
    fileData: { fileUri: uri, mimeType },
  }),
}))

const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00])
const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
const VALID_WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
])
const VALID_PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n')
const VALID_MP4 = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d])
const VALID_WEBM = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81])

describe('lib/llm fileSecurity', () => {
  it('verifies magic bytes for all allowed MIME types and rejects spoofed headers', () => {
    expect(verifyMagicBytes(VALID_JPEG, 'image/jpeg')).toBe(true)
    expect(verifyMagicBytes(VALID_PNG, 'image/png')).toBe(true)
    expect(verifyMagicBytes(VALID_WEBP, 'image/webp')).toBe(true)
    expect(verifyMagicBytes(VALID_PDF, 'application/pdf')).toBe(true)
    expect(verifyMagicBytes(VALID_MP4, 'video/mp4')).toBe(true)
    expect(verifyMagicBytes(VALID_MP4, 'video/quicktime')).toBe(true)
    expect(verifyMagicBytes(VALID_WEBM, 'video/webm')).toBe(true)

    // Spoofed headers
    expect(verifyMagicBytes(Buffer.from('not a pdf'), 'application/pdf')).toBe(false)
    expect(verifyMagicBytes(VALID_PNG, 'image/jpeg')).toBe(false)
    expect(verifyMagicBytes(VALID_JPEG, 'video/mp4')).toBe(false)
  })

  it('rejects disallowed MIME types and 0-byte buffers', async () => {
    await expect(
      validateAndLoadAttachments([
        { type: 'image', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') },
      ]),
    ).rejects.toThrow(/Disallowed MIME type/)

    await expect(
      validateAndLoadAttachments([
        { type: 'pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) },
      ]),
    ).rejects.toThrow(/0-byte/)
  })

  it('blocks path traversal outside UPLOAD_BASE_DIR', () => {
    process.env.UPLOAD_BASE_DIR = './secure_uploads'
    expect(() => resolveSafeUploadPath('../../etc/passwd')).toThrow(/Path traversal/)
    expect(() => resolveSafeUploadPath('/etc/passwd')).toThrow(/Path traversal/)
  })

  it('sanitizes unsafe filenames', () => {
    expect(sanitizeFileName('../../evil<script>.pdf', 'application/pdf')).toBe('evil_script_.pdf')
    expect(sanitizeFileName('..', 'image/png')).toBe('attachment.png')
  })
})

describe('lib/llm quotaStore', () => {
  it('enforces daily limits atomically and resets at 00:00 UTC', async () => {
    let now = new Date('2026-12-03T23:59:00Z')
    const store = new InMemoryQuotaStore(() => now)
    const userHash = hashUserId('student-123')

    const rem = await store.consume(userHash, { text: 1, video: 1 })
    expect(rem).toEqual({ text: 24, image: 3, pdf: 3, video: 0 })

    // Second video on same UTC day must fail WITHOUT consuming text quota
    await expect(store.consume(userHash, { text: 1, video: 1 })).rejects.toMatchObject({
      code: 'DAILY_QUOTA_EXCEEDED',
      quotaType: 'video',
      remaining: 0,
    })

    // Text remaining should still be 24
    const rem2 = await store.consume(userHash, { text: 1 })
    expect(rem2.text).toBe(23)

    // Advance past 00:00 UTC -> limits reset
    now = new Date('2026-12-04T00:01:00Z')
    const remNextDay = await store.consume(userHash, { text: 1, video: 1 })
    expect(remNextDay).toEqual({ text: 24, image: 3, pdf: 3, video: 0 })
  })
})

describe('lib/llm generateChatCompletion', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.LLM_API_URL = 'https://llm.delowarsir.io/v1/chat/completions'
    process.env.LLM_API_KEY = 'primary-test-key'
    process.env.LLM_MODEL = 'auto'
    process.env.GEMINI_API_KEY = 'gemini-test-key'
    process.env.GEMINI_MODEL = 'gemini-2.5-flash'
  })

  afterEach(() => {
    process.env = { ...originalEnv }
    vi.unstubAllGlobals()
  })

  it('uses primary API with OpenAI multimodal parts when healthy', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          model: 'auto:fast',
          choices: [{ message: { content: 'Primary reply ok' } }],
          usage: { total_tokens: 42 },
        }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const quotaStore = new InMemoryQuotaStore()
    const result = await generateChatCompletion({
      userId: 'user-1',
      messages: [
        { role: 'system', content: 'Be concise.' },
        { role: 'user', content: 'Analyze this image and PDF.' },
      ],
      attachments: [
        { type: 'image', mimeType: 'image/png', buffer: VALID_PNG, fileName: 'chart.png' },
        { type: 'pdf', mimeType: 'application/pdf', buffer: VALID_PDF, fileName: 'notes.pdf' },
      ],
      model: 'auto:fast',
      quotaStore,
    })

    expect(result.provider).toBe('primary')
    expect(result.reply).toBe('Primary reply ok')
    expect(result.quotaRemaining).toEqual({ text: 24, image: 2, pdf: 2, video: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sentBody.model).toBe('auto:fast')
    expect(Array.isArray(sentBody.messages[1].content)).toBe(true)
    expect(sentBody.messages[1].content[1].type).toBe('image_url')
    expect(sentBody.messages[1].content[2].type).toBe('file')
  })

  it('falls back to Gemini on primary failure, uploads video, polls ACTIVE, and deletes remote file', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => JSON.stringify({ error: 'Service unavailable' }),
      }),
    )

    mockFilesUpload.mockResolvedValue({ name: 'files/vid123', uri: 'https://gemini/files/vid123', mimeType: 'video/mp4' })
    mockFilesGet.mockResolvedValue({ name: 'files/vid123', uri: 'https://gemini/files/vid123', mimeType: 'video/mp4', state: 'ACTIVE' })
    mockFilesDelete.mockResolvedValue({})
    mockGenerateContent.mockResolvedValue({
      text: 'Gemini video analysis complete',
      usageMetadata: { totalTokenCount: 100 },
    })

    const quotaStore = new InMemoryQuotaStore()
    const result = await generateChatCompletion({
      userId: 'user-2',
      messages: [
        { role: 'system', content: 'You are a tutor.' },
        { role: 'user', content: 'Summarize this video.' },
      ],
      attachments: [{ type: 'video', mimeType: 'video/mp4', buffer: VALID_MP4, fileName: 'clip.mp4' }],
      quotaStore,
    })

    expect(result.provider).toBe('gemini-backup')
    expect(result.reply).toBe('Gemini video analysis complete')
    expect(mockFilesUpload).toHaveBeenCalledTimes(1)
    expect(mockFilesGet).toHaveBeenCalledWith({ name: 'files/vid123' })
    expect(mockFilesDelete).toHaveBeenCalledWith({ name: 'files/vid123' })
  })

  it('refunds user quota when both Primary and Gemini backup fail', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network timeout')))
    mockGenerateContent.mockRejectedValue(new Error('Gemini upstream down'))

    const quotaStore = new InMemoryQuotaStore()
    await expect(
      generateChatCompletion({
        userId: 'user-3',
        messages: [{ role: 'user', content: 'Hello' }],
        quotaStore,
      }),
    ).rejects.toThrow(/Both primary LLM API and Gemini backup failed/)

    // Quota should be refunded back to 25 text remaining
    const remAfterRefund = await quotaStore.consume(hashUserId('user-3'), { text: 1 })
    expect(remAfterRefund.text).toBe(24)
  })
})
