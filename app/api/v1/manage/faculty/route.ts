import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'

export const OPTIONS = handleManageOptions

// GET /api/v1/manage/faculty — Fetch teachers and coordinators for course assignment
export const GET = requireAdminOrApiKey(async (_req: NextRequest) => {
  try {
    const payload = await getPayload({ config })

    const [teachersRes, coordinatorsRes] = await Promise.all([
      payload.find({
        collection: 'teachers',
        limit: 100,
        sort: 'name',
        overrideAccess: true,
      }),
      payload.find({
        collection: 'coordinators',
        limit: 100,
        sort: 'name',
        overrideAccess: true,
      }),
    ])

    const teachers = teachersRes.docs.map((doc: any) => ({
      id: String(doc.id),
      name: String(doc.name || doc.title || ''),
      designation: String(doc.designation || doc.role || ''),
    }))

    const coordinators = coordinatorsRes.docs.map((doc: any) => ({
      id: String(doc.id),
      name: String(doc.name || doc.title || ''),
      designation: String(doc.designation || doc.role || ''),
    }))

    return NextResponse.json({
      success: true,
      teachers,
      coordinators,
    })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/faculty]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch faculty.' },
      { status: 500 },
    )
  }
})
