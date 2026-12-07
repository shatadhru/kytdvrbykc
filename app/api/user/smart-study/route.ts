import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'
import { createEnrollmentsForOrder } from '@/utils/enrollment'

export const dynamic = 'force-dynamic'

function parseDateSafe(str?: string | null): Date | null {
  if (!str || typeof str !== 'string') return null
  const m = str.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T09:00:00+06:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

interface ScheduledLesson {
  id: string
  title: string
  subjectName: string
  moduleName: string
  courseId: string
  courseTitle: string
  courseSlug: string
  priorityScore: number
  priorityLabel: 'উচ্চ' | 'মধ্যম' | 'সাধারণ'
  duration: string
}

export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const userId = String(session.user.id)

    // Parallel single-pass fetch: siteSettings, user plan, and active enrollments
    const [siteSettings, planRes, enrollmentsRes] = await Promise.all([
      payload.findGlobal({ slug: 'site-settings', overrideAccess: true }).catch(() => null),
      payload.find({
        collection: 'smart-study-plans' as any,
        where: { student: { equals: userId } },
        limit: 1,
        overrideAccess: true,
      }),
      payload.find({
        collection: 'enrollments' as any,
        where: {
          and: [
            { student: { equals: userId } },
            { status: { equals: 'active' } },
          ],
        },
        depth: 2,
        limit: 30,
        sort: '-enrolledAt',
        overrideAccess: true,
      }),
    ])

    const adminCfg = (siteSettings as any)?.smartStudy || {}
    if (adminCfg.enabled === false) {
      return NextResponse.json({
        success: true,
        enabled: false,
        message: 'স্মার্ট স্টাডি সাময়িকভাবে বন্ধ রাখা হয়েছে।',
      })
    }

    const userPlan = (planRes.docs[0] as any) || null
    const defaultExamDate = adminCfg.defaultExamDate || '2027-02-15'
    const examDateStr = userPlan?.examDate || defaultExamDate
    const examLabel = userPlan?.examLabel || adminCfg.defaultExamLabel || 'SSC 2027 সম্ভাব্য বোর্ড পরীক্ষা'
    const dailyTarget = Math.min(12, Math.max(1, Number(userPlan?.dailyTargetLessons || adminCfg.defaultDailyTarget || 2)))
    const prioritySubject = String(userPlan?.prioritySubject || '').trim()

    // Build priority map from admin priorityOrder (O(1) lookup)
    const adminPriorityList = String(adminCfg.priorityOrder || 'গণিত, উচ্চতর গণিত, পদার্থবিজ্ঞান, রসায়ন')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const priorityWeightMap = new Map<string, number>()
    adminPriorityList.forEach((subj, idx) => {
      priorityWeightMap.set(subj.toLowerCase(), Math.max(1, 50 - idx * 10))
    })

    // Fallback sync if user has paid orders but enrollments not yet created
    let effectiveEnrollments = enrollmentsRes.docs as any[]
    if (effectiveEnrollments.length === 0) {
      const ordersRes = await payload
        .find({
          collection: 'orders',
          where: {
            and: [
              { customer: { equals: userId } },
              { paymentStatus: { equals: 'paid' } },
            ],
          },
          depth: 2,
          limit: 30,
          overrideAccess: true,
        })
        .catch(() => ({ docs: [] }))

      if (ordersRes.docs.length > 0) {
        for (const order of ordersRes.docs) {
          await createEnrollmentsForOrder(payload, order)
        }
        const recheck = await payload
          .find({
            collection: 'enrollments' as any,
            where: {
              and: [
                { student: { equals: userId } },
                { status: { equals: 'active' } },
              ],
            },
            depth: 2,
            limit: 30,
            sort: '-enrolledAt',
            overrideAccess: true,
          })
          .catch(() => ({ docs: [] }))
        effectiveEnrollments = recheck.docs as any[]
      }
    }

    // Collect enrolled courses & completed lessons in O(N)
    const seenCourses = new Set<string>()
    const seenLessons = new Set<string>()
    const completedSet = new Set<string>()
    let totalLessons = 0
    const pendingLessons: ScheduledLesson[] = []
    const enrolledCoursesSummary: Array<{ id: string; title: string; slug: string; total: number; completed: number }> = []

    for (const enr of effectiveEnrollments) {
      let c = typeof enr.course === 'object' && enr.course ? enr.course : null
      const cid = c?.id || (typeof enr.course === 'string' ? enr.course : null)
      if (!cid || seenCourses.has(String(cid))) continue

      if (!c || (!Array.isArray(c.lessons) && !Array.isArray(c.subjects))) {
        c = await payload
          .findByID({ collection: 'products', id: String(cid), depth: 2, overrideAccess: true })
          .catch(() => null)
      }
      if (!c?.id) continue
      seenCourses.add(String(c.id))

      const enrCompleted = Array.isArray(enr.completedLessons) ? enr.completedLessons : []
      for (const lid of enrCompleted) completedSet.add(String(lid))

      // Extract lessons from BOTH subjects AND flat lessons array
      const courseLessons: any[] = []
      const subjectFallbackMap = new Map<string, string>()
      if (Array.isArray(c.subjects)) {
        for (const sub of c.subjects) {
          if (sub?.subjectSlug && sub?.subjectName) {
            subjectFallbackMap.set(String(sub.subjectSlug), String(sub.subjectName))
          }
          if (Array.isArray(sub?.lessons)) {
            for (const l of sub.lessons) {
              courseLessons.push({
                ...l,
                subjectName: l?.subjectName || sub?.subjectName || 'সাধারণ',
              })
            }
          }
        }
      }
      if (Array.isArray(c.lessons)) {
        for (const l of c.lessons) {
          courseLessons.push({
            ...l,
            subjectName:
              l?.subjectName ||
              (l?.subjectSlug ? subjectFallbackMap.get(String(l.subjectSlug)) : undefined) ||
              'সাধারণ',
          })
        }
      }

      let courseTotal = 0
      let courseCompleted = 0
      for (let i = 0; i < courseLessons.length; i++) {
        const l = courseLessons[i]
        const lid = String(l?.id || `${c.id}-${i}`)
        if (seenLessons.has(lid)) continue
        seenLessons.add(lid)
        courseTotal++
        totalLessons++

        if (completedSet.has(lid)) {
          courseCompleted++
          continue
        }

        const subjName = String(l?.subjectName || 'সাধারণ')
        const subjLower = subjName.toLowerCase()
        let score = 10
        if (prioritySubject && subjLower.includes(prioritySubject.toLowerCase())) {
          score += 100
        }
        for (const [key, w] of priorityWeightMap.entries()) {
          if (subjLower.includes(key)) {
            score += w
            break
          }
        }
        // Earlier foundational lessons get a slight priority boost
        score += Math.max(0, 20 - Math.floor(i / 3))

        pendingLessons.push({
          id: lid,
          title: String(l?.lessonTitle || l?.title || `ক্লাস ${i + 1}`),
          subjectName: subjName,
          moduleName: String(l?.moduleName || ''),
          courseId: String(c.id),
          courseTitle: String(c.title || 'কোর্স'),
          courseSlug: String(c.slug || ''),
          priorityScore: score,
          priorityLabel: score >= 80 ? 'উচ্চ' : score >= 40 ? 'মধ্যম' : 'সাধারণ',
          duration: String(l?.duration || '45m'),
        })
      }

      enrolledCoursesSummary.push({
        id: String(c.id),
        title: String(c.title || 'কোর্স'),
        slug: String(c.slug || ''),
        total: courseTotal,
        completed: courseCompleted,
      })
    }

    // Sort pending lessons by priorityScore desc (O(N log N))
    pendingLessons.sort((a, b) => b.priorityScore - a.priorityScore)

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const parsedExam = parseDateSafe(examDateStr) || new Date(today.getTime() + 90 * 86400000)
    const diffMs = parsedExam.getTime() - today.getTime()
    const daysRemaining = Math.max(1, Math.ceil(diffMs / 86400000))
    const remainingCount = pendingLessons.length
    const completedCount = totalLessons - remainingCount
    const recommendedPerDay = remainingCount > 0 ? Math.max(1, Math.ceil(remainingCount / daysRemaining)) : 0
    const effectivePerDay = Math.max(dailyTarget, recommendedPerDay)

    // Schedule up to 60 days ahead cleanly in O(N) so response payload is light and instant
    const scheduleDaysCount = Math.min(60, daysRemaining)
    const calendarDays: Array<{
      date: string
      isToday: boolean
      lessons: ScheduledLesson[]
    }> = []

    let cursor = 0
    for (let d = 0; d < scheduleDaysCount && cursor < pendingLessons.length; d++) {
      const dayDate = new Date(today.getTime() + d * 86400000)
      const slice = pendingLessons.slice(cursor, cursor + effectivePerDay)
      cursor += slice.length
      calendarDays.push({
        date: toIsoDate(dayDate),
        isToday: d === 0,
        lessons: slice,
      })
    }

    const estimatedFinishDays = effectivePerDay > 0 ? Math.ceil(remainingCount / effectivePerDay) : 0
    const estimatedFinishDate = toIsoDate(new Date(today.getTime() + estimatedFinishDays * 86400000))

    return NextResponse.json({
      success: true,
      enabled: true,
      plan: {
        examDate: examDateStr,
        examLabel,
        dailyTargetLessons: dailyTarget,
        prioritySubject,
      },
      adminDefaults: {
        defaultExamDate,
        defaultExamLabel: adminCfg.defaultExamLabel || 'SSC 2027 সম্ভাব্য বোর্ড পরীক্ষা',
        priorityOrder: adminCfg.priorityOrder || '',
        studyTip: adminCfg.studyTip || '',
      },
      stats: {
        totalLessons,
        completedCount,
        remainingCount,
        daysRemaining,
        recommendedPerDay,
        effectivePerDay,
        estimatedFinishDate,
      },
      enrolledCourses: enrolledCoursesSummary,
      calendarDays,
    })
  } catch (error: any) {
    console.error('GET /api/user/smart-study error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'স্মার্ট স্টাডি প্ল্যান লোড করা যায়নি।' },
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

    const examDate = String(parsed.data.examDate || '').trim()
    if (!parseDateSafe(examDate)) {
      return NextResponse.json({ success: false, error: 'সঠিক পরীক্ষার তারিখ (YYYY-MM-DD) দিন।' }, { status: 400 })
    }

    const examLabel = String(parsed.data.examLabel || 'সম্ভাব্য পরীক্ষা').trim().slice(0, 120)
    const dailyTargetLessons = Math.min(12, Math.max(1, Math.round(Number(parsed.data.dailyTargetLessons || 2))))
    const prioritySubject = String(parsed.data.prioritySubject || '').trim().slice(0, 80)

    const existing = await payload.find({
      collection: 'smart-study-plans' as any,
      where: { student: { equals: session.user.id } },
      limit: 1,
      overrideAccess: true,
    })

    if (existing.docs[0]) {
      await payload.update({
        collection: 'smart-study-plans' as any,
        id: existing.docs[0].id,
        data: { examDate, examLabel, dailyTargetLessons, prioritySubject },
        overrideAccess: true,
      })
    } else {
      await payload.create({
        collection: 'smart-study-plans' as any,
        data: {
          student: session.user.id,
          examDate,
          examLabel,
          dailyTargetLessons,
          prioritySubject,
        },
        overrideAccess: true,
      })
    }

    return NextResponse.json({
      success: true,
      message: 'স্মার্ট স্টাডি প্ল্যান ও কাউন্টডাউন আপডেট হয়েছে!',
    })
  } catch (error: any) {
    console.error('POST /api/user/smart-study error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'সেভ করা যায়নি।' },
      { status: 500 },
    )
  }
}
