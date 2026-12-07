import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { checkUserEnrollment } from '@/utils/enrollment'
import { extractCloudinarySecureUrl } from '@/utils/cloudinary'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'

function resolveCourseThumb(course: any): string {
  const thumbObj = typeof course?.thumbnail === 'object' && course?.thumbnail ? course.thumbnail : null
  const rawUrl =
    (typeof course?.thumbnailUrl === 'string' && course.thumbnailUrl.startsWith('http')
      ? course.thumbnailUrl
      : null) ||
    extractCloudinarySecureUrl(course?.thumbnail) ||
    thumbObj?.cloudinary?.secure_url ||
    thumbObj?.externalUrl ||
    (typeof course?.thumbnail === 'string' && course.thumbnail.startsWith('http')
      ? course.thumbnail
      : null) ||
    (typeof thumbObj?.url === 'string' && !thumbObj.url.startsWith('/api/media/file/')
      ? thumbObj.url
      : null) ||
    course?.thumbnailUrl ||
    thumbObj?.url ||
    ''
  return rawUrl === '/images/course-placeholder.jpg' ? '' : rawUrl
}

function generateFbVerificationCode(userId: string, courseId: string): string {
  const secret = process.env.PAYLOAD_SECRET || process.env.BETTER_AUTH_SECRET || 'utm-waitroom-fb-code'
  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${userId}:${courseId}`)
    .digest('hex')
  const num = (parseInt(digest.slice(0, 8), 16) % 900000) + 100000
  return `UTM-${num}`
}

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const rawSlug = (searchParams.get('slug') || '').trim()
    let slug = rawSlug
    try {
      slug = decodeURIComponent(rawSlug)
    } catch {
      slug = rawSlug
    }
    if (!slug) {
      return NextResponse.json({ success: false, error: 'Course slug is required.' }, { status: 400 })
    }

    const courseRes = await payload.find({
      collection: 'products',
      where: { slug: { in: Array.from(new Set([rawSlug, slug])) } },
      limit: 1,
      depth: 2,
      overrideAccess: true,
    })

    const course = courseRes.docs[0] as any
    if (!course) {
      return NextResponse.json({ success: false, error: 'Course not found.' }, { status: 404 })
    }

    const isAdmin = (session.user as { role?: string }).role === 'admin'
    const isEnrolled = isAdmin || (await checkUserEnrollment(payload, session.user.id, String(course.id)))

    if (!isEnrolled) {
      return NextResponse.json({ success: false, error: 'আপনি এই কোর্সে এনরোল্ড নন।' }, { status: 403 })
    }

    const requestsRes = await payload.find({
      collection: 'waitroom-requests' as any,
      where: {
        and: [
          { student: { equals: session.user.id } },
          { course: { equals: course.id } },
        ],
      },
      sort: '-updatedAt',
      limit: 10,
      overrideAccess: true,
    })

    const fbReq = (requestsRes.docs as any[]).find((r) => r.requestType === 'facebook_group') || null
    const addrReq = (requestsRes.docs as any[]).find((r) => r.requestType === 'delivery_address') || null

    const archiveCourses = Array.isArray(course.archiveCourses)
      ? course.archiveCourses
          .filter((a: any) => a && typeof a === 'object')
          .map((a: any) => ({
            id: String(a.id),
            title: String(a.title || 'আর্কাইভ কোর্স'),
            slug: String(a.slug || ''),
            thumbnailUrl: resolveCourseThumb(a),
          }))
      : []

    const fbVerificationCode =
      fbReq?.verificationCode || generateFbVerificationCode(String(session.user.id), String(course.id))

    return NextResponse.json({
      success: true,
      fbVerificationCode,
      course: {
        id: String(course.id),
        title: String(course.title || ''),
        slug: String(course.slug || ''),
        thumbnailUrl: resolveCourseThumb(course),
        facebookGroupUrl: course.facebookGroupUrl || '',
        waitroomNotice: course.waitroomNotice || '',
        archiveCourses,
      },
      facebookRequest: fbReq
        ? {
            id: String(fbReq.id),
            facebookName: fbReq.facebookName || '',
            verificationCode: fbReq.verificationCode || fbVerificationCode,
            status: fbReq.status || 'pending',
          }
        : null,
      deliveryAddress: addrReq
        ? {
            id: String(addrReq.id),
            division: addrReq.division || '',
            district: addrReq.district || '',
            upazila: addrReq.upazila || '',
            unionOrArea: addrReq.unionOrArea || '',
            postOffice: addrReq.postOffice || '',
            houseRoad: addrReq.houseRoad || '',
            landmark: addrReq.landmark || '',
            fullAddress: addrReq.fullAddress || '',
            phone: addrReq.phone || '',
            altPhone: addrReq.altPhone || '',
          }
        : null,
    })
  } catch (error: any) {
    console.error('GET /api/user/course-waitroom error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'তথ্য লোড করা যায়নি।' },
      { status: 500 },
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON' }, { status: 400 })
    }

    const { courseId, requestType } = parsed.data
    if (!courseId || (requestType !== 'facebook_group' && requestType !== 'delivery_address')) {
      return NextResponse.json({ success: false, error: 'সঠিক তথ্য দিন।' }, { status: 400 })
    }

    const isAdmin = (session.user as { role?: string }).role === 'admin'
    const isEnrolled = isAdmin || (await checkUserEnrollment(payload, session.user.id, String(courseId)))
    if (!isEnrolled) {
      return NextResponse.json({ success: false, error: 'আপনি এই কোর্সে এনরোল্ড নন।' }, { status: 403 })
    }

    const existing = await payload.find({
      collection: 'waitroom-requests' as any,
      where: {
        and: [
          { student: { equals: session.user.id } },
          { course: { equals: courseId } },
          { requestType: { equals: requestType } },
        ],
      },
      limit: 1,
      overrideAccess: true,
    })

    let updateFields: Record<string, any>
    if (requestType === 'facebook_group') {
      const fbVerificationCode = generateFbVerificationCode(String(session.user.id), String(courseId))
      updateFields = {
        facebookName: String(parsed.data.facebookName || '').trim().slice(0, 120),
        verificationCode: fbVerificationCode,
        status: 'pending',
      }
      if (!updateFields.facebookName) {
        return NextResponse.json({ success: false, error: 'আপনার ফেসবুক আইডির নাম দিন।' }, { status: 400 })
      }
    } else {
      const division = String(parsed.data.division || '').trim().slice(0, 80)
      const district = String(parsed.data.district || '').trim().slice(0, 80)
      const upazila = String(parsed.data.upazila || '').trim().slice(0, 80)
      const unionOrArea = String(parsed.data.unionOrArea || '').trim().slice(0, 120)
      const postOffice = String(parsed.data.postOffice || '').trim().slice(0, 120)
      const houseRoad = String(parsed.data.houseRoad || '').trim().slice(0, 220)
      const landmark = String(parsed.data.landmark || '').trim().slice(0, 180)
      const phone = String(parsed.data.phone || '').trim().slice(0, 30)
      const altPhone = String(parsed.data.altPhone || '').trim().slice(0, 30)
      const extraFullAddress = String(parsed.data.fullAddress || '').trim().slice(0, 300)

      if (!division || !district || !upazila || !houseRoad || !phone) {
        return NextResponse.json(
          { success: false, error: 'বিভাগ, জেলা, উপজেলা, বাড়ি/গ্রাম/রোড ও মোবাইল নম্বর আবশ্যক।' },
          { status: 400 },
        )
      }

      const composedFullAddress = [
        houseRoad,
        unionOrArea ? `এলাকা/ইউনিয়ন: ${unionOrArea}` : '',
        postOffice ? `ডাকঘর: ${postOffice}` : '',
        landmark ? `ল্যান্ডমার্ক: ${landmark}` : '',
        extraFullAddress,
      ]
        .filter(Boolean)
        .join(', ')

      updateFields = {
        division,
        district,
        upazila,
        unionOrArea,
        postOffice,
        houseRoad,
        landmark,
        fullAddress: composedFullAddress,
        phone,
        altPhone,
        status: 'pending',
      }
    }

    if (existing.docs[0]) {
      await payload.update({
        collection: 'waitroom-requests' as any,
        id: existing.docs[0].id,
        data: updateFields,
        overrideAccess: true,
      })
    } else {
      await payload.create({
        collection: 'waitroom-requests' as any,
        data: {
          student: session.user.id,
          course: courseId,
          requestType,
          ...updateFields,
        },
        overrideAccess: true,
      })
    }

    return NextResponse.json({
      success: true,
      verificationCode: updateFields.verificationCode,
      message:
        requestType === 'facebook_group'
          ? 'ফেসবুক গ্রুপ জয়েন রিকোয়েস্ট ও কোড সফলভাবে জমা হয়েছে!'
          : 'মেটেরিয়াল ডেলিভারি ঠিকানা সফলভাবে সংরক্ষিত হয়েছে!',
    })
  } catch (error: any) {
    console.error('POST /api/user/course-waitroom error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'তথ্য সেভ করা যায়নি।' },
      { status: 500 },
    )
  }
}
