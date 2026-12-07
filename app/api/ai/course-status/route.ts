import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { getAuthorizedCourseMaterialsStatus } from '@/payload/lib/routines'

export const dynamic = 'force-dynamic'

/**
 * GET /api/ai/course-status?course=<slug|title|id>
 * Safely returns course class names and boolean status (isLectureAdded, isSlideAdded, isNoteAdded).
 * Strictly enforces authentication and active enrollment (only enrolled students can access/chat for that course).
 */
export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json(
        {
          success: false,
          enrolledOnly: true,
          error: 'শুধুমাত্র লগইন করা এবং এনরোল্ড শিক্ষার্থীরাই কোর্সের ক্লাস ও লেকচার/স্লাইড স্ট্যাটাস দেখতে ও চ্যাট করতে পারবে।',
        },
        { status: 401 }
      )
    }

    const isAdmin = (session.user as { role?: string }).role === 'admin'
    const courseQuery = req.nextUrl.searchParams.get('course')

    const status = await getAuthorizedCourseMaterialsStatus(payload, {
      userId: String(session.user.id),
      isAdmin,
      courseQuery,
    })

    if (status.requestedCourseMatchedButNotEnrolled) {
      return NextResponse.json(
        {
          success: false,
          enrolledOnly: true,
          courseTitle: status.requestedCourseTitle,
          error: `শুধুমাত্র এনরোল্ড শিক্ষার্থীরাই "${status.requestedCourseTitle || 'এই কোর্স'}" সম্পর্কে চ্যাট করতে ও ক্লাসের তথ্য দেখতে পারবে।`,
          courses: [],
        },
        { status: 403 }
      )
    }

    return NextResponse.json({
      success: true,
      enrolledOnly: status.enrolledOnlyNotice,
      courses: status.courses,
    })
  } catch (err: any) {
    console.error('GET /api/ai/course-status error:', err)
    return NextResponse.json(
      { success: false, error: 'কোর্স স্ট্যাটাস লোড করা যায়নি।' },
      { status: 500 }
    )
  }
}
