import fs from 'node:fs'
import path from 'node:path'

export type AttachmentType = 'image' | 'pdf' | 'video'

export interface AttachmentInput {
  type: AttachmentType
  mimeType: string
  filePath?: string
  buffer?: Buffer
  fileName?: string
}

export interface ValidatedAttachment {
  type: AttachmentType
  mimeType: string
  buffer: Buffer
  fileName: string
  sizeBytes: number
}

const ALLOWED_MIME_TYPES: Record<AttachmentType, ReadonlySet<string>> = {
  image: new Set(['image/jpeg', 'image/png', 'image/webp']),
  pdf: new Set(['application/pdf']),
  video: new Set(['video/mp4', 'video/webm', 'video/quicktime']),
}

const DEFAULT_MAX_BYTES: Record<AttachmentType, number> = {
  image: 5 * 1024 * 1024, // 5 MB
  pdf: 15 * 1024 * 1024, // 15 MB
  video: 50 * 1024 * 1024, // 50 MB
}

const DEFAULT_EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
}

function getMaxBytesForType(type: AttachmentType): number {
  const envMap: Record<AttachmentType, string | undefined> = {
    image: process.env.MAX_IMAGE_BYTES,
    pdf: process.env.MAX_PDF_BYTES,
    video: process.env.MAX_VIDEO_BYTES,
  }
  const raw = Number(envMap[type])
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_BYTES[type]
}

export function sanitizeFileName(fileName?: string, mimeType?: string): string {
  const fallbackExt = (mimeType && DEFAULT_EXT_BY_MIME[mimeType]) || ''
  const base = path.basename(String(fileName || '').trim())
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^_+/, '')
    .slice(0, 120)

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return `attachment${fallbackExt}`
  }
  return cleaned
}

export function resolveSafeUploadPath(filePath: string): string {
  if (!filePath || typeof filePath !== 'string' || filePath.includes('\0')) {
    throw new Error('Invalid attachment filePath.')
  }

  const baseDirInput = process.env.UPLOAD_BASE_DIR || './secure_uploads'
  const resolvedBase = path.resolve(baseDirInput)

  // Reject absolute paths pointing outside baseDir or suspicious segments
  const candidate = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(resolvedBase, filePath)

  const rel = path.relative(resolvedBase, candidate)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error('Path traversal detected: attachment filePath escapes UPLOAD_BASE_DIR.')
  }

  // Symlink traversal guard when filesystem paths exist
  const realBase = fs.existsSync(resolvedBase) ? fs.realpathSync(resolvedBase) : resolvedBase
  if (!fs.existsSync(candidate)) {
    throw new Error('Attachment file does not exist.')
  }
  const realTarget = fs.realpathSync(candidate)
  const realRel = path.relative(realBase, realTarget)
  if (!realRel || realRel.startsWith('..') || path.isAbsolute(realRel)) {
    throw new Error('Symlink traversal detected: attachment escapes UPLOAD_BASE_DIR.')
  }

  return realTarget
}

export function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return false

  switch (mimeType) {
    case 'image/jpeg':
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff

    case 'image/png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      )

    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      )

    case 'application/pdf': {
      // Allow optional leading whitespace/BOM within first 1024 bytes, must contain %PDF-
      const header = buffer.subarray(0, Math.min(1024, buffer.length)).toString('ascii')
      return header.includes('%PDF-')
    }

    case 'video/mp4':
    case 'video/quicktime':
      return buffer.length >= 8 && buffer.subarray(4, 8).toString('ascii') === 'ftyp'

    case 'video/webm':
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x1a &&
        buffer[1] === 0x45 &&
        buffer[2] === 0xdf &&
        buffer[3] === 0xa3
      )

    default:
      return false
  }
}

export async function validateAndLoadAttachments(
  attachments: AttachmentInput[] = [],
): Promise<ValidatedAttachment[]> {
  if (!Array.isArray(attachments)) {
    throw new Error('attachments must be an array.')
  }
  if (attachments.length === 0) return []

  const validated: ValidatedAttachment[] = []

  for (const item of attachments) {
    if (!item || typeof item !== 'object') {
      throw new Error('Invalid attachment entry.')
    }

    const { type, mimeType, filePath, buffer: rawBuffer, fileName } = item
    if (type !== 'image' && type !== 'pdf' && type !== 'video') {
      throw new Error(`Unsupported attachment type: ${String(type)}`)
    }

    const normalizedMime = String(mimeType || '').trim().toLowerCase()
    if (!ALLOWED_MIME_TYPES[type].has(normalizedMime)) {
      throw new Error(`Disallowed MIME type "${normalizedMime}" for ${type} attachment.`)
    }

    const maxBytes = getMaxBytesForType(type)
    let fileBuffer: Buffer

    if (rawBuffer !== undefined) {
      if (!Buffer.isBuffer(rawBuffer)) {
        throw new Error('Attachment buffer must be a Node.js Buffer.')
      }
      fileBuffer = rawBuffer
    } else if (filePath) {
      const safePath = resolveSafeUploadPath(filePath)
      const stat = fs.statSync(safePath)
      if (!stat.isFile()) {
        throw new Error('Attachment path is not a regular file.')
      }
      if (stat.size === 0) {
        throw new Error('Empty (0-byte) attachment is not allowed.')
      }
      if (stat.size > maxBytes) {
        throw new Error(`Attachment exceeds ${maxBytes} byte limit for ${type}.`)
      }
      fileBuffer = fs.readFileSync(safePath)
    } else {
      throw new Error('Attachment must provide either buffer or filePath.')
    }

    if (fileBuffer.length === 0) {
      throw new Error('Empty (0-byte) attachment is not allowed.')
    }
    if (fileBuffer.length > maxBytes) {
      throw new Error(`Attachment exceeds ${maxBytes} byte limit for ${type}.`)
    }

    if (!verifyMagicBytes(fileBuffer, normalizedMime)) {
      throw new Error(`Magic-byte signature mismatch for declared MIME type "${normalizedMime}".`)
    }

    validated.push({
      type,
      mimeType: normalizedMime,
      buffer: fileBuffer,
      fileName: sanitizeFileName(fileName || (filePath ? path.basename(filePath) : undefined), normalizedMime),
      sizeBytes: fileBuffer.length,
    })
  }

  return validated
}
