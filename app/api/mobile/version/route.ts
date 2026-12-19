import { NextRequest, NextResponse } from 'next/server'
import { handleCorsPreflight, withMobileCors } from '@/payload/lib/mobileCors'

export const dynamic = 'force-dynamic'

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req)
}

export async function GET(req: NextRequest) {
  return withMobileCors(
    req,
    NextResponse.json({
      success: true,
      minVersion: process.env.MOBILE_MIN_VERSION || '1.0.0',
      latestVersion: process.env.MOBILE_LATEST_VERSION || '1.0.0',
      forceUpdate: process.env.MOBILE_FORCE_UPDATE === 'true',
      maintenanceMode: process.env.MOBILE_MAINTENANCE_MODE === 'true',
    }),
  )
}
