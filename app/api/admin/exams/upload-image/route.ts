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

    const f = file as File
    if (f.size === 0 || f.size > 5 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: 'ইমেজ ফাইলটি ১ বাইট থেকে ৫ MB-এর মধ্যে হতে হবে।' }, { status: 400 })
    }
    const buffer = Buffer.from(await f.arrayBuffer())
    const uploaded = await uploadExamImage(buffer, folder)
    return NextResponse.json({ success: true, ...uploaded })
  } catch (err: any) {
    console.error('POST /api/admin/exams/upload-image error:', err)
    const safeMsg = typeof err?.message === 'string' && /[\u0980-\u09FF]/.test(err.message)
      ? err.message
      : 'ইমেজ আপলোড ব্যর্থ হয়েছে।'
    return NextResponse.json({ success: false, error: safeMsg }, { status: 400 })
  }
}
