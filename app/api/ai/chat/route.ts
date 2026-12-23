import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import cache from '@/payload/lib/cache'
import { sendAuthorSmsDigest } from '@/lib/smsDigest'
import {
  getAuthorizedCourseMaterialsStatus,
  getRoutinesForCourseIds,
  getStudentEnrolledCourses,
  CLASS_TYPE_LABELS,
  formatBanglaDate,
} from '@/payload/lib/routines'
import {
  generateChatCompletion,
  DailyQuotaExceededError,
  checkNudityContent,
  type AttachmentInput,
  type ChatMessageInput,
} from '../../../../lib/llm'
import {
  DELOWAR_SIR_SYSTEM_PROMPT,
  detectConfusionLevel,
} from '@/lib/ai/delowarSirPrompt'
import { getDelowarStyleAugmentation } from '@/lib/ai/delowarSirStyleBank'
import {
  buildRagContextBlock,
  embedRagQuery,
  RAG_SUBJECT_LABELS,
  retrieveQuestionBank,
  retrieveTextbook,
} from '@/lib/ai/rag'
import { extractMoodTag } from '@/lib/ai/parseReplyTags'

export const dynamic = 'force-dynamic'

// Fallback in-memory catalog cache (10 minutes)
let cachedCatalog: string | null = null
let lastCatalogFetch = 0

async function getLmsCourseCatalogSummary(payload: any): Promise<string> {
  const now = Date.now()
  if (cachedCatalog && now - lastCatalogFetch < 10 * 60 * 1000) {
    return cachedCatalog
  }

  try {
    const productsRes = await payload.find({
      collection: 'products',
      where: { _status: { equals: 'published' } },
      limit: 30,
      depth: 1,
      overrideAccess: true,
    })

    const lines: string[] = []
    for (const doc of productsRes.docs || []) {
      const title = doc.title || 'কোর্স'
      const slug = doc.slug || ''
      const price = doc.priceInBdt || doc.price || 'যোগাযোগ সাপেক্ষে'
      const categories = (doc.categories || [])
        .map((c: any) => (typeof c === 'object' ? c.title : c))
        .filter(Boolean)
        .join(', ')

      const thumbObj = typeof doc.thumbnail === 'object' && doc.thumbnail ? doc.thumbnail : null
      const imageUrl =
        (typeof doc.thumbnail === 'string' && (doc.thumbnail.startsWith('http') || doc.thumbnail.startsWith('/'))
          ? doc.thumbnail
          : null) ||
        doc.thumbnailUrl ||
        thumbObj?.url ||
        thumbObj?.externalUrl ||
        (thumbObj?.filename ? `/api/media/file/${thumbObj.filename}` : '') ||
        ''

      lines.push(`• [কোর্স] ${title} | slug: "${slug}" | image: "${imageUrl}" | ফি: ৳${price} | ক্যাটাগরি: ${categories || 'সাধারণ'}`)
    }

    cachedCatalog = lines.join('\n')
    lastCatalogFetch = now
    return cachedCatalog
  } catch (err: any) {
    console.warn('[AI] Could not fetch course catalog:', err?.message)
    return 'আমাদের প্ল্যাটফর্মে এসএসসি ২০২৭, এসএসসি ২০২৮ ও এইচএসসি ব্যাচের জন্য পদার্থ, রসায়ন, গণিত ও উচ্চতর গণিতের পূর্ণাঙ্গ একাডেমিক ও রিভিশন কোর্স রয়েছে।'
  }
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    return forwarded.split(',')[0].trim()
  }
  const realIp = req.headers.get('x-real-ip')
  if (realIp) return realIp.trim()
  return '127.0.0.1'
}

/**
 * GET /api/ai/chat
 * Returns current status, remaining questions count for today, and support contacts.
 */
export async function GET(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if ((session?.user as { isBanned?: boolean } | undefined)?.isBanned) {
      return NextResponse.json(
        { success: false, error: 'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে।' },
        { status: 403 }
      )
    }

    const aiSettings: any = await payload.findGlobal({
      slug: 'ai-settings',
      depth: 1,
    }).catch(() => null)

    // Non-blocking Redis-gated periodic author SMS digest check (zero slowdown)
    void sendAuthorSmsDigest(payload, { force: false }).catch(() => {})

    const enabled = aiSettings?.enabled !== false
    const botName = aiSettings?.botName || 'Nexa AI'
    const botSubtitle = aiSettings?.botSubtitle || 'ইউনিক টিচিং মেথডের স্মার্ট অ্যাসিস্ট্যান্ট'
    const whatsapp = aiSettings?.whatsappNumber || '8801883961956'
    const technicalWhatsapp = aiSettings?.technicalWhatsapp || whatsapp
    const nonTechnicalWhatsapp = aiSettings?.nonTechnicalWhatsapp || whatsapp
    const missingMaterialWhatsapp = aiSettings?.missingMaterialWhatsapp || '01892935949'
    const messenger = aiSettings?.messengerLink || 'https://m.me/uniqueteachingmethod'
    const limitReachedMessage = aiSettings?.limitReachedMessage || 'মিউ 🐾 আজ তোমার প্রশ্ন করার দৈনিক কোটা শেষ হয়ে গেছে!'

    let isPaidEnrolled = false
    const isAdmin = (session?.user as { role?: string } | undefined)?.role === 'admin'
    let userIdentifier = getClientIp(req)

    if (session?.user?.id) {
      userIdentifier = `user:${session.user.id}`
      const enrollmentsRes = await payload.find({
        collection: 'enrollments' as any,
        where: {
          and: [
            { student: { equals: session.user.id } },
            { status: { equals: 'active' } },
          ],
        },
        limit: 20,
        depth: 1,
        overrideAccess: true,
      }).catch(() => ({ docs: [] }))

      isPaidEnrolled = (enrollmentsRes.docs as any[]).some((enr) => {
        const course = typeof enr.course === 'object' && enr.course ? enr.course : null
        const order = typeof enr.order === 'object' && enr.order ? enr.order : null
        const price = Number(course?.priceInBDT ?? course?.priceInBdt ?? course?.price ?? 0)
        const paid = Number(order?.total ?? order?.amount ?? 0)
        return price > 0 || paid > 0
      })
    }

    const dailyLimit = 20

    const today = new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10)
    const limitKey = `ai:limit:${userIdentifier}:${today}`
    const currentCount = ((await cache.get(limitKey)) as number) || 0
    const remaining = isAdmin ? null : Math.max(0, dailyLimit - currentCount)

    return NextResponse.json({
      success: true,
      enabled,
      botName,
      botSubtitle,
      isAdmin,
      unlimited: isAdmin,
      remaining,
      dailyLimit: isAdmin ? null : dailyLimit,
      isEnrolled: isPaidEnrolled,
      isPaidEnrolled,
      contacts: {
        whatsapp,
        technicalWhatsapp,
        nonTechnicalWhatsapp,
        missingMaterialWhatsapp,
        messenger,
      },
      limitReachedMessage,
    })
  } catch (err: any) {
    console.error('GET /api/ai/chat error:', err)
    return NextResponse.json({
      success: true,
      enabled: true,
      botName: 'Nexa AI',
      remaining: 3,
      dailyLimit: 3,
      isEnrolled: false,
      contacts: {
        whatsapp: '8801883961956',
        messenger: 'https://m.me/uniqueteachingmethod',
      },
    })
  }
}

