import { NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { requireAdminOrApiKey, handleManageOptions } from '@/lib/apiKeyAuth'

export const OPTIONS = handleManageOptions

/**
 * Admin-only Sales AI Insight endpoint.
 * STRICT PRIVACY: Sends ONLY aggregated course names, sold counts, dates, and revenue.
 * Never sends student names, emails, phones, order IDs, or transaction IDs.
 */
export const POST = requireAdminOrApiKey(async (_req: NextRequest) => {
  try {
    const payload = await getPayload({ config })

    // 1. Fetch paid orders (only fields needed for anonymous aggregation)
    const ordersRes = await payload.find({
      collection: 'orders' as any,
      where: { paymentStatus: { equals: 'paid' } },
      sort: '-createdAt',
      limit: 1000,
      depth: 1,
      overrideAccess: true,
    })

    const courseMap = new Map<string, { courseTitle: string; soldCount: number; revenue: number }>()
    const dailyMap = new Map<string, { date: string; orders: number; revenue: number }>()
    let totalRevenue = 0

    for (const o of ordersRes.docs as any[]) {
      const amount = Number(o.amount || 0)
      totalRevenue += amount

      const dateKey = o.createdAt ? new Date(o.createdAt).toISOString().slice(0, 10) : 'unknown'
      const dEntry = dailyMap.get(dateKey) || { date: dateKey, orders: 0, revenue: 0 }
      dEntry.orders += 1
      dEntry.revenue += amount
      dailyMap.set(dateKey, dEntry)

      if (Array.isArray(o.items)) {
        for (const item of o.items) {
          const courseTitle =
            typeof item?.product === 'object' && item.product?.title
              ? String(item.product.title)
              : 'অন্যান্য কোর্স'
          const qty = Number(item?.quantity || 1)
          const cEntry = courseMap.get(courseTitle) || {
            courseTitle,
            soldCount: 0,
            revenue: 0,
          }
          cEntry.soldCount += qty
          cEntry.revenue += amount
          courseMap.set(courseTitle, cEntry)
        }
      }
    }

    const courseSummary = Array.from(courseMap.values())
      .sort((a, b) => b.soldCount - a.soldCount)
      .slice(0, 25)

    const dailySummary = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30)

    // 2. Load Gemini API keys from ai-settings global (geminiKeys) or env
    const rawKeys: string[] = []
    let configuredModel = 'gemini-flash-lite-latest'
    try {
      const aiSettings = (await payload.findGlobal({
        slug: 'ai-settings' as any,
        overrideAccess: true,
      })) as any
      if (aiSettings?.model) configuredModel = aiSettings.model
      if (Array.isArray(aiSettings?.geminiKeys)) {
        for (const k of aiSettings.geminiKeys) {
          const val = typeof k === 'object' && k ? k.key : k
          if (typeof val === 'string' && val.trim().length > 10) {
            rawKeys.push(val.trim())
          }
        }
      }
    } catch {
      // fallback to env
    }
    if (process.env.GEMINI_API_KEY) rawKeys.push(process.env.GEMINI_API_KEY.trim())
    if (process.env.GOOGLE_API_KEY) rawKeys.push(process.env.GOOGLE_API_KEY.trim())
    if (process.env.GEMINI_API_KEYS) {
      process.env.GEMINI_API_KEYS.split(',').forEach((k) => {
        if (k.trim()) rawKeys.push(k.trim())
      })
    }
    const apiKeys = Array.from(new Set(rawKeys))

    if (apiKeys.length === 0) {
      return NextResponse.json({
        success: true,
        insight: `মোট সফল অর্ডার: ${ordersRes.docs.length}টি, মোট আয়: ৳${totalRevenue.toLocaleString('en-IN')}।\n\n(AI বিশ্লেষণের জন্য অ্যাডমিন সেটিংসে Gemini API Key যুক্ত করুন।)`,
      })
    }

    const anonymousPayload = {
      totalPaidOrders: ordersRes.docs.length,
      totalRevenueBDT: totalRevenue,
      courseSales: courseSummary,
      dailySalesLast30Days: dailySummary,
    }

    const prompt = `তুমি একজন এডটেক বিজনেস অ্যানালিস্ট। নিচে শুধুমাত্র কোর্সের নাম, বিক্রয়ের সংখ্যা এবং তারিখভিত্তিক বিক্রয়ের তথ্য দেওয়া হলো (কোনো ব্যক্তিগত তথ্য নেই)।

ডেটা:
${JSON.stringify(anonymousPayload)}

সংক্ষেপে ও প্রফেশনাল বাংলায় ৩টি পয়েন্টে বিশ্লেষণ দাও:
1. বিক্রয়ের ট্রেন্ড (কেন বিক্রি বেড়েছে বা কমেছে)
2. কোন কোর্সগুলোর চাহিদা সবচেয়ে বেশি ও কোনগুলোর দিকে নজর দেওয়া উচিত
3. বিক্রি বাড়ানোর জন্য এখনই কী কী পদক্ষেপ নেওয়া উচিত (২-৩টি বাস্তবসম্মত পরামর্শ)`

    const modelsToTry = Array.from(
      new Set([
        configuredModel,
        'gemini-flash-lite-latest',
        'gemini-3.5-flash-lite',
        'gemini-3-flash-preview',
        'gemini-3.5-flash',
        'gemini-2.0-flash',
      ].filter(Boolean)),
    )

    let insightText = ''
    for (const key of apiKeys) {
      for (const modelName of modelsToTry) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(key)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
              }),
              signal: AbortSignal.timeout(25000),
            },
          )
          if (!res.ok) continue
          const json = await res.json()
          const text = json?.candidates?.[0]?.content?.parts?.[0]?.text
          if (text && typeof text === 'string') {
            insightText = text.trim()
            break
          }
        } catch {
          continue
        }
      }
      if (insightText) break
    }

    if (!insightText) {
      insightText = `মোট সফল অর্ডার: ${ordersRes.docs.length}টি (৳${totalRevenue.toLocaleString('en-IN')})। এই মুহূর্তে AI মডেল ব্যস্ত আছে, কিছুক্ষণ পর আবার চেষ্টা করুন।`
    }

    return NextResponse.json({
      success: true,
      insight: insightText,
      stats: {
        totalPaidOrders: ordersRes.docs.length,
        totalRevenue,
        courseCount: courseSummary.length,
      },
    })
  } catch (error: any) {
    console.error('POST /api/admin/analytics/ai-insight error:', error)
    return NextResponse.json(
      { success: false, error: error?.message || 'AI বিশ্লেষণ তৈরি করা যায়নি।' },
      { status: 500 },
    )
  }
})
