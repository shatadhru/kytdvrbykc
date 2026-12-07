import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'

export const OPTIONS = handleManageOptions

// GET /api/v1/manage/categories
export const GET = requireAdminOrApiKey(async (_req: NextRequest) => {
  try {
    const payload = await getPayload({ config })
    const result = await payload.find({
      collection: 'categories',
      limit: 100,
      sort: 'title',
      overrideAccess: true,
    })

    const categories = result.docs.map((doc: any) => ({
      id: String(doc.id),
      title: String(doc.title || ''),
      slug: String(doc.slug || ''),
    }))

    return NextResponse.json({
      success: true,
      categories,
    })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/categories]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch categories.' },
      { status: 500 },
    )
  }
})
