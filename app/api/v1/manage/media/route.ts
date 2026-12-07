import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'

export const OPTIONS = handleManageOptions

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024 // 25 MB

const ALLOWED_MIME_PREFIXES = ['image/', 'video/']
const ALLOWED_EXACT_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'application/octet-stream', // some browsers send this for .pptx/.docx
])

const ALLOWED_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'svg',
  'pdf',
  'ppt',
  'pptx',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'txt',
  'mp4',
  'webm',
])

function isAllowedUpload(filename: string, mimeType: string): boolean {
  const ext = filename.split('.').pop()?.toLowerCase() || ''
  if (ALLOWED_EXTENSIONS.has(ext)) return true
  if (ALLOWED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix))) return true
  return ALLOWED_EXACT_MIMES.has(mimeType)
}

function sanitizeFilename(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-')
  return cleaned.slice(0, 120) || `upload-${Date.now()}`
}

// POST /api/v1/manage/media — Upload file to Payload media (Cloudinary storage)
export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const formData = await req.formData().catch(() => null)
    if (!formData) {
      return NextResponse.json(
        { success: false, error: 'Request must be multipart/form-data.' },
        { status: 400 },
      )
    }

    const file = formData.get('file')
    if (!file || typeof file === 'string' || typeof (file as any).arrayBuffer !== 'function') {
      return NextResponse.json(
        { success: false, error: 'A valid "file" field is required.' },
        { status: 400 },
      )
    }

    const fileObj = file as File
    if (fileObj.size <= 0) {
      return NextResponse.json({ success: false, error: 'Uploaded file is empty.' }, { status: 400 })
    }
    if (fileObj.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { success: false, error: 'File size exceeds the 25MB limit.' },
        { status: 413 },
      )
    }

    const safeName = sanitizeFilename(fileObj.name || `file-${Date.now()}`)
    const mimeType = fileObj.type || 'application/octet-stream'

    if (!isAllowedUpload(safeName, mimeType)) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Unsupported file type. Allowed: images (PNG/JPG/WebP/SVG), documents (PDF/PPTX/DOCX/XLSX), and MP4/WebM videos.',
        },
        { status: 400 },
      )
    }

    const rawAlt = formData.get('alt')
    const alt =
      typeof rawAlt === 'string' && rawAlt.trim()
        ? rawAlt.trim().slice(0, 200)
        : safeName.replace(/\.[^.]+$/, '') || 'Course media'

    const arrayBuffer = await fileObj.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    const payload = await getPayload({ config })
    const created = await payload.create({
      collection: 'media',
      data: { alt } as any,
      file: {
        data: buffer,
        mimetype: mimeType,
        name: safeName,
        size: buffer.length,
      },
      overrideAccess: true,
    })

    const url =
      (created as any)?.cloudinary?.secure_url ||
      (created as any)?.url ||
      (created as any)?.externalUrl ||
      ((created as any)?.filename ? `/media/${(created as any).filename}` : '')

    return NextResponse.json(
      {
        success: true,
        media: {
          id: String(created.id),
          url: String(url || ''),
          filename: (created as any)?.filename || safeName,
          alt: (created as any)?.alt || alt,
          mimeType: (created as any)?.mimeType || mimeType,
        },
      },
      { status: 201 },
    )
  } catch (error: any) {
    console.error('API Error [POST /api/v1/manage/media]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to upload file.' },
      { status: 500 },
    )
  }
})