/**
 * POST /api/ai/chat
 * Handles conversational queries to Nexa AI using rotating Gemini API keys.
 */
export async function POST(req: NextRequest) {
  try {
    const payload = await getPayload({ config })
    const session = await getServerSession(payload, req.headers)

    if ((session?.user as { isBanned?: boolean } | undefined)?.isBanned) {
      return NextResponse.json(
        { success: false, error: 'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে।' },
        { status: 403 }
      )
    }

    const aiSettings: any = await payload.findGlobal({
      slug: 'ai-settings',
      depth: 1,
    }).catch(() => null)

    // Non-blocking Redis-gated periodic author SMS digest check (zero slowdown)
    void sendAuthorSmsDigest(payload, { force: false }).catch(() => {})

    if (aiSettings?.enabled === false) {
      return NextResponse.json(
        { success: false, error: 'Nexa AI সাময়িকভাবে অফলাইনে আছে।' },
        { status: 503 }
      )
    }

    let userMessage = ''
    let history: any[] = []
    let sessionIdInput = ''
    let persistSession = false
    let ragSubject: string | null = null
    let ragChapter: number | null = null
    let surface: 'live_help' | 'dashboard' = 'dashboard'
    let requestedModel: 'auto' | 'auto:fast' =
      process.env.LLM_MODEL?.trim() === 'auto:fast' ? 'auto:fast' : 'auto'
    const attachments: AttachmentInput[] = []

    const contentType = req.headers.get('content-type') || ''
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData()
      userMessage = String(formData.get('message') || '').trim()
      sessionIdInput = String(formData.get('sessionId') || '').trim()
      persistSession = String(formData.get('persistSession') || '') === 'true' || Boolean(sessionIdInput)
      const subjVal = String(formData.get('ragSubject') || '').trim()
      if (subjVal && subjVal !== 'all') ragSubject = subjVal
      const chapVal = String(formData.get('ragChapter') || '').trim()
      if (chapVal && !Number.isNaN(Number(chapVal))) ragChapter = Number(chapVal)
      const rawHistory = formData.get('history')
      if (typeof rawHistory === 'string' && rawHistory.trim()) {
        try {
          const parsedHist = JSON.parse(rawHistory)
          if (Array.isArray(parsedHist)) history = parsedHist
        } catch {
          history = []
        }
      }
      const modeVal = String(formData.get('model') || '').trim()
      if (modeVal === 'auto' || modeVal === 'auto:fast') requestedModel = modeVal
      if (String(formData.get('surface') || '').trim() === 'live_help') surface = 'live_help'

      const uploadedFiles = formData.getAll('files')
      for (const item of uploadedFiles) {
        if (item && typeof item === 'object' && 'arrayBuffer' in item && 'type' in item) {
          const f = item as File
          const mime = (f.type || '').toLowerCase()
          const attType: AttachmentInput['type'] = mime.startsWith('image/')
            ? 'image'
            : mime === 'application/pdf'
            ? 'pdf'
            : 'video'
          attachments.push({
            type: attType,
            mimeType: mime,
            buffer: Buffer.from(await f.arrayBuffer()),
            fileName: f.name,
          })
        }
      }
    } else {
      const body = await req.json().catch(() => ({}))
      userMessage = typeof body.message === 'string' ? body.message.trim() : ''
      sessionIdInput = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
      persistSession = Boolean(body.persistSession) || Boolean(sessionIdInput)
      history = Array.isArray(body.history) ? body.history : []
      if (typeof body.ragSubject === 'string' && body.ragSubject.trim() && body.ragSubject !== 'all') {
        ragSubject = body.ragSubject.trim()
      }
      if (body.ragChapter !== undefined && body.ragChapter !== null && body.ragChapter !== '' && !Number.isNaN(Number(body.ragChapter))) {
        ragChapter = Number(body.ragChapter)
      }
      if (body.model === 'auto' || body.model === 'auto:fast') {
        requestedModel = body.model
      }
      if (body.surface === 'live_help') {
        surface = 'live_help'
      }
    }

    // Enforce prompt length bound & payload safety
    if (userMessage.length > 8000) {
      return NextResponse.json(
        { success: false, error: 'বার্তাটি অত্যন্ত দীর্ঘ। অনুগ্রহ করে সংক্ষিপ্ত করে লিখুন (সর্বোচ্চ ৮০০০ অক্ষর)।' },
        { status: 413 }
      )
    }

    if (!userMessage && attachments.length === 0) {
      return NextResponse.json(
        { success: false, error: 'মেসেজ বা ফাইল দিন।' },
        { status: 400 }
      )
    }
    if (!userMessage && attachments.length > 0) {
      userMessage = 'এই ফাইলটি সহজ ভাষায় ছোট করে বুঝিয়ে দাও।'
    }

    // Mandatory subject & chapter selection for dashboard/app academic chat
    if (persistSession && (!ragSubject || ragChapter === null || ragChapter < 1)) {
      return NextResponse.json(
        {
          success: false,
          code: 'CHAPTER_REQUIRED',
          error: 'চ্যাট শুরু করার আগে অবশ্যই বিষয় (Subject) এবং অধ্যায় (Chapter) নির্বাচন করতে হবে।',
        },
        { status: 400 }
      )
    }

    if (attachments.length > 0 && !session?.user?.id) {
      return NextResponse.json(
        { success: false, error: 'ফাইল আপলোড করে AI ব্যবহার করতে লগইন করুন।' },
        { status: 401 }
      )
    }

    // 1. Resolve User Identity & Safe Context (paid course check)
    let isEnrolled = false
    let isPaidEnrolled = false
    let studentName = 'অতিথি শিক্ষার্থী'
    let studentVillage = ''
    let userIdentifier = getClientIp(req)
    let enrolledCoursesList: string[] = []
    let enrolledCourseIds: string[] = []
    let enrolledRoutinesSummary = ''
    let enrolledMaterialsSummary = ''
    const isAdmin = (session?.user as { role?: string } | undefined)?.role === 'admin'

    if (session?.user?.id) {
      userIdentifier = `user:${session.user.id}`
      studentName = session.user.name || 'শিক্ষার্থী'
      const uAny = session.user as Record<string, any>
      studentVillage = String(
        uAny.village || uAny.gram || uAny.address || uAny.district || uAny.upazila || '',
      ).trim().slice(0, 120)

      const enrollmentsRes = await payload.find({
        collection: 'enrollments' as any,
        where: {
          and: [
            { student: { equals: session.user.id } },
            { status: { equals: 'active' } },
          ],
        },
        limit: 20,
        depth: 2,
        overrideAccess: true,
      }).catch(() => ({ docs: [] }))

      if (enrollmentsRes.docs && enrollmentsRes.docs.length > 0) {
        isEnrolled = true
        for (const en of enrollmentsRes.docs as any[]) {
          const course = typeof en.course === 'object' && en.course ? en.course : null
          const order = typeof en.order === 'object' && en.order ? en.order : null
          const price = Number(course?.priceInBDT ?? course?.priceInBdt ?? course?.price ?? 0)
          const paid = Number(order?.total ?? order?.amount ?? 0)
          if (price > 0 || paid > 0) {
            isPaidEnrolled = true
          }
          if (!course) continue
          if (course.id) enrolledCourseIds.push(String(course.id))
          const cTitle = course.title || 'কোর্স'
          const lessons = (course.lessons || []).map((l: any) => l.lessonTitle || l.title).filter(Boolean)
          const subjects = (course.subjects || []).flatMap((s: any) =>
            (s.lessons || []).map((sl: any) => `${s.subjectName || s.title ? (s.subjectName || s.title) + ': ' : ''}${sl.lessonTitle || sl.title}`)
          ).filter(Boolean)

          const allLessons = [...lessons, ...subjects]
          const lessonSummary = allLessons.length > 0 ? ` (ক্লাসসমূহ: ${allLessons.slice(0, 10).join(', ')})` : ''
          enrolledCoursesList.push(`• ${cTitle}${lessonSummary}`)
        }
      }

      const uniqueEnrolledIds = Array.from(new Set(enrolledCourseIds))
      enrolledCourseIds = uniqueEnrolledIds
      if (uniqueEnrolledIds.length > 0 || isAdmin) {
        const [routinesList, materialsResult] = await Promise.all([
          uniqueEnrolledIds.length > 0
            ? getRoutinesForCourseIds(payload, uniqueEnrolledIds, { onlyActive: true }).catch(() => [])
            : Promise.resolve([]),
          getAuthorizedCourseMaterialsStatus(payload, {
            userId: String(session.user.id),
            isAdmin,
          }).catch(() => null),
        ])

        if (routinesList.length > 0) {
          enrolledRoutinesSummary = routinesList
            .slice(0, 8)
            .map((rt) => {
              const typeLbl = rt.routineType === 'monthly' ? (rt.monthLabel || 'চলতি মাস') : 'স্থায়ী রুটিন'
              const rows = rt.entries
                .slice(0, 20)
                .map(
                  (e) =>
                    `  - ${e.dayBangla}${e.date ? ` (${formatBanglaDate(e.date)})` : ''} | ${e.timeSlot} | ${e.subjectName}${e.topic ? ` — ${e.topic}` : ''} [${CLASS_TYPE_LABELS[e.classType] || 'লাইভ'}]`
                )
                .join('\n')
              return `• [${rt.title} | ${typeLbl} | কোর্স: ${rt.courses.map((c) => c.title).join(', ')}]\n${rows}${rt.notes ? `\n  নির্দেশনা: ${rt.notes}` : ''}`
            })
            .join('\n')
        }

        if (materialsResult?.courses?.length) {
          enrolledMaterialsSummary = materialsResult.courses
            .slice(0, 8)
            .map((mc) => {
              const clsLines = mc.classes
                .slice(0, 25)
                .map(
                  (c) =>
                    `  - ${c.lessonTitle} (${c.subjectName}): lecture=${c.isLectureAdded}, slide=${c.isSlideAdded}, note=${c.isNoteAdded}`
                )
                .join('\n')
              return `• ${mc.courseTitle} (মোট ${mc.totalClasses} ক্লাস):\n${clsLines}`
            })
            .join('\n')
        }
      }
    }

    // 2. Strict Rate Limiting / Quota Check (20 questions/day across ALL chats, unlimited windows)
    const DAILY_IMAGES_LIMIT = Number(aiSettings?.dailyImageUploadLimit ?? 3)
    const NUDITY_BLOCK_HOURS = Number(aiSettings?.nudityBlockHours ?? 5)
    const dailyLimit = !persistSession ? 150 : 20

    if (session?.user?.id && !isAdmin) {
      const uid = String(session.user.id)
      const [userDoc, cachedNudityBlock] = await Promise.all([
        payload.findByID({ collection: 'users', id: uid, depth: 0, overrideAccess: true }).catch(() => null),
        cache.get(`ai:nudity_block:${uid}`),
      ])

      if ((userDoc as any)?.aiBanned || (userDoc as any)?.isBanned) {
        return NextResponse.json(
          {
            success: false,
            aiBlocked: true,
            aiBanned: true,
            error: `অ্যাডমিন তোমাকে Nexa AI ব্যবহার থেকে স্থায়ীভাবে নিষিদ্ধ (Ban) করেছেন।${(userDoc as any)?.aiBlockReason ? ` কারণ: ${(userDoc as any).aiBlockReason}` : ''}`,
          },
          { status: 403 }
        )
      }

      const dbBlockedUntil = (userDoc as any)?.aiBlockedUntil ? new Date((userDoc as any).aiBlockedUntil).getTime() : 0
      const redisBlockedUntil =
        cachedNudityBlock && typeof (cachedNudityBlock as any).blockedUntil === 'string'
          ? new Date((cachedNudityBlock as any).blockedUntil).getTime()
          : 0
      const activeBlockMs = Math.max(dbBlockedUntil, redisBlockedUntil)
      if (activeBlockMs > Date.now()) {
        const minsLeft = Math.max(1, Math.ceil((activeBlockMs - Date.now()) / 60000))
        return NextResponse.json(
          {
            success: false,
            aiBlocked: true,
            blockedUntil: new Date(activeBlockMs).toISOString(),
            error: `অনুপযুক্ত/অশ্লীল কনটেন্টের কারণে তোমাকে সাময়িকভাবে Nexa AI থেকে ব্লক করা হয়েছে (বাকি প্রায় ${minsLeft} মিনিট)।`,
          },
          { status: 403 }
        )
      }

      // Check incoming message for nudity / NSFW BEFORE any quota or LLM API call
      const modResult = checkNudityContent(userMessage)
      if (modResult.flagged) {
        const blockSeconds = Math.max(1, NUDITY_BLOCK_HOURS) * 3600
        const blockedUntilIso = new Date(Date.now() + blockSeconds * 1000).toISOString()
        await Promise.all([
          cache.set(
            `ai:nudity_block:${uid}`,
            { blockedUntil: blockedUntilIso, reason: modResult.reason || 'Nudity detected' },
            blockSeconds
          ).catch(() => {}),
          payload
            .update({
              collection: 'users',
              id: uid,
              data: {
                aiBlockedUntil: blockedUntilIso,
                aiBlockReason: `Auto-blocked ${NUDITY_BLOCK_HOURS}h: Nudity/NSFW prompt`,
              } as any,
              overrideAccess: true,
            })
            .catch(() => {}),
        ])
        return NextResponse.json(
          {
            success: false,
            aiBlocked: true,
            nudityBlocked: true,
            blockedUntil: blockedUntilIso,
            error: `অশ্লীল/নগ্ন (Nudity) কনটেন্ট লেখার কারণে তোমাকে ${NUDITY_BLOCK_HOURS} ঘণ্টার জন্য Nexa AI থেকে ব্লক করা হয়েছে।`,
          },
          { status: 403 }
        )
      }
    }

    const today = new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 10)
    const limitKey = `ai:limit:${userIdentifier}:${today}`
    const currentCount = ((await cache.get(limitKey)) as number) || 0

    const whatsapp = aiSettings?.whatsappNumber || '8801700000000'
    const technicalWhatsapp = aiSettings?.technicalWhatsapp || whatsapp
    const nonTechnicalWhatsapp = aiSettings?.nonTechnicalWhatsapp || whatsapp
    const missingMaterialWhatsapp = aiSettings?.missingMaterialWhatsapp || '01892935949'
    const messenger = aiSettings?.messengerLink || 'https://m.me/uniqueteachingmethod'
    const limitReachedMessage =
      aiSettings?.limitReachedMessage ||
      'আজকের ২০টি প্রশ্নের দৈনিক কোটা শেষ হয়ে গেছে! আগামীকাল (রাত ১২টার পর) আবার নতুন করে প্রশ্ন করতে পারবে।'

    if (!isAdmin && currentCount >= dailyLimit) {
      return NextResponse.json(
        {
          success: false,
          limitReached: true,
          remaining: 0,
          tokensRemaining: 0,
          dailyLimit,
          isAdmin: false,
          unlimited: false,
          isPaidEnrolled,
          reply: limitReachedMessage,
          contacts: {
            whatsapp,
            messenger,
          },
        },
        { status: 429 }
      )
    }

    // 2b. Session-based ChatGPT thread lookup & 5-page / 5-message / 3-image validation
    let activeSessionDoc: any = null
    let dailySessionsUsed = 0
    let imagesUsedToday = 0

    if (session?.user?.id && persistSession) {
      const uid = String(session.user.id)
      const sessionsCacheKey = `ai:sessions:${uid}:${today}`
      const imagesCacheKey = `ai:media:${uid}:${today}:image`

      const [cachedSessCount, cachedImgCount] = await Promise.all([
        cache.get(sessionsCacheKey),
        cache.get(imagesCacheKey),
      ])

      if (typeof cachedSessCount === 'number') {
        dailySessionsUsed = cachedSessCount
      } else {
        const cnt = await payload.count({
          collection: 'ai-chat-sessions' as any,
          where: { and: [{ student: { equals: uid } }, { utcDay: { equals: today } }] },
          overrideAccess: true,
        })
        dailySessionsUsed = cnt.totalDocs || 0
        await cache.set(sessionsCacheKey, dailySessionsUsed, 86400).catch(() => {})
      }

      imagesUsedToday = typeof cachedImgCount === 'number' ? cachedImgCount : 0
      const newImageCount = attachments.filter((a) => a.type === 'image').length
      if (!isAdmin && newImageCount > 0 && imagesUsedToday + newImageCount > DAILY_IMAGES_LIMIT) {
        return NextResponse.json(
          {
            success: false,
            limitReached: true,
            error: `আজকের ছবির সীমা (${DAILY_IMAGES_LIMIT}/${DAILY_IMAGES_LIMIT}) শেষ হয়েছে। আগামীকাল (00:00 UTC) আবার চেষ্টা করুন।`,
          },
          { status: 429 }
        )
      }

      if (sessionIdInput) {
        activeSessionDoc = await payload
          .findByID({
            collection: 'ai-chat-sessions' as any,
            id: sessionIdInput,
            depth: 0,
            overrideAccess: true,
          })
          .catch(() => null)

        if (!activeSessionDoc) {
          return NextResponse.json({ success: false, error: 'চ্যাট সেশন পাওয়া যায়নি।' }, { status: 404 })
        }

        const ownerId =
          typeof activeSessionDoc.student === 'object' && activeSessionDoc.student
            ? activeSessionDoc.student.id
            : activeSessionDoc.student
        if (!isAdmin && String(ownerId) !== uid) {
          return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
        }

        if (Array.isArray(activeSessionDoc.messages) && activeSessionDoc.messages.length > 0) {
          history = activeSessionDoc.messages.slice(-8).map((m: any) => ({
            role: m.role === 'user' ? 'user' : 'model',
            text: String(m.content || ''),
          }))
        }
      }
    }

    const persistChatTurn = async (
      replyText: string,
      providerName: string,
      _modelName: string,
      generatedImageUrl?: string
    ) => {
      if (!session?.user?.id || !persistSession) return null
      const uid = String(session.user.id)
      const nowTime = new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })
      const modelTag =
        providerName === 'primary'
          ? 'primary'
          : providerName === 'cache'
          ? 'primary · cached'
          : 'secondary'
      const newUserMsg = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: userMessage,
        timestamp: nowTime,
        attachmentNames: attachments.map((a) => a.fileName || 'file'),
      }
      const newAssistantMsg = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        content: replyText,
        timestamp: nowTime,
        modelTag,
        ...(generatedImageUrl ? { generatedImageUrl } : {}),
      }

      const prevMsgs = Array.isArray(activeSessionDoc?.messages) ? activeSessionDoc.messages : []
      const nextMsgs = [...prevMsgs, newUserMsg, newAssistantMsg]
      const nextCount = Number(activeSessionDoc?.userMessageCount || 0) + 1
      const locked = false
      const titleText =
        activeSessionDoc?.title ||
        userMessage.replace(/\s+/g, ' ').slice(0, 48) ||
        'নতুন আলোচনা'

      let savedDoc: any
      let nextSessionsUsed = dailySessionsUsed
      if (activeSessionDoc?.id) {
        savedDoc = await payload.update({
          collection: 'ai-chat-sessions' as any,
          id: activeSessionDoc.id,
          data: {
            userMessageCount: nextCount,
            isLocked: locked,
            messages: nextMsgs,
          },
          overrideAccess: true,
        })
      } else {
        savedDoc = await payload.create({
          collection: 'ai-chat-sessions' as any,
          data: {
            student: uid,
            title: titleText,
            utcDay: today,
            userMessageCount: nextCount,
            isLocked: locked,
            messages: nextMsgs,
          },
          overrideAccess: true,
        })
        nextSessionsUsed = dailySessionsUsed + 1
        await cache.set(`ai:sessions:${uid}:${today}`, nextSessionsUsed, 86400).catch(() => {})
      }

      const addedImages = attachments.filter((a) => a.type === 'image').length
      let nextImagesUsed = imagesUsedToday
      if (!isAdmin && addedImages > 0) {
        nextImagesUsed = imagesUsedToday + addedImages
        await cache.set(`ai:media:${uid}:${today}:image`, nextImagesUsed, 86400).catch(() => {})
      }

      return {
        sessionId: String(savedDoc.id),
        sessionTitle: String(savedDoc.title || titleText),
        userMessageCount: nextCount,
        maxMessagesPerChat: null,
        isLocked: false,
        dailySessionsUsed: nextSessionsUsed,
        dailySessionsLimit: null,
        dailySessionsRemaining: null,
        imagesRemaining: isAdmin ? null : Math.max(0, DAILY_IMAGES_LIMIT - nextImagesUsed),
        imagesLimit: isAdmin ? null : DAILY_IMAGES_LIMIT,
      }
    }

    // 3. Build System Prompt — Strict Live Chat Help Bubble vs Full Delowar Sir Academic Tutor
    const customInst =
      typeof aiSettings?.customInstruction === 'string' && aiSettings.customInstruction.trim()
        ? `\n\nঅ্যাডমিন নির্দেশনা:\n${aiSettings.customInstruction.trim()}`
        : ''
    const catalogSummary = await getLmsCourseCatalogSummary(payload)
    const enrolledSection =
      enrolledCoursesList.length > 0
        ? `\nশিক্ষার্থীর এনরোল করা কোর্স:\n${enrolledCoursesList.join('\n')}`
        : '\nশিক্ষার্থী এখনো কোনো কোর্সে এনরোল করেনি।'

    let fullSystemInstruction = ''
    let confusionState = { level: 0, isConfusedNow: false, promptHint: '' }

    if (surface === 'live_help') {
      // STRICT LIVE CHAT HELP BUBBLE SCOPE: ONLY { name, village/gram, enrolled course names }
      const safeProfileLines = [
        `- নাম: ${studentName}`,
        `- গ্রাম/ঠিকানা: ${studentVillage || 'উল্লেখ করা নেই'}`,
        `- এনরোল করা কোর্স: ${enrolledCoursesList.length > 0 ? enrolledCoursesList.join(', ') : 'কোনো কোর্সে এনরোল নেই'}`,
      ].join('\n')

      fullSystemInstruction = `তুমি "UTM Live Help" — ইউনিক টিচিং মেথডের (delowarsir.io) দ্রুত, মার্জিত ও নিরাপদ লাইভ হেল্প অ্যাসিস্ট্যান্ট।

### কঠোর নিরাপত্তা ও প্রাইভেসি নিয়ম (অবশ্যই মানবে):
1. তুমি শুধুমাত্র ব্যবহারকারীর নিচের ৩টি সাধারণ তথ্য জানো: নাম, গ্রাম/ঠিকানা এবং এনরোল করা কোর্সের নাম।
2. ব্যবহারকারীর ফোন নম্বর, ইমেইল, পাসওয়ার্ড, পেমেন্ট ট্রানজেকশন, অর্ডার আইডি বা কোনো গোপন তথ্য কখনো চাইবে না, অনুমান করবে না বা প্রকাশ করবে না।
3. তোমার কাজ শুধু: কোর্স পরিচিতি দেওয়া, ভর্তি হওয়ার নিয়ম জানানো, সাধারণ সাপোর্ট দেওয়া এবং প্রয়োজনে হোয়াটসঅ্যাপ সাপোর্টের জন্য উত্তরের শেষে [WHATSAPP_HELP] ট্যাগ দেওয়া।
4. যদি ব্যবহারকারী অধ্যায়ভিত্তিক পড়াশোনা, বিস্তারিত সৃজনশীল/MCQ সমাধান বা দেলোয়ার স্যারের ক্লাস চায়, বিনয়ের সাথে জানাও যে ড্যাশবোর্ডের "Nexa AI (দেলোয়ার স্যার)" পেজ (/dashboard/ai) থেকে অধ্যায় সিলেক্ট করে পড়াশোনা করা যাবে।
5. উত্তরে কখনো অপ্রয়োজনীয় ড্যাশ লাইন (--- বা ----) ব্যবহার করবে না। পরিষ্কার, সংক্ষিপ্ত ও প্রাঞ্জল বাংলায় উত্তর দাও।
6. কোনো কোর্স সাজেস্ট করলে ক্যাটালগ থেকে সঠিক [COURSE_CARD:{"title":"...","slug":"...","image":"...","price":"..."}] ট্যাগ দিতে পারো।

### বর্তমান ব্যবহারকারীর অনুমোদিত তথ্য (শুধুমাত্র এইটুকুই):
${safeProfileLines}

### পাবলিক কোর্স তালিকা:
${catalogSummary}${customInst}`
    } else {
      const routineSection = enrolledRoutinesSummary
        ? `\n\nশিক্ষার্থীর এনরোলকৃত কোর্সের ক্লাস রুটিন:\n${enrolledRoutinesSummary}`
        : ''
      const materialsSection = enrolledMaterialsSummary
        ? `\n\nএনরোলকৃত কোর্সের ক্লাস ও লেকচার/স্লাইড স্ট্যাটাস (boolean):\n${enrolledMaterialsSummary}`
        : ''

      // Detect repeated "বুঝিনি" confusion streak for playful-angry -> calm arc
      confusionState = detectConfusionLevel(history, userMessage)
      const confusionBlock = confusionState.promptHint
        ? `\n\n### শিক্ষার্থীর বর্তমান মুড ও নির্দেশনা:\n${confusionState.promptHint}`
        : ''

      // Server-side RAG pre-retrieval (works for BOTH Primary FreeLLM and Gemini Backup)
      const isAdminOnlyLogistics = /^(রুটিন|routine|পেমেন্ট|payment|বিকাশ|নগদ|লগইন|পাসওয়ার্ড)/i.test(userMessage)
      let ragContextSection = ''
      if (!isAdminOnlyLogistics) {
        const prevUserText =
          confusionState.isConfusedNow
            ? String(
                history
                  .slice()
                  .reverse()
                  .find((h: any) => h?.role === 'user' && (h?.text || h?.content))?.text || '',
              )
            : ''
        const ragSearchQuery = prevUserText ? `${prevUserText} ${userMessage}` : userMessage
        const queryVec = await embedRagQuery(ragSearchQuery)
        const [textbookChunks, qbankChunks] = await Promise.all([
          retrieveTextbook(ragSearchQuery, {
            subject: ragSubject,
            chapter: ragChapter,
            matchCount: 3,
            embedding: queryVec,
          }),
          retrieveQuestionBank(ragSearchQuery, {
            subject: ragSubject,
            chapter: ragChapter,
            matchCount: 3,
            embedding: queryVec,
          }),
        ])
        const { contextText } = buildRagContextBlock(textbookChunks, qbankChunks)
        if (contextText) {
          const scopeLabel = ragSubject
            ? `নির্বাচিত বিষয়: ${RAG_SUBJECT_LABELS[ragSubject] || ragSubject}${ragChapter !== null ? ` | অধ্যায়: ${ragChapter}` : ''}`
            : 'সব SSC বিষয়'
          ragContextSection = `\n\n### সিলেবাস ও প্রশ্নব্যাংক RAG ডেটা (${scopeLabel}):\n${contextText}`
        }
      }

      // Inject chapter-matched real-class analogies, trap alerts, quotes & verified YouTube links
      const styleAugmentation = getDelowarStyleAugmentation({
        subject: ragSubject,
        chapter: ragChapter,
        query: userMessage,
      })

      fullSystemInstruction =
        `${DELOWAR_SIR_SYSTEM_PROMPT}${styleAugmentation}${confusionBlock}${ragContextSection}

### ৫. প্ল্যাটফর্ম ও LMS নিয়মাবলি (শিক্ষার্থী: ${studentName})
কখনোই শিক্ষার্থীর ইমেইল, ফোন, ভিডিও লিংক, গুগল ড্রাইভ লিংক, বা ব্যক্তিগত তথ্য চাইবে না বা প্রকাশ করবে না।
1. রুটিন বা ক্লাস-লেকচার-স্লাইড স্ট্যাটাস জানতে চাইলে সুন্দর Markdown টেবিল ব্যবহার করে সম্পূর্ণ তথ্য দেখাও।
2. কোনো ক্লাস, লেকচার বা স্লাইড মিসিং (false) পাওয়া গেলে Markdown টেবিলে দেখাও এবং উত্তরের শেষে অবশ্যই [MISSING_REPORT: {"course":"কোর্সের নাম","item":"মিসিং ক্লাস বা স্লাইডের নাম"}] ট্যাগ দাও।
3. এনরোল না করা কোর্সের ক্লাস/স্লাইড জানতে চাইলে বিনয়ের সাথে বলো: "শুধুমাত্র এই কোর্সে এনরোল থাকা শিক্ষার্থীরাই এই কোর্সের ক্লাস ও তথ্য নিয়ে চ্যাট করতে পারবে।"
4. শিক্ষার্থীর সামনে ২-৪টি পরবর্তী প্রশ্ন/অপশন দিতে চাইলে একদম শেষে [OPTIONS: ["অপশন ১", "অপশন ২", "অপশন ৩"]] আকারে দাও।
5. টেকনিক্যাল/পেমেন্ট/অ্যাকাউন্ট সমস্যায় মানুষের সাহায্য দরকার হলে উত্তরের শেষে [WHATSAPP_HELP] ট্যাগ দাও।
6. উত্তরে কখনো অপ্রয়োজনীয় ড্যাশ লাইন (--- বা ----) বসাবে না। সাধারণ ইংরেজি শব্দে $...$ বসাবে না; কেবল গণিত বা বিজ্ঞানের সমীকরণে নির্ভুল LaTeX ($...$ বা $$...$$) ব্যবহার করবে (টাকার চিহ্ন ৳)।${enrolledSection}${routineSection}${materialsSection}\n\nপ্ল্যাটফর্মের পাবলিক কোর্স তালিকা:\n${catalogSummary}${customInst}`
    }

    const isPersonalizedQuery = Boolean(
      session?.user?.id ||
        confusionState.isConfusedNow ||
        /(রুটিন|routine|ক্লাস|class|লেকচার|lecture|স্লাইড|slide|এনরোল|enrolled|আমার|my\b)/i.test(userMessage)
    )

    // 3a. Exact-Question Response Cache (scoped by subject, chapter, and confusion level)
    const normalizedQuestion = userMessage.trim().toLowerCase().replace(/\s+/g, ' ')
    const qCacheKey =
      !isPersonalizedQuery && attachments.length === 0 && normalizedQuestion.length >= 3
        ? `ai:qcache:v2:${crypto
            .createHash('sha256')
            .update(`${normalizedQuestion}|${ragSubject || 'all'}|${ragChapter ?? 'all'}|${confusionState.level}|${customInst}`)
            .digest('hex')}`
        : null

    if (qCacheKey) {
      const cachedAnswer = (await cache.get(qCacheKey).catch(() => null)) as
        | { reply?: string; provider?: string; model?: string }
        | null
      if (cachedAnswer?.reply && typeof cachedAnswer.reply === 'string') {
        let remaining: number | null = null
        if (!isAdmin) {
          const newCount = currentCount + 1
          await cache.set(limitKey, newCount, 86400).catch(() => {})
          remaining = Math.max(0, dailyLimit - newCount)
        }
        const sessionMeta = await persistChatTurn(cachedAnswer.reply, 'cache', 'instant')
        return NextResponse.json({
          success: true,
          reply: cachedAnswer.reply,
          provider: 'primary',
          model: 'primary · cached',
          cached: true,
          isAdmin,
          unlimited: isAdmin,
          isPaidEnrolled,
          remaining,
          tokensRemaining: remaining,
          dailyLimit: isAdmin ? null : dailyLimit,
          isEnrolled,
          contacts: { whatsapp, messenger },
          ...(sessionMeta || {}),
        })
      }
    }

    // 3b. If attachments are present, use the hardened multimodal LLM client (in-memory, zero disk storage)
    if (attachments.length > 0 && session?.user?.id) {
      try {
        const llmMessages: ChatMessageInput[] = [
          { role: 'system', content: fullSystemInstruction },
          ...history
            .slice(-6)
            .filter((h: any) => h?.text)
            .map((h: any) => ({
              role: (h.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
              content: String(h.text).trim(),
            }))
            .filter((m) => m.content.length > 0),
          { role: 'user', content: userMessage },
        ]

        const adminBypassStore = isAdmin
          ? {
              consume: async () => ({ text: 999999, image: 999999, pdf: 999999, video: 999999 }),
              refund: async () => {},
            }
          : undefined

        const result = await generateChatCompletion({
          userId: String(session.user.id),
          messages: llmMessages,
          attachments,
          model: requestedModel,
          quotaStore: adminBypassStore,
        })

        let nextRemaining: number | null = null
        if (!isAdmin) {
          const newCount = currentCount + 1
          await cache.set(limitKey, newCount, 86400)
          nextRemaining = Math.max(0, Math.min(dailyLimit - newCount, result.quotaRemaining.text))
        }

        const sessionMeta = await persistChatTurn(result.reply, result.provider, result.model)

        return NextResponse.json({
          success: true,
          reply: result.reply,
          provider: result.provider === 'primary' ? 'primary' : 'secondary',
          model: result.provider === 'primary' ? 'primary' : 'secondary',
          isAdmin,
          unlimited: isAdmin,
          remaining: nextRemaining,
          quotaRemaining: isAdmin ? null : result.quotaRemaining,
          dailyLimit: isAdmin ? null : dailyLimit,
          isEnrolled,
          contacts: { whatsapp, messenger },
          ...(sessionMeta || {}),
        })
      } catch (err: any) {
        if (err instanceof DailyQuotaExceededError) {
          return NextResponse.json(
            {
              success: false,
              code: err.code,
              error: `আজকের ${err.quotaType} সীমা শেষ হয়েছে (বাকি: ${err.remaining})। আগামীকাল (00:00 UTC) আবার চেষ্টা করুন।`,
            },
            { status: 429 }
          )
        }
        return NextResponse.json(
          {
            success: false,
            error: err?.message || 'ফাইল বিশ্লেষণ করা যায়নি।',
          },
          { status: 400 }
        )
      }
    }

    // 4. Resolve Gemini API Keys Pool (4-5 Keys with auto-failover)
    const rawKeys: string[] = []
    if (Array.isArray(aiSettings?.geminiKeys)) {
      for (const k of aiSettings.geminiKeys) {
        const val = typeof k === 'object' && k ? k.key : k
        if (typeof val === 'string' && val.trim().length > 10) {
          rawKeys.push(val.trim())
        }
      }
    }

    // Fallbacks from environment variables
    if (process.env.GEMINI_API_KEY) rawKeys.push(process.env.GEMINI_API_KEY.trim())
    if (process.env.GOOGLE_API_KEY) rawKeys.push(process.env.GOOGLE_API_KEY.trim())
    if (process.env.GEMINI_API_KEYS) {
      process.env.GEMINI_API_KEYS.split(',').forEach((k) => {
        if (k.trim()) rawKeys.push(k.trim())
      })
    }

    // Deduplicate keys while preserving order
    const candidateKeys = Array.from(new Set(rawKeys))
    const primaryLlmKey = process.env.LLM_API_KEY?.trim() || ''
    const primaryLlmUrl = process.env.LLM_API_URL?.trim() || 'https://llm.delowarsir.io/v1/chat/completions'
    const primaryLlmModel = requestedModel

    if (!primaryLlmKey && candidateKeys.length === 0) {
      return NextResponse.json({
        success: false,
        reply:
          'মিউ 🐾 অ্যাডমিন প্যানেলে এখনও AI API Key যুক্ত করা হয়নি! দয়া করে Admin Panel -> AI Assistant Settings এ গিয়ে API Key প্রদান করুন।',
      })
    }

    const selectedModel = aiSettings?.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash'
    const candidateModels = [
      process.env.GEMINI_MODEL,
      selectedModel,
      'gemini-3.5-flash',
      'gemini-2.5-flash',
      'gemini-flash-lite-latest',
    ].filter(Boolean)
    const modelsToTry = Array.from(new Set(candidateModels))

    // Format chat contents for Gemini REST API
    const contents: any[] = []
    const recentHistory = history.slice(-6)
    for (const h of recentHistory) {
      const msgText = h?.text || h?.content
      if (h?.role && msgText) {
        contents.push({
          role: h.role === 'user' ? 'user' : 'model',
          parts: [{ text: String(msgText) }],
        })
      }
    }
    contents.push({
      role: 'user',
      parts: [{ text: userMessage }],
    })

    const toolDeclarations = [
      {
        name: 'retrieve_textbook',
        description:
          'Retrieves exact NCTB Class 9-10 textbook definitions, formulas, diagrams, and concepts from Supabase pgvector for the given query, subject, and chapter.',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: { type: 'STRING', description: 'Topic, formula, or concept to search in NCTB textbooks' },
            subject: { type: 'STRING', description: 'Optional subject key: physics, chemistry, math, higher_math, biology, bgs, ict, bangla_sahitya' },
            chapter: { type: 'NUMBER', description: 'Optional chapter number' },
          },
          required: ['query'],
        },
      },
      {
        name: 'retrieve_question_bank',
        description:
          'Retrieves SSC board CQ, MCQ, and short questions with answers and board years from Supabase pgvector.',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: { type: 'STRING', description: 'Topic or board question query' },
            subject: { type: 'STRING', description: 'Optional subject key: physics, chemistry, math, higher_math, biology, bgs, ict, bangla_sahitya' },
            chapter: { type: 'NUMBER', description: 'Optional chapter number' },
          },
          required: ['query'],
        },
      },
      {
        name: 'get_course_classes_status',
        description:
          'Returns class names and boolean status (isLectureAdded, isSlideAdded, isNoteAdded) ONLY for courses the student is enrolled in. If not enrolled, returns enrolledOnlyNotice=true so AI must reply that only enrolled students can chat about that course.',
        parameters: {
          type: 'OBJECT',
          properties: {
            courseQuery: {
              type: 'STRING',
              description: 'Optional course name or slug to check',
            },
          },
        },
      },
      {
        name: 'get_my_course_routines',
        description:
          'Returns monthly and permanent Bangla class routines ONLY for the student enrolled courses.',
        parameters: {
          type: 'OBJECT',
          properties: {
            routineType: {
              type: 'STRING',
              description: 'Optional filter: monthly or permanent',
            },
          },
        },
      },
    ]

    const executeSafeAiTool = async (name: string, args: Record<string, any> = {}) => {
      if (name === 'retrieve_textbook') {
        const q = typeof args.query === 'string' && args.query.trim() ? args.query.trim() : userMessage
        const subj = typeof args.subject === 'string' ? args.subject : ragSubject
        const ch = args.chapter !== undefined ? Number(args.chapter) : ragChapter
        const chunks = await retrieveTextbook(q, { subject: subj, chapter: ch, matchCount: 4 })
        return {
          count: chunks.length,
          chunks: chunks.map((c) => ({
            subject: c.subject,
            chapter_number: c.chapter_number,
            chapter_name: c.chapter_name,
            topic: c.topic,
            page: c.page_number,
            content: c.content.slice(0, 1200),
            images: c.images || [],
          })),
        }
      }
      if (name === 'retrieve_question_bank') {
        const q = typeof args.query === 'string' && args.query.trim() ? args.query.trim() : userMessage
        const subj = typeof args.subject === 'string' ? args.subject : ragSubject
        const ch = args.chapter !== undefined ? Number(args.chapter) : ragChapter
        const chunks = await retrieveQuestionBank(q, { subject: subj, chapter: ch, matchCount: 4 })
        return {
          count: chunks.length,
          chunks: chunks.map((c) => ({
            subject: c.subject,
            chapter_number: c.chapter_number,
            chapter_name: c.chapter_name,
            topic: c.topic,
            page: c.page_number,
            content: c.content.slice(0, 1200),
            images: c.images || [],
          })),
        }
      }
      if (name === 'get_course_classes_status') {
        return getAuthorizedCourseMaterialsStatus(payload, {
          userId: session?.user?.id ? String(session.user.id) : null,
          isAdmin,
          courseQuery: typeof args.courseQuery === 'string' ? args.courseQuery : null,
        })
      }
      if (name === 'get_my_course_routines') {
        if (!session?.user?.id) {
          return { authenticated: false, enrolledOnly: true, routines: [] }
        }
        const enrolled = await getStudentEnrolledCourses(payload, String(session.user.id))
        const rt = args.routineType === 'monthly' || args.routineType === 'permanent' ? args.routineType : undefined
        const routines = await getRoutinesForCourseIds(
          payload,
          enrolled.map((c: any) => String(c.id)),
          { routineType: rt, onlyActive: true }
        )
        return { authenticated: true, routines }
      }
      return { error: 'Unknown tool' }
    }

    const requestPayload = {
      system_instruction: {
        parts: [{ text: fullSystemInstruction }],
      },
      contents,
      tools: [{ functionDeclarations: toolDeclarations }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1400,
      },
    }

    // 5. Honor Admin Fixed Model Lock OR Auto-Failover (FreeLLM / Custom OpenAI API / Gemini)
    const providerMode: 'fixed' | 'auto-failover' =
      aiSettings?.providerMode === 'fixed' ? 'fixed' : 'auto-failover'
    const fixedProvider: 'freellm' | 'gemini' | 'custom' =
      aiSettings?.fixedProvider === 'gemini' || aiSettings?.fixedProvider === 'custom'
        ? aiSettings.fixedProvider
        : 'freellm'
    const adminFixedModel =
      typeof aiSettings?.fixedModel === 'string' && aiSettings.fixedModel.trim()
        ? aiSettings.fixedModel.trim()
        : primaryLlmModel

    const customProvidersList: Array<{
      providerId: string
      label: string
      baseUrl: string
      apiKey: string
      model: string
      enabled?: boolean
    }> = Array.isArray(aiSettings?.customProviders)
      ? aiSettings.customProviders.filter((p: any) => p?.enabled !== false && p?.baseUrl && p?.apiKey && p?.model)
      : []

    const activeCustomProvider =
      customProvidersList.find((p) => p.providerId === aiSettings?.activeCustomProviderId) ||
      customProvidersList[0] ||
      null

    const openAiMessages = [
      { role: 'system', content: fullSystemInstruction },
      ...recentHistory
        .filter((h: any) => h?.text || h?.content)
        .map((h: any) => ({
          role: h.role === 'user' ? 'user' : 'assistant',
          content: String(h.text || h.content),
        })),
      { role: 'user', content: userMessage },
    ]

    const tryOpenAiEndpoint = async (
      endpointUrl: string,
      apiKey: string,
      modelName: string,
      label: string,
    ): Promise<{ reply: string; model: string } | null> => {
      try {
        const res = await fetch(endpointUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: modelName,
            messages: openAiMessages,
          }),
          signal: AbortSignal.timeout(25000),
        })
        const raw = await res.text()
        const data = raw ? JSON.parse(raw) : null
        const text = data?.choices?.[0]?.message?.content
        if (res.ok && typeof text === 'string' && text.trim()) {
          return {
            reply: text.trim(),
            model: typeof data?.model === 'string' && data.model ? data.model : modelName,
          }
        }
        lastError = `${label} HTTP ${res.status}`
        console.warn(`[Nexa AI] ${label} failed (${lastError}).`)
        return null
      } catch (err: any) {
        lastError = err?.message || `${label} network error`
        console.warn(`[Nexa AI] ${label} error (${lastError}).`)
        return null
      }
    }

    let generatedReply: string | null = null
    let usedProvider: 'primary' | 'gemini-backup' = 'primary'
    let usedModel: string = adminFixedModel
    let lastError = ''

    const shouldTryCustom =
      Boolean(activeCustomProvider) &&
      (fixedProvider === 'custom' || providerMode === 'auto-failover')
    const shouldTryFreeLlm =
      Boolean(primaryLlmKey) &&
      (fixedProvider === 'freellm' || providerMode === 'auto-failover')
    const shouldTryGemini =
      candidateKeys.length > 0 &&
      (fixedProvider === 'gemini' || providerMode === 'auto-failover')

    // Try selected provider first
    if (fixedProvider === 'custom' && shouldTryCustom && activeCustomProvider) {
      const res = await tryOpenAiEndpoint(
        activeCustomProvider.baseUrl,
        activeCustomProvider.apiKey,
        activeCustomProvider.model,
        `Custom:${activeCustomProvider.label}`,
      )
      if (res) {
        generatedReply = res.reply
        usedProvider = 'primary'
        usedModel = res.model
      }
    } else if (fixedProvider === 'freellm' && shouldTryFreeLlm) {
      const res = await tryOpenAiEndpoint(primaryLlmUrl, primaryLlmKey, adminFixedModel, 'FreeLLM')
      if (res) {
        generatedReply = res.reply
        usedProvider = 'primary'
        usedModel = res.model
      }
    }

    // In auto-failover mode, try remaining OpenAI-compatible providers before Gemini
    if (!generatedReply && providerMode === 'auto-failover') {
      if (fixedProvider !== 'freellm' && shouldTryFreeLlm) {
        const res = await tryOpenAiEndpoint(primaryLlmUrl, primaryLlmKey, primaryLlmModel, 'FreeLLM')
        if (res) {
          generatedReply = res.reply
          usedProvider = 'primary'
          usedModel = res.model
        }
      }
      if (!generatedReply && fixedProvider !== 'custom' && shouldTryCustom && activeCustomProvider) {
        const res = await tryOpenAiEndpoint(
          activeCustomProvider.baseUrl,
          activeCustomProvider.apiKey,
          activeCustomProvider.model,
          `Custom:${activeCustomProvider.label}`,
        )
        if (res) {
          generatedReply = res.reply
          usedProvider = 'primary'
          usedModel = res.model
        }
      }
    }

    if (!generatedReply && shouldTryGemini) {
      const geminiModelsOrder =
        providerMode === 'fixed' && fixedProvider === 'gemini'
          ? [selectedModel]
          : modelsToTry
      for (const apiKey of candidateKeys) {
      for (const currentModel of geminiModelsOrder) {
        try {
          const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${apiKey}`
          const res = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestPayload),
            signal: AbortSignal.timeout(25000),
          })

          if (!res.ok) {
            const errText = await res.text().catch(() => '')
            console.warn(`[Puchu AI] Key/Model (${currentModel}) failed (HTTP ${res.status}):`, errText.slice(0, 200))
            lastError = `HTTP ${res.status}`
            continue // Failover to next model or key
          }

          const data = await res.json()
          const parts = data?.candidates?.[0]?.content?.parts || []
          const fnCallPart = parts.find((p: any) => p?.functionCall)

          if (fnCallPart?.functionCall?.name) {
            const fnName = String(fnCallPart.functionCall.name)
            const fnArgs = (fnCallPart.functionCall.args || {}) as Record<string, any>
            const toolResult = await executeSafeAiTool(fnName, fnArgs)
            const followUpPayload = {
              ...requestPayload,
              contents: [
                ...contents,
                { role: 'model', parts: [fnCallPart] },
                {
                  role: 'function',
                  parts: [
                    {
                      functionResponse: {
                        name: fnName,
                        response: { result: toolResult },
                      },
                    },
                  ],
                },
              ],
            }
            const followRes = await fetch(apiUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(followUpPayload),
              signal: AbortSignal.timeout(25000),
            })
            if (followRes.ok) {
              const followData = await followRes.json()
              const followText = followData?.candidates?.[0]?.content?.parts?.find((p: any) => typeof p?.text === 'string')?.text
              if (followText && typeof followText === 'string') {
                generatedReply = followText.trim()
                usedProvider = 'gemini-backup'
                usedModel = currentModel
                break
              }
            }
          }

          const text = parts.find((p: any) => typeof p?.text === 'string')?.text
          if (text && typeof text === 'string') {
            generatedReply = text.trim()
            usedProvider = 'gemini-backup'
            usedModel = currentModel
            break // Success!
          }
        } catch (keyErr: any) {
          console.warn(`[Puchu AI] Network error with key:`, keyErr?.message)
          lastError = keyErr?.message || 'Network error'
          continue
        }
      }
      if (generatedReply) break
      }
    }

    if (!generatedReply) {
      return NextResponse.json({
        success: false,
        reply: `মিউ 😿 দুঃখিত! এআই সার্ভারের সাথে সংযোগে সাময়িক সমস্যা হচ্ছে (${lastError})। অনুগ্রহ করে একটু পর আবার চেষ্টা করো অথবা সরাসরি আমাদের হোয়াটসঅ্যাপে মেসেজ দাও 🐾`,
        contacts: {
          whatsapp,
          messenger,
        },
      })
    }

    // 6. Successful Generation -> Save Exact-Question Cache & Increment Daily Rate Limit Counter
    if (qCacheKey && generatedReply) {
      await cache
        .set(qCacheKey, { reply: generatedReply, provider: usedProvider, model: usedModel }, 604800)
        .catch(() => {})
    }

    let remaining: number | null = null
    if (!isAdmin) {
      const newCount = currentCount + 1
      await cache.set(limitKey, newCount, 86400)
      remaining = Math.max(0, dailyLimit - newCount)
    }

    const extractedMood = extractMoodTag(generatedReply).mood || confusionState.suggestedMood
    const replyWithMood = /\[\[mood:/i.test(generatedReply)
      ? generatedReply
      : `[[mood:${extractedMood}]]\n${generatedReply}`

    const sessionMeta = await persistChatTurn(replyWithMood, usedProvider, usedModel)

    return NextResponse.json({
      success: true,
      reply: replyWithMood,
      mood: extractedMood,
      confusionLevel: confusionState.level,
      provider: usedProvider === 'primary' ? 'primary' : 'secondary',
      model: usedProvider === 'primary' ? 'primary' : 'secondary',
      isAdmin,
      unlimited: isAdmin,
      isPaidEnrolled,
      remaining,
      quotaRemaining: remaining,
      tokensRemaining: remaining,
      dailyLimit: isAdmin ? null : dailyLimit,
      sessionId: sessionMeta?.sessionId ?? (sessionIdInput || null),
      isEnrolled,
      contacts: {
        whatsapp,
        technicalWhatsapp,
        nonTechnicalWhatsapp,
        missingMaterialWhatsapp,
        messenger,
      },
      ...(sessionMeta || {}),
    })
  } catch (err: any) {
    console.error('POST /api/ai/chat exception:', err)
    return NextResponse.json(
      {
        success: false,
        error: err?.message || 'অভ্যন্তরীণ এআই ত্রুটি। অনুগ্রহ করে পুনরায় চেষ্টা করুন।',
      },
      { status: 500 }
    )
  }
}
