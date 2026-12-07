import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'
import { parseJsonBody } from '@/payload/lib/manageCourseValidation'

export const OPTIONS = handleManageOptions

export const GET = requireAdminOrApiKey(async () => {
  try {
    const payload = await getPayload({ config })
    const [siteSettings, plansRes] = await Promise.all([
      payload.findGlobal({ slug: 'site-settings', overrideAccess: true }),
      payload.count({ collection: 'smart-study-plans' as any, overrideAccess: true }).catch(() => ({ totalDocs: 0 })),
    ])

    const smartStudy = (siteSettings as any)?.smartStudy || {}
    return NextResponse.json({
      success: true,
      settings: {
        enabled: smartStudy.enabled !== false,
        defaultExamLabel: smartStudy.defaultExamLabel || 'SSC 2027 সম্ভাব্য বোর্ড পরীক্ষা',
        defaultExamDate: smartStudy.defaultExamDate || '2027-02-15',
        defaultDailyTarget: Number(smartStudy.defaultDailyTarget || 2),
        priorityOrder: smartStudy.priorityOrder || 'গণিত, উচ্চতর গণিত, পদার্থবিজ্ঞান, রসায়ন',
        studyTip: smartStudy.studyTip || '',
      },
      totalPlans: plansRes.totalDocs || 0,
    })
  } catch (error: any) {
    console.error('GET /api/v1/manage/smart-study error:', error)
    return NextResponse.json({ success: false, error: error?.message || 'Failed to load settings' }, { status: 500 })
  }
})

export const POST = requireAdminOrApiKey(async (req: NextRequest) => {
  try {
    const parsed = await parseJsonBody(req)
    if (parsed.error || !parsed.data) {
      return NextResponse.json({ success: false, error: parsed.error || 'Invalid JSON' }, { status: 400 })
    }

    const payload = await getPayload({ config })
    const d = parsed.data

    const defaultExamDate = String(d.defaultExamDate || '2027-02-15').trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(defaultExamDate)) {
      return NextResponse.json({ success: false, error: 'সঠিক তারিখ দিন (YYYY-MM-DD)।' }, { status: 400 })
    }

    await payload.updateGlobal({
      slug: 'site-settings',
      data: {
        smartStudy: {
          enabled: d.enabled !== false,
          defaultExamLabel: String(d.defaultExamLabel || 'SSC 2027 সম্ভাব্য বোর্ড পরীক্ষা').trim().slice(0, 120),
          defaultExamDate,
          defaultDailyTarget: Math.min(12, Math.max(1, Math.round(Number(d.defaultDailyTarget || 2)))),
          priorityOrder: String(d.priorityOrder || '').trim().slice(0, 300),
          studyTip: String(d.studyTip || '').trim().slice(0, 500),
        },
      } as any,
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      message: 'স্মার্ট স্টাডি ও অন্যান্য সেটিংস সেভ হয়েছে!',
    })
  } catch (error: any) {
    console.error('POST /api/v1/manage/smart-study error:', error)
    return NextResponse.json({ success: false, error: error?.message || 'সেভ করা যায়নি।' }, { status: 500 })
  }
})
