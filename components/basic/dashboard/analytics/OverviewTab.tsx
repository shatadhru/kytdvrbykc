'use client'

import React, { useCallback, useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Clock,
  CreditCard,
  RotateCcw,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  DateRangeToolbar,
  ErrorState,
  formatBDT,
  formatNumber,
  type DatePreset,
} from './AnalyticsShared'
import type { ChartPoint } from './AnalyticsChart'

const LazyAnalyticsChart = dynamic(() => import('./AnalyticsChart'), {
  ssr: false,
  loading: () => <Skeleton className="h-[240px] w-full rounded-lg" />,
})

interface OverviewMetrics {
  grossRevenue: number
  refundAmount: number
  netRevenue: number
  totalOrders: number
  coursesSold: number
  uniqueCustomers: number
  averageOrderValue: number
  pendingAmount: number
  pendingCount: number
  failedCount: number
  refundedCount: number
}

function DeltaBadge({ current, previous }: { current: number; previous?: number | null }) {
  if (previous === undefined || previous === null) return null
  if (previous === 0 && current === 0) return null
  if (previous <= 0 && current > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
        <ArrowUpRight className="size-3" />
        নতুন
      </span>
    )
  }
  const rawPct = Math.round(((current - previous) / previous) * 100)
  const clampedPct = Math.max(-99, Math.min(999, rawPct))
  const label = rawPct > 999 ? '999%+' : `${Math.abs(clampedPct)}%`
  const isUp = rawPct >= 0
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
        isUp
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
          : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
      }`}
    >
      {isUp ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
      {label}
    </span>
  )
}

export function OverviewTab() {
  const [preset, setPreset] = useState<DatePreset>('30d')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null)
  const [previous, setPrevious] = useState<OverviewMetrics | null>(null)
  const [series, setSeries] = useState<ChartPoint[]>([])

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams({ preset })
      if (preset === 'custom') {
        if (customFrom) params.set('from', customFrom)
        if (customTo) params.set('to', customTo)
      }
      const res = await fetch(`/api/admin/analytics/overview?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load overview')
      setMetrics(json.metrics)
      setPrevious(json.previous || null)
      setSeries(json.series || [])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load overview analytics.')
    } finally {
      setLoading(false)
    }
  }, [preset, customFrom, customTo])

  useEffect(() => {
    loadData()
  }, [loadData])

  return (
    <div className="space-y-4">
      <DateRangeToolbar
        preset={preset}
        onPresetChange={setPreset}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFromChange={setCustomFrom}
        onCustomToChange={setCustomTo}
        onRefresh={loadData}
        loading={loading}
      />

      {error && <ErrorState message={error} onRetry={loadData} />}

      {loading && !metrics ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : metrics ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="border-border/80">
              <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  মোট ভেরিফাইড আয়
                </CardTitle>
                <Wallet className="size-4 text-emerald-600" />
              </CardHeader>
              <CardContent>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-bold tracking-tight">
                    {formatBDT(metrics.netRevenue)}
                  </span>
                  <DeltaBadge current={metrics.netRevenue} previous={previous?.netRevenue} />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {metrics.refundAmount > 0
                    ? `মোট ${formatBDT(metrics.grossRevenue)} · রিফান্ড ${formatBDT(metrics.refundAmount)}`
                    : 'ভেরিফাইড পেইড ট্রানজেকশন থেকে'}
                </p>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  সফল অর্ডার
                </CardTitle>
                <ShoppingBag className="size-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-bold tracking-tight">
                    {formatNumber(metrics.totalOrders)}
                  </span>
                  <DeltaBadge current={metrics.totalOrders} previous={previous?.totalOrders} />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">ভেরিফাইড পেইড অর্ডার</p>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  কোর্স বিক্রয়
                </CardTitle>
                <BookOpen className="size-4 text-purple-600" />
              </CardHeader>
              <CardContent>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-bold tracking-tight">
                    {formatNumber(metrics.coursesSold)}
                  </span>
                  <DeltaBadge current={metrics.coursesSold} previous={previous?.coursesSold} />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">মোট এনরোল্ড আসন</p>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  ক্রয়কারী শিক্ষার্থী
                </CardTitle>
                <Users className="size-4 text-cyan-600" />
              </CardHeader>
              <CardContent>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-bold tracking-tight">
                    {formatNumber(metrics.uniqueCustomers)}
                  </span>
                  <DeltaBadge
                    current={metrics.uniqueCustomers}
                    previous={previous?.uniqueCustomers}
                  />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">ইউনিক ভেরিফাইড ক্রেতা</p>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  গড় অর্ডার মূল্য
                </CardTitle>
                <CreditCard className="size-4 text-teal-600" />
              </CardHeader>
              <CardContent>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-bold tracking-tight">
                    {formatBDT(metrics.averageOrderValue)}
                  </span>
                  <DeltaBadge
                    current={metrics.averageOrderValue}
                    previous={previous?.averageOrderValue}
                  />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">প্রতি অর্ডারে নিট আয়</p>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  অপেক্ষমাণ পেমেন্ট
                </CardTitle>
                <Clock className="size-4 text-amber-600" />
              </CardHeader>
              <CardContent>
                <span className="text-xl font-bold tracking-tight">
                  {formatBDT(metrics.pendingAmount)}
                </span>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {formatNumber(metrics.pendingCount)} টি অর্ডার যাচাইয়ের অপেক্ষায়
                </p>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  ব্যর্থ পেমেন্ট
                </CardTitle>
                <AlertTriangle className="size-4 text-rose-600" />
              </CardHeader>
              <CardContent>
                <span className="text-xl font-bold tracking-tight">
                  {formatNumber(metrics.failedCount)}
                </span>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Excluded from verified revenue
                </p>
              </CardContent>
            </Card>

            <Card className="border-border/80">
              <CardHeader className="flex flex-row items-center justify-between pb-1.5 space-y-0">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Refunds
                </CardTitle>
                <RotateCcw className="size-4 text-sky-600" />
              </CardHeader>
              <CardContent>
                <span className="text-xl font-bold tracking-tight">
                  {formatBDT(metrics.refundAmount)}
                </span>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {formatNumber(metrics.refundedCount)} refunded orders
                </p>
              </CardContent>
            </Card>
          </div>

          <Card className="border-border/80">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Revenue Over Time (Asia/Dhaka)</CardTitle>
              <CardDescription className="text-xs">
                Verified paid order revenue across the selected period
              </CardDescription>
            </CardHeader>
            <CardContent>
              <LazyAnalyticsChart data={series} height={240} />
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  )
}
