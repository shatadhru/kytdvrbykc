'use client'

import React, { useCallback, useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DateRangeToolbar,
  EmptyState,
  ErrorState,
  TableSkeleton,
  formatBDT,
  formatNumber,
  type DatePreset,
} from './AnalyticsShared'
import type { ChartPoint } from './AnalyticsChart'

const LazyAnalyticsChart = dynamic(() => import('./AnalyticsChart'), {
  ssr: false,
  loading: () => <Skeleton className="h-[200px] w-full rounded-lg" />,
})

interface CourseRow {
  id: string
  title: string
  slug: string
  listPrice: number
  views: number
  uniqueVisitors: number
  addToCartCount: number
  purchases: number
  conversionRate: number
  revenue: number
  avgSellingPrice: number
}

type CourseSortBy = 'revenue' | 'purchases' | 'views' | 'conversionRate'

export function CoursesTab() {
  const [preset, setPreset] = useState<DatePreset>('30d')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [sortBy, setSortBy] = useState<CourseSortBy>('revenue')

  const [courses, setCourses] = useState<CourseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [selectedCourse, setSelectedCourse] = useState<CourseRow | null>(null)
  const [courseSeries, setCourseSeries] = useState<ChartPoint[]>([])

  const loadCourses = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams({ preset, sortBy })
      if (preset === 'custom') {
        if (customFrom) params.set('from', customFrom)
        if (customTo) params.set('to', customTo)
      }
      const res = await fetch(`/api/admin/analytics/courses?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load courses')
      setCourses(json.courses || [])
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load course analytics.')
    } finally {
      setLoading(false)
    }
  }, [preset, customFrom, customTo, sortBy])

  useEffect(() => {
    loadCourses()
  }, [loadCourses])

  const openCourseDetail = async (courseId: string) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setSelectedCourse(null)
    setCourseSeries([])
    try {
      const params = new URLSearchParams({ preset, courseId })
      if (preset === 'custom') {
        if (customFrom) params.set('from', customFrom)
        if (customTo) params.set('to', customTo)
      }
      const res = await fetch(`/api/admin/analytics/courses?${params.toString()}`)
      const json = await res.json()
      if (res.ok && json.course) {
        setSelectedCourse(json.course)
        setCourseSeries(
          ((json.series || []) as Array<{ label: string; revenue: number; purchases: number }>).map(
            (s) => ({
              label: s.label,
              revenue: s.revenue,
              orders: s.purchases,
            }),
          ),
        )
      }
    } catch {
      // Handled by fallback UI when selectedCourse remains null
    } finally {
      setDetailLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <DateRangeToolbar
        preset={preset}
        onPresetChange={setPreset}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFromChange={setCustomFrom}
        onCustomToChange={setCustomTo}
        onRefresh={loadCourses}
        loading={loading}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2.5">
        <span className="text-xs font-medium text-muted-foreground">
          Course views and add-to-cart events are tracked independently from verified purchases.
        </span>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as CourseSortBy)}
          aria-label="Sort courses by"
          className="h-8 rounded-md border bg-background px-2.5 text-xs font-medium"
        >
          <option value="revenue">Highest Revenue</option>
          <option value="purchases">Most Purchased</option>
          <option value="views">Most Viewed</option>
          <option value="conversionRate">Highest Conversion Rate</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={loadCourses} />}

      <Card className="border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <TableSkeleton rows={6} />
          ) : courses.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No courses found"
                description="Published courses will appear here with view, cart, and purchase metrics."
              />
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Course performance table"
              className="overflow-x-auto"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-muted/60 text-muted-foreground border-b">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Course</th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">Views</th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      Unique Visitors
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      Add to Cart
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      Purchases
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      Conv. Rate
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      Avg. Price
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      Revenue
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {courses.map((course) => (
                    <tr
                      key={course.id}
                      onClick={() => openCourseDetail(course.id)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground max-w-[240px] truncate">
                          {course.title}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          List: {formatBDT(course.listPrice)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(course.views)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                        {formatNumber(course.uniqueVisitors)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(course.addToCartCount)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatNumber(course.purchases)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {course.conversionRate}%
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatBDT(course.avgSellingPrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {formatBDT(course.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Course Detail Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base">
              {selectedCourse?.title || 'Course Performance'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Sales trend and funnel metrics for the selected date range
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <TableSkeleton rows={4} />
          ) : selectedCourse ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg border p-2.5">
                  <span className="text-muted-foreground block">Views / Visitors</span>
                  <span className="font-bold text-sm">
                    {formatNumber(selectedCourse.views)} / {formatNumber(selectedCourse.uniqueVisitors)}
                  </span>
                </div>
                <div className="rounded-lg border p-2.5">
                  <span className="text-muted-foreground block">Add to Cart</span>
                  <span className="font-bold text-sm">{formatNumber(selectedCourse.addToCartCount)}</span>
                </div>
                <div className="rounded-lg border p-2.5">
                  <span className="text-muted-foreground block">Purchases (Conv.)</span>
                  <span className="font-bold text-sm">
                    {formatNumber(selectedCourse.purchases)} ({selectedCourse.conversionRate}%)
                  </span>
                </div>
                <div className="rounded-lg border p-2.5">
                  <span className="text-muted-foreground block">Total Revenue</span>
                  <span className="font-bold text-sm text-emerald-600">
                    {formatBDT(selectedCourse.revenue)}
                  </span>
                </div>
              </div>

              <LazyAnalyticsChart
                data={courseSeries}
                height={200}
                emptyLabel="No verified sales recorded for this course in the selected range."
              />
            </div>
          ) : (
            <ErrorState message="Course analytics unavailable." />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
