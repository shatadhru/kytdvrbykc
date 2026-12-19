import { NextRequest, NextResponse } from 'next/server'
import { getExamAuthContext } from '@/lib/exams/serverAuth'
import { uploadExamImage } from '@/lib/exams/storage'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const { isStaff } = await getExamAuthContext(req)
    if (!isStaff) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
    }

    const formData = await req.formData()
    const file = formData.get('file')
    const folder = String(formData.get('folder') || 'manual').trim()
    if (!file || typeof file !== 'object' || !('arrayBuffer' in file)) {
      return NextResponse.json({ success: false, error: 'ছবি নির্বাচন করুন।' }, { status: 400 })
    }

    const buffer = Buffer.from(await (file as File).arrayBuffer())
    const uploaded = await uploadExamImage(buffer, folder)
    return NextResponse.json({ success: true, ...uploaded })
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Upload failed' }, { status: 400 })
  }
}
