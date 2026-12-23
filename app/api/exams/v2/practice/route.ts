import { NextRequest, NextResponse } from 'next/server'
import { getExamAuthContext } from '@/lib/exams/serverAuth'
import { EXAM_SUBJECT_MAP } from '@/lib/exams/constants'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const { payload, user } = await getExamAuthContext(req)
    if (!user) {
      return NextResponse.json({ success: false, error: 'অনুগ্রহ করে লগইন করুন।' }, { status: 401 })
    }
    if (user.isBanned) {
      return NextResponse.json({ success: false, error: 'অ্যাকাউন্ট স্থগিত।' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const classLevel = typeof body.classLevel === 'string' && body.classLevel.trim() ? body.classLevel.trim() : 'SSC'
    const subject = typeof body.subject === 'string' ? body.subject.trim() : ''
    const subjectNameInput = typeof body.subjectName === 'string' ? body.subjectName.trim() : ''
    const chapterNumber = body.chapterNumber !== undefined && body.chapterNumber !== null && body.chapterNumber !== ''
      ? Number(body.chapterNumber)
      : null
    const chapterNameInput = typeof body.chapterName === 'string' ? body.chapterName.trim() : ''
    const mode: 'mcq' | 'cq' | 'mixed' =
      body.mode === 'cq' || body.mode === 'mixed' ? body.mode : 'mcq'
    const board = typeof body.board === 'string' && body.board !== 'ALL' ? body.board.trim() : ''

    const requestedMcq = mode === 'cq' ? 0 : Math.min(50, Math.max(1, Math.round(Number(body.mcqCount ?? 20))))
    const requestedCq = mode === 'mcq' ? 0 : Math.min(5, Math.max(1, Math.round(Number(body.cqCount ?? 2))))
    const durationMinutes = Math.min(180, Math.max(5, Math.round(Number(body.durationMinutes ?? (requestedMcq + requestedCq * 15)))))

    if (!subject) {
      return NextResponse.json({ success: false, error: 'বিষয় নির্বাচন করুন।' }, { status: 400 })
    }

    const db: any = (payload.db as any)?.connection?.db
    if (!db) {
      return NextResponse.json({ success: false, error: 'ডাটাবেস সংযোগ পাওয়া যায়নি।' }, { status: 500 })
    }

    const baseMatch: Record<string, any> = { subject }
    if (classLevel && classLevel !== 'ALL') {
      baseMatch.$or = [{ classLevel }, { classLevel: { $exists: false } }]
      if (classLevel !== 'SSC') {
        delete baseMatch.$or
        baseMatch.classLevel = classLevel
      }
    }
    if (chapterNumber !== null && Number.isFinite(chapterNumber)) {
      baseMatch.chapterNumber = chapterNumber
    }
    if (board) {
      baseMatch.boards = board
    }

    const col = db.collection('exam-questions')
    const pickedIds: string[] = []
    let detectedSubjectName = subjectNameInput || EXAM_SUBJECT_MAP[subject] || subject
    let detectedChapterName = chapterNameInput

    if (requestedMcq > 0) {
      const mcqSample = await col
        .aggregate([
          { $match: { ...baseMatch, type: 'mcq' } },
          { $sample: { size: requestedMcq } },
          { $project: { _id: 1, subjectName: 1, chapterName: 1 } },
        ])
        .toArray()
      for (const d of mcqSample) {
        pickedIds.push(String(d._id))
        if (!subjectNameInput && d.subjectName) detectedSubjectName = String(d.subjectName)
        if (!detectedChapterName && d.chapterName) detectedChapterName = String(d.chapterName)
      }
    }

    if (requestedCq > 0) {
      const cqSample = await col
        .aggregate([
          { $match: { ...baseMatch, type: 'cq' } },
          { $sample: { size: requestedCq } },
          { $project: { _id: 1, subjectName: 1, chapterName: 1 } },
        ])
        .toArray()
      for (const d of cqSample) {
        pickedIds.push(String(d._id))
        if (!subjectNameInput && d.subjectName) detectedSubjectName = String(d.subjectName)
        if (!detectedChapterName && d.chapterName) detectedChapterName = String(d.chapterName)
      }
    }

    if (pickedIds.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'নির্বাচিত বিষয় ও অধ্যায়ে এই ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি। অন্য অধ্যায় বা ধরন চেষ্টা করুন।',
        },
        { status: 404 },
      )
    }

    const chapterSuffix =
      chapterNumber !== null && Number.isFinite(chapterNumber)
        ? ` — ${detectedChapterName || `অধ্যায় ${chapterNumber}`}`
        : ' — পূর্ণাঙ্গ প্র্যাকটিস'

    const examDoc: any = await payload.create({
      collection: 'exams' as any,
      data: {
        title: `${classLevel} ${detectedSubjectName}${chapterSuffix}`,
        description: `অধ্যায়ভিত্তিক প্র্যাকটিস এক্সাম (${pickedIds.length}টি প্রশ্ন, সময় ${durationMinutes} মিনিট)`,
        kind: 'chapter',
        subject,
        subjectName: detectedSubjectName,
        ownerStudent: user.id,
        ...(chapterNumber !== null && Number.isFinite(chapterNumber) ? { chapterNumber } : {}),
        questions: pickedIds,
        durationMinutes,
        marksPerMcq: 1,
        negativeMarking: 0,
        passMarkPercent: 40,
        lockMode: 'per-question',
        allowTypedCq: true,
        allowAnswerSheetUpload: true,
        requiresEnrollment: false,
        showResult: 'immediate',
        status: 'published',
        createdBy: user.id,
      },
      overrideAccess: true,
    })

    const examId = String(examDoc.id)

    return NextResponse.json({
      success: true,
      examId,
      questionCount: pickedIds.length,
      durationMinutes,
    })
  } catch (err: any) {
    console.error('POST /api/exams/v2/practice error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'প্র্যাকটিস এক্সাম তৈরি করা যায়নি।' },
      { status: 500 },
    )
  }
}
