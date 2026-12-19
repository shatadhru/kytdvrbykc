import { NextResponse } from 'next/server'
import { getRagCatalog } from '@/lib/ai/rag'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const subjects = await getRagCatalog()
    return NextResponse.json({ success: true, subjects })
  } catch (err) {
    console.error('GET /api/ai/rag-catalog error:', err)
    return NextResponse.json({ success: false, subjects: [] }, { status: 500 })
  }
}
