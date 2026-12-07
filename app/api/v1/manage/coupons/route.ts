import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

export const GET = requireAdminOrApiKey(async () => {
  try {
    const payload = await getPayload({ config })
    const res = await payload.find({
      collection: 'coupons',
      limit: 100,
      sort: '-createdAt',
      depth: 1,
      overrideAccess: true,
    })

    const coupons = res.docs.map((c: any) => ({
      id: String(c.id),
      code: c.code || '',
      type: c.type || 'percentage',
      value: Number(c.value) || 0,
      minOrderAmount: Number(c.minOrderAmount) || 0,
      maxDiscountAmount: Number(c.maxDiscountAmount) || 0,
      usageCount: Number(c.usageCount) || 0,
      maxUses: Number(c.maxUses) || 0,
      expiresAt: c.expiresAt || null,
      active: c.active !== false,
      applicableProducts: Array.isArray(c.applicableProducts)
        ? c.applicableProducts.map((p: any) =>
            typeof p === 'object' && p ? { id: String(p.id), title: p.title || '' } : { id: String(p), title: '' }
          )
        : [],
    }))

    return NextResponse.json({ success: true, coupons })
  } catch (error: any) {
    console.error('API Error [GET /api/v1/manage/coupons]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to fetch coupons.' },
      { status: 500 },
    )
  }
})

export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON.' }, { status: 400 })
    }

    const {
      code,
      type = 'percentage',
      value = 0,
      minOrderAmount = 0,
      maxDiscountAmount = 0,
      maxUses = 0,
      expiresAt = null,
      active = true,
      applicableProducts = [],
    } = parsed.data

    const cleanCode = typeof code === 'string' ? code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') : ''
    if (!cleanCode || cleanCode.length < 2) {
      return NextResponse.json(
        { success: false, error: 'সঠিক কুপন কোড দিন (কমপক্ষে ২ অক্ষর, ইংরেজি ও সংখ্যা)।' },
        { status: 400 },
      )
    }

    if (!['percentage', 'fixed', 'free_shipping'].includes(type)) {
      return NextResponse.json({ success: false, error: 'Invalid discount type.' }, { status: 400 })
    }

    const numValue = Number(value) || 0
    if (type !== 'free_shipping' && numValue <= 0) {
      return NextResponse.json({ success: false, error: 'ডিসকাউন্টের পরিমাণ ০-এর বেশি হতে হবে।' }, { status: 400 })
    }
    if (type === 'percentage' && numValue > 100) {
      return NextResponse.json({ success: false, error: 'শতাংশ (%) ডিসকাউন্ট ১০০%-এর বেশি হতে পারবে না।' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    const existing = await payload.find({
      collection: 'coupons',
      where: { code: { equals: cleanCode } },
      limit: 1,
      overrideAccess: true,
    })
    if (existing.docs.length > 0) {
      return NextResponse.json(
        { success: false, error: `"${cleanCode}" কুপন কোডটি ইতিমধ্যে রয়েছে।` },
        { status: 409 },
      )
    }

    const created = await payload.create({
      collection: 'coupons',
      data: {
        code: cleanCode,
        type,
        value: numValue,
        minOrderAmount: Math.max(0, Number(minOrderAmount) || 0),
        maxDiscountAmount: Math.max(0, Number(maxDiscountAmount) || 0),
        maxUses: Math.max(0, Number(maxUses) || 0),
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        active: Boolean(active),
        applicableProducts: Array.isArray(applicableProducts) ? applicableProducts.filter(Boolean) : [],
      },
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, coupon: { id: String(created.id), code: created.code } }, { status: 201 })
  } catch (error: any) {
    console.error('API Error [POST /api/v1/manage/coupons]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to create coupon.' },
      { status: 500 },
    )
  }
})

export const PATCH = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON.' }, { status: 400 })
    }
    const { id, active } = parsed.data
    if (!id || typeof id !== 'string') {
      return NextResponse.json({ success: false, error: '"id" is required.' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    const updated = await payload.update({
      collection: 'coupons',
      id,
      data: { active: Boolean(active) },
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, id: String(updated.id), active: Boolean(updated.active) })
  } catch (error: any) {
    console.error('API Error [PATCH /api/v1/manage/coupons]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to update coupon.' },
      { status: 500 },
    )
  }
})

export const DELETE = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) {
      return NextResponse.json({ success: false, error: '"id" is required.' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    await payload.delete({
      collection: 'coupons',
      id,
      overrideAccess: true,
    })

    return NextResponse.json({ success: true, deletedId: id })
  } catch (error: any) {
    console.error('API Error [DELETE /api/v1/manage/coupons]:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to delete coupon.' },
      { status: 500 },
    )
  }
})
