import crypto from 'node:crypto'

export const EXAM_IMAGES_BUCKET = 'exam-images'
export const ANSWER_SHEETS_BUCKET = 'answer-sheets'
export const CLASS_MATERIALS_BUCKET = 'class-materials'

const MAX_EXAM_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB
const MAX_ANSWER_SHEET_BYTES = 10 * 1024 * 1024 // 10 MB
const MAX_CLASS_MATERIAL_BYTES = 25 * 1024 * 1024 // 25 MB

function getStorageEnv() {
  const url = (process.env.RAG_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '')
  const serviceKey =
    process.env.EXAM_SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  if (!url || !serviceKey) {
    throw new Error('Supabase storage credentials (RAG_SUPABASE_URL / EXAM_SUPABASE_SERVICE_KEY) are not configured.')
  }
  return { url, serviceKey }
}

/**
 * Magic-byte file signature sniffing — never trust client MIME headers alone.
 */
export function detectSafeFileType(
  buffer: Buffer,
  allowPdf: boolean,
): { mime: string; ext: string } | null {
  if (buffer.length < 4) return null

  // PNG: 89 50 4E 47
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' }
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' }
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' }
  }
  // PDF: %PDF
  if (allowPdf && buffer.subarray(0, 4).toString('ascii') === '%PDF') {
    return { mime: 'application/pdf', ext: 'pdf' }
  }
  return null
}

function encodeObjectPath(objectPath: string): string {
  return objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')
}

export async function uploadExamImage(
  buffer: Buffer,
  folderPrefix = 'manual',
): Promise<{ url: string; path: string; mime: string; size: number }> {
  if (buffer.length === 0 || buffer.length > MAX_EXAM_IMAGE_BYTES) {
    throw new Error('ইমেজ ফাইলটি সর্বোচ্চ 5 MB হতে পারবে।')
  }
  const detected = detectSafeFileType(buffer, false)
  if (!detected) {
    throw new Error('শুধুমাত্র বৈধ PNG, JPG বা WEBP ইমেজ অনুমোদিত।')
  }

  const { url, serviceKey } = getStorageEnv()
  const safePrefix = folderPrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'manual'
  const objectPath = `${safePrefix}/${Date.now()}-${crypto.randomUUID()}.${detected.ext}`

  const res = await fetch(`${url}/storage/v1/object/${EXAM_IMAGES_BUCKET}/${encodeObjectPath(objectPath)}`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': detected.mime,
      'x-upsert': 'true',
      'cache-control': '31536000',
    },
    body: new Uint8Array(buffer),
    signal: AbortSignal.timeout(20000),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Exam image upload failed (${res.status}): ${errText.slice(0, 180)}`)
  }

  return {
    url: `${url}/storage/v1/object/public/${EXAM_IMAGES_BUCKET}/${encodeObjectPath(objectPath)}`,
    path: objectPath,
    mime: detected.mime,
    size: buffer.length,
  }
}

export async function uploadAnswerSheet(params: {
  attemptId: string
  studentId: string
  buffer: Buffer
  originalName: string
}): Promise<{ path: string; fileName: string; mime: string; size: number; uploadedAt: string }> {
  const { buffer, attemptId, studentId, originalName } = params
  if (buffer.length === 0 || buffer.length > MAX_ANSWER_SHEET_BYTES) {
    throw new Error('উত্তরপত্র ফাইলটি সর্বোচ্চ 10 MB হতে পারবে।')
  }
  const detected = detectSafeFileType(buffer, true)
  if (!detected) {
    throw new Error('শুধুমাত্র বৈধ PNG, JPG, WEBP ছবি বা PDF ফাইল অনুমোদিত।')
  }

  const { url, serviceKey } = getStorageEnv()
  const safeAttempt = attemptId.replace(/[^a-zA-Z0-9_-]/g, '')
  const safeStudent = studentId.replace(/[^a-zA-Z0-9_-]/g, '')
  const objectPath = `${safeStudent}/${safeAttempt}/${Date.now()}-${crypto.randomUUID()}.${detected.ext}`

  const res = await fetch(`${url}/storage/v1/object/${ANSWER_SHEETS_BUCKET}/${encodeObjectPath(objectPath)}`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': detected.mime,
      'x-upsert': 'false',
    },
    body: new Uint8Array(buffer),
    signal: AbortSignal.timeout(25000),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Answer sheet upload failed (${res.status}): ${errText.slice(0, 180)}`)
  }

  const safeDisplayName =
    originalName.replace(/[^\p{L}\p{N}._\- ]/gu, '').trim().slice(0, 80) || `sheet.${detected.ext}`

  return {
    path: objectPath,
    fileName: safeDisplayName,
    mime: detected.mime,
    size: buffer.length,
    uploadedAt: new Date().toISOString(),
  }
}

