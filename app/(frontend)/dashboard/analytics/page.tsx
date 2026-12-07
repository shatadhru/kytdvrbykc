import React, { Suspense } from 'react'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'
import { SalesAnalyticsDashboard } from '@/components/basic/dashboard/analytics/SalesAnalyticsDashboard'
import { Skeleton } from '@/components/ui/skeleton'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Sales Analytics | Dashboard',
  description: 'Admin-only verified sales, course performance, cart activity, and revenue analytics.',
}

export default async function DashboardAnalyticsPage() {
  const headersList = await headers()
  const payload = await getPayload({ config })
  const session = await getServerSession(payload, headersList)

  if (!session?.user) {
    redirect('/auth/login')
  }

  const role = (session.user as { role?: string }).role
  if (role !== 'admin') {
    redirect('/dashboard')
  }

  return (
    <Suspense
      fallback={
        <div className="space-y-4 max-w-6xl mx-auto">
          <Skeleton className="h-12 w-64 rounded-xl" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
        </div>
      }
    >
      <SalesAnalyticsDashboard />
    </Suspense>
  )
}
