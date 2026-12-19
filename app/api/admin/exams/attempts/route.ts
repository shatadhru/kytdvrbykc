import { NextRequest, NextResponse } from 'next/server'
import { getExamAuthContext } from '@/lib/exams/serverAuth'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })

    const sp = req.nextUrl.searchParams
    const status = sp.get('status')?.trim() || 'submitted'
    const examId = sp.get('examId')?.trim()

    const andFilters: any[] = []
    if (status && status !== 'all') {
      andFilters.push({ status: { equals: status } })
    }
    if (examId && examId !== 'all') {
      andFilters.push({ exam: { equals: examId } })
    }

    const res = await payload.find({
      collection: 'exam-attempts' as any,
      where: andFilters.length > 0 ? { and: andFilters } : {},
      sort: '-submittedAt,-createdAt',
      limit: 100,
      depth: 1,
      overrideAccess: true,
    })

    const docs = (res.docs as any[]).map((att) => {
      const ex = typeof att.exam === 'object' && att.exam ? att.exam : null
      const sheets = Array.isArray(att.answerSheets) ? att.answerSheets : []
      return {
        id: String(att.id),
        examId: ex ? String(ex.id) : String(att.exam),
        examTitle: ex?.title || 'পরীক্ষা',
        examSubject: ex?.subject || '',
        studentName: att.studentName,
        studentEmail: att.studentEmail || '',
        status: att.status,
        submittedAt: att.submittedAt || att.updatedAt,
        gradedAt: att.gradedAt || null,
        mcqScore: att.mcqScore || 0,
        mcqTotal: att.mcqTotal || 0,
        cqScore: att.cqScore || 0,
        cqTotalMarks: att.cqTotalMarks || 0,
        totalScore: att.totalScore || 0,
        maxScore: att.maxScore || 0,
        percentage: att.percentage || 0,
        passed: Boolean(att.passed),
        answerSheetCount: sheets.length,
        hasTypedCq: Array.isArray(att.answers) && att.answers.some((a: any) => a?.type === 'cq'),
      }
    })

    return NextResponse.json({ success: true, docs, totalDocs: res.totalDocs })
  } catch (err: any) {
    console.error('GET /api/admin/exams/attempts error:', err)
    return NextResponse.json({ success: false, error: err?.message || 'Failed to load attempts' }, { status: 500 })
  }
}
