import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { isValidHttpUrl, parseJsonBody } from '@/payload/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

const POPUP_BADGE = 'IMAGE_POPUP'

function isValidImagePathOrUrl(val: string): boolean {
  if (val.startsWith('/media/') || val.startsWith('/api/media/') || val.startsWith('/')) {
    return !val.startsWith('//')
  }
  return isValidHttpUrl(val)
}

export async function GET() {
  try {
    const payload = await getPayload({ config })
    const res = await payload.find({
      collection: 'banners',
      where: {
        badge: { equals: POPUP_BADGE },
      },
      sort: '-updatedAt',
      limit: 1,
      overrideAccess: true,
    })
    const doc = res.docs[0] as any
    if (!doc) {
      return NextResponse.json({
        success: true,
        popup: { isActive: false, imageUrl: '', linkUrl: '', title: 'Promotional Popup' },
      })
    }
    return NextResponse.json({
      success: true,
      popup: {
        id: String(doc.id),
        title: doc.title || 'Promotional Popup',
        isActive: Boolean(doc.isActive),
        imageUrl: doc.content || '',
        linkUrl: doc.ctaLink || '',
      },
    })
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load popup.' },
      { status: 500 },
    )
  }
}

export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON' }, { status: 400 })
    }

    const imageUrl = typeof parsed.data.imageUrl === 'string' ? parsed.data.imageUrl.trim() : ''
    const linkUrl = typeof parsed.data.linkUrl === 'string' ? parsed.data.linkUrl.trim() : ''
    const isActive = Boolean(parsed.data.isActive)

    if (isActive && !imageUrl) {
      return NextResponse.json(
        { success: false, error: 'পপআপ চালু করতে অবশ্যই একটি ইমেজ URL দিন।' },
        { status: 400 },
      )
    }
    if (imageUrl && !isValidImagePathOrUrl(imageUrl)) {
      return NextResponse.json(
        { success: false, error: 'সঠিক ইমেজ URL বা /media/... পাথ দিন।' },
        { status: 400 },
      )
    }
    if (linkUrl && !isValidImagePathOrUrl(linkUrl)) {
      return NextResponse.json(
        { success: false, error: 'সঠিক লিংক URL দিন।' },
        { status: 400 },
      )
    }

    const payload = await getPayload({ config })
    const existing = await payload.find({
      collection: 'banners',
      where: { badge: { equals: POPUP_BADGE } },
      limit: 1,
      overrideAccess: true,
    })

    const data = {
      title: 'Image Popup Banner',
      badge: POPUP_BADGE,
      isActive,
      placement: 'all' as const,
      content: imageUrl || '/media/placeholder.png',
      ctaLink: linkUrl,
    }

    let doc: any
    if (existing.docs[0]) {
      doc = await payload.update({
        collection: 'banners',
        id: existing.docs[0].id,
        data,
        overrideAccess: true,
      })
    } else {
      doc = await payload.create({
        collection: 'banners',
        data,
        overrideAccess: true,
      })
    }

    return NextResponse.json({
      success: true,
      popup: {
        id: String(doc.id),
        isActive: Boolean(doc.isActive),
        imageUrl: doc.content || '',
        linkUrl: doc.ctaLink || '',
      },
    })
  } catch (error: any) {
    console.error('POST /api/v1/manage/popup error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'পপআপ সেভ করা যায়নি।' },
      { status: 500 },
    )
  }
})
