import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

export const GET = requireAdminOrApiKey(async (_req: NextRequest) => {
  try {
    const payload = await getPayload({ config })
    const res = await payload.find({
      collection: 'waitroom-requests' as any,
      sort: '-updatedAt',
      limit: 200,
      depth: 1,
      overrideAccess: true,
    })

    const items = (res.docs as any[]).map((r) => {
      const student = typeof r.student === 'object' && r.student ? r.student : null
      const course = typeof r.course === 'object' && r.course ? r.course : null
      return {
        id: String(r.id),
        requestType: r.requestType,
        studentName: student?.name || 'শিক্ষার্থী',
        studentEmail: student?.email || '',
        studentPhone: r.phone || student?.phone || '',
        courseTitle: course?.title || 'কোর্স',
        facebookName: r.facebookName || '',
        facebookProfileUrl: r.facebookProfileUrl || '',
        verificationCode: r.verificationCode || '',
        division: r.division || '',
        district: r.district || '',
        upazila: r.upazila || '',
        unionOrArea: r.unionOrArea || '',
        postOffice: r.postOffice || '',
        houseRoad: r.houseRoad || '',
        landmark: r.landmark || '',
        fullAddress: r.fullAddress || '',
        altPhone: r.altPhone || '',
        status: r.status || 'pending',
        updatedAt: r.updatedAt,
      }
    })

    return NextResponse.json({ success: true, items })
  } catch (error: any) {
    console.error('GET /api/v1/manage/waitroom error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'ওয়েটরুম তথ্য লোড করা যায়নি।' },
      { status: 500 },
    )
  }
})

export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON' }, { status: 400 })
    }

    const { id, status } = parsed.data
    if (!id || (status !== 'approved' && status !== 'rejected')) {
      return NextResponse.json({ success: false, error: 'id এবং status আবশ্যক।' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    await payload.update({
      collection: 'waitroom-requests' as any,
      id: String(id),
      data: { status },
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      message: status === 'approved' ? 'রিকোয়েস্ট অনুমোদিত হয়েছে!' : 'রিকোয়েস্ট বাতিল করা হয়েছে।',
    })
  } catch (error: any) {
    console.error('POST /api/v1/manage/waitroom error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'আপডেট করা যায়নি।' },
      { status: 500 },
    )
  }
})
