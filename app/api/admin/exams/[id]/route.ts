import { NextRequest, NextResponse } from 'next/server'
import { getExamAuthContext } from '@/lib/exams/serverAuth'

export const dynamic = 'force-dynamic'

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })

    const doc = await payload.findByID({
      collection: 'exams' as any,
      id,
      depth: 1,
      overrideAccess: true,
    })
    return NextResponse.json({ success: true, doc })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Not found' }, { status: 404 })
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })

    const body = await req.json().catch(() => ({}))
    const allowedFields = [
      'title',
      'description',
      'kind',
      'subject',
      'chapterNumber',
      'questions',
      'boardsFilterDefault',
      'durationMinutes',
      'startAt',
      'endAt',
      'marksPerMcq',
      'negativeMarking',
      'passPercentage',
      'lockMode',
      'allowTypedCq',
      'allowAnswerSheetUpload',
      'requiresEnrollment',
      'showResult',
      'status',
    ]
    const updateData: Record<string, unknown> = {}
    for (const key of allowedFields) {
      if (key in body) updateData[key] = body[key]
    }

    const updated = await payload.update({
      collection: 'exams' as any,
      id,
      data: updateData,
      overrideAccess: true,
    })
    return NextResponse.json({ success: true, doc: updated })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Update failed' }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params
    const { payload, isStaff } = await getExamAuthContext(req)
    if (!isStaff) return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })

    await payload.delete({
      collection: 'exams' as any,
      id,
      overrideAccess: true,
    })
    return NextResponse.json({ success: true })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Delete failed' }, { status: 500 })
  }
}
