import { NextRequest, NextResponse } from 'next/server'
import { getExamAuthContext } from '@/lib/exams/serverAuth'
import { isAttemptExpired } from '@/lib/exams/grading'
import { deleteAnswerSheetObject, uploadAnswerSheet } from '@/lib/exams/storage'
import { checkRateLimit } from '@/lib/rateLimit'

export const dynamic = 'force-dynamic'

const MAX_SHEETS_PER_ATTEMPT = 10

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: examId } = await context.params
    const { payload, user } = await getExamAuthContext(req)
    if (!user) {
      return NextResponse.json({ success: false, error: 'লগইন করুন।' }, { status: 401 })
    }

    const rl = await checkRateLimit(`exam:sheet:${user.id}:${examId}`, 25, 60)
    if (!rl.allowed) {
      return NextResponse.json({ success: false, error: 'অতিরিক্ত আপলোড রিকোয়েস্ট।' }, { status: 429 })
    }

    const attemptKey = `${examId}:${user.id}`
    const [exam, attRes] = await Promise.all([
      payload.findByID({ collection: 'exams' as any, id: examId, depth: 0, overrideAccess: true }).catch(() => null),
      payload.find({
        collection: 'exam-attempts' as any,
        where: { attemptKey: { equals: attemptKey } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      }),
    ])

    const attempt: any = attRes.docs[0]
    if (!exam || !attempt) {
      return NextResponse.json({ success: false, error: 'সক্রিয় পরীক্ষার খাতা পাওয়া যায়নি।' }, { status: 404 })
    }

    if ((exam as any).allowAnswerSheetUpload === false) {
      return NextResponse.json({ success: false, error: 'এই পরীক্ষায় উত্তরপত্র আপলোড বন্ধ আছে।' }, { status: 403 })
    }

    if (attempt.status !== 'in_progress') {
      return NextResponse.json({ success: false, error: 'পরীক্ষা সাবমিট হয়ে গেছে — আর ফাইল আপলোড করা যাবে না।' }, { status: 409 })
    }

    if (isAttemptExpired(attempt.deadlineAt, Date.now(), 15000)) {
      return NextResponse.json({ success: false, error: 'পরীক্ষার সময় শেষ হয়ে গেছে।' }, { status: 409 })
    }

    const existingSheets: any[] = Array.isArray(attempt.answerSheets) ? [...attempt.answerSheets] : []
    if (existingSheets.length >= MAX_SHEETS_PER_ATTEMPT) {
      return NextResponse.json(
        { success: false, error: `সর্বোচ্চ ${MAX_SHEETS_PER_ATTEMPT}টি উত্তরপত্র আপলোড করা যাবে।` },
        { status: 400 },
      )
    }

    const formData = await req.formData()
    const file = formData.get('file')
    const questionId = String(formData.get('questionId') || '').trim() || undefined

    if (!file || typeof file !== 'object' || !('arrayBuffer' in file)) {
      return NextResponse.json({ success: false, error: 'উত্তরপত্রের ছবি বা PDF নির্বাচন করুন।' }, { status: 400 })
    }

    const f = file as File
    const buffer = Buffer.from(await f.arrayBuffer())
    const uploaded = await uploadAnswerSheet({
      attemptId: String(attempt.id),
      studentId: user.id,
      buffer,
      originalName: f.name || 'answer-sheet',
    })

    const sheetEntry = { ...uploaded, ...(questionId ? { questionId } : {}) }
    existingSheets.push(sheetEntry)

    await payload.update({
      collection: 'exam-attempts' as any,
      id: attempt.id,
      data: { answerSheets: existingSheets },
      overrideAccess: true,
    })

    return NextResponse.json({
      success: true,
      sheet: sheetEntry,
      answerSheets: existingSheets,
    })
  } catch (err: any) {
    console.error('POST /api/exams/v2/[id]/upload-sheet error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Upload failed' }, { status: 400 })
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: examId } = await context.params
    const { payload, user } = await getExamAuthContext(req)
    if (!user) {
      return NextResponse.json({ success: false, error: 'লগইন করুন।' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const targetPath = String(body.path || '').trim()
    if (!targetPath) {
      return NextResponse.json({ success: false, error: 'path প্রয়োজন।' }, { status: 400 })
    }

    const attemptKey = `${examId}:${user.id}`
    const attRes = await payload.find({
      collection: 'exam-attempts' as any,
      where: { attemptKey: { equals: attemptKey } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })

    const attempt: any = attRes.docs[0]
    if (!attempt || attempt.status !== 'in_progress') {
      return NextResponse.json({ success: false, error: 'সাবমিট হওয়া খাতা থেকে ফাইল মুছা যাবে না।' }, { status: 409 })
    }

    const existingSheets: any[] = Array.isArray(attempt.answerSheets) ? attempt.answerSheets : []
    const nextSheets = existingSheets.filter((s) => s.path !== targetPath)
    if (nextSheets.length !== existingSheets.length) {
      await deleteAnswerSheetObject(targetPath)
      await payload.update({
        collection: 'exam-attempts' as any,
        id: attempt.id,
        data: { answerSheets: nextSheets },
        overrideAccess: true,
      })
    }

    return NextResponse.json({ success: true, answerSheets: nextSheets })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Delete failed' }, { status: 500 })
  }
}