export async function deleteAnswerSheetObject(objectPath: string): Promise<void> {
  const { url, serviceKey } = getStorageEnv()
  await fetch(`${url}/storage/v1/object/${ANSWER_SHEETS_BUCKET}/${encodeObjectPath(objectPath)}`, {
    method: 'DELETE',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    },
    signal: AbortSignal.timeout(10000),
  }).catch(() => {})
}

export function detectClassMaterialType(
  buffer: Buffer,
  originalName: string,
): { mime: string; ext: string } | null {
  const base = detectSafeFileType(buffer, true)
  if (base) return base
  if (buffer.length < 4) return null

  const lower = (originalName || '').toLowerCase()
  // OOXML (PPTX / DOCX): PK\x03\x04
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    if (lower.endsWith('.pptx')) {
      return {
        mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ext: 'pptx',
      }
    }
    if (lower.endsWith('.docx')) {
      return {
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ext: 'docx',
      }
    }
  }
  // Legacy MS Office binary (.ppt): D0 CF 11 E0
  if (
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    lower.endsWith('.ppt')
  ) {
    return { mime: 'application/vnd.ms-powerpoint', ext: 'ppt' }
  }
  return null
}

export async function uploadClassMaterial(params: {
  buffer: Buffer
  originalName: string
  folderPrefix?: string
}): Promise<{ url: string; path: string; fileName: string; mime: string; size: number }> {
  const { buffer, originalName, folderPrefix = 'lessons' } = params
  if (buffer.length === 0 || buffer.length > MAX_CLASS_MATERIAL_BYTES) {
    throw new Error('ফাইলটি সর্বোচ্চ 25 MB হতে পারবে।')
  }
  const detected = detectClassMaterialType(buffer, originalName)
  if (!detected) {
    throw new Error('শুধুমাত্র বৈধ PDF, PNG, JPG, WEBP, PPTX বা DOCX ফাইল অনুমোদিত।')
  }

  const { url, serviceKey } = getStorageEnv()
  const safePrefix = folderPrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'lessons'
  const objectPath = `${safePrefix}/${Date.now()}-${crypto.randomUUID()}.${detected.ext}`

  const res = await fetch(
    `${url}/storage/v1/object/${CLASS_MATERIALS_BUCKET}/${encodeObjectPath(objectPath)}`,
    {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': detected.mime,
        'x-upsert': 'true',
        'cache-control': '31536000',
      },
      body: new Uint8Array(buffer),
      signal: AbortSignal.timeout(30000),
    },
  )

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`Class material upload failed (${res.status}): ${errText.slice(0, 180)}`)
  }

  const safeDisplayName =
    originalName.replace(/[^\p{L}\p{N}._\- ]/gu, '').trim().slice(0, 100) ||
    `material.${detected.ext}`

  return {
    url: `${url}/storage/v1/object/public/${CLASS_MATERIALS_BUCKET}/${encodeObjectPath(objectPath)}`,
    path: objectPath,
    fileName: safeDisplayName,
    mime: detected.mime,
    size: buffer.length,
  }
}

export async function createSignedAnswerSheetUrl(
  objectPath: string,
  expiresInSeconds = 180,
): Promise<string | null> {
  try {
    const { url, serviceKey } = getStorageEnv()
    const res = await fetch(
      `${url}/storage/v1/object/sign/${ANSWER_SHEETS_BUCKET}/${encodeObjectPath(objectPath)}`,
      {
        method: 'POST',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ expiresIn: expiresInSeconds }),
        signal: AbortSignal.timeout(10000),
      },
    )
    if (!res.ok) return null
    const data = (await res.json()) as { signedURL?: string; signedUrl?: string }
    const signedPath = data.signedURL || data.signedUrl
    if (!signedPath) return null
    if (signedPath.startsWith('http')) return signedPath
    return `${url}/storage/v1${signedPath.startsWith('/') ? '' : '/'}${signedPath}`
  } catch {
    return null
  }
}
