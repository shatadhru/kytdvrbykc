import { NextRequest, NextResponse } from 'next/server'
import { getExamAuthContext } from '@/lib/exams/serverAuth'
import { uploadClassMaterial } from '@/lib/exams/storage'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const { user, isStaff } = await getExamAuthContext(req)
    if (!user || !isStaff) {
      return NextResponse.json({ success: false, error: 'অনুমতি নেই।' }, { status: 403 })
    }

    const formData = await req.formData()
    const file = formData.get('file')
    const folder = String(formData.get('folder') || 'lessons')

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: 'ফাইল নির্বাচন করুন।' }, { status: 400 })
    }

    const arrayBuf = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuf)
    const uploaded = await uploadClassMaterial({
      buffer,
      originalName: file.name || 'material.pdf',
      folderPrefix: folder,
    })

    return NextResponse.json({
      success: true,
      material: uploaded,
    })
  } catch (err: any) {
    console.error('POST /api/admin/courses/upload-material error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'ফাইল আপলোড করা যায়নি।' },
      { status: 400 },
    )
  }
}
