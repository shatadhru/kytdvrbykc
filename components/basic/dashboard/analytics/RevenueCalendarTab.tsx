'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState, formatBDT, formatNumber } from './AnalyticsShared'

interface MonthSummary {
  month: number
  name: string
  grossRevenue: number
  refundAmount: number
  netRevenue: number
  orders: number
  coursesSold: number
}

interface DayStat {
  dateKey: string
  grossRevenue: number
  refundAmount: number
  netRevenue: number
  orders: number
  coursesSold: number
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const EMPTY_YEARLY_TOTALS = {
  grossRevenue: 0,
  refundAmount: 0,
  netRevenue: 0,
  orders: 0,
  coursesSold: 0,
}

function getCurrentDhakaYearMonth(): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date())
  const [y, m] = parts.split('-').map(Number)
  return { year: y || new Date().getUTCFullYear(), month: m || new Date().getUTCMonth() + 1 }
}

export function RevenueCalendarTab() {
  const { year: nowYear, month: nowMonth } = getCurrentDhakaYearMonth()

  const [year, setYear] = useState(nowYear)
  const [selectedMonth, setSelectedMonth] = useState(nowMonth)
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)

  const [availableYears, setAvailableYears] = useState<number[]>([nowYear])
  const [yearlyTotals, setYearlyTotals] = useState(EMPTY_YEARLY_TOTALS)
  const [months, setMonths] = useState<MonthSummary[]>([])
  const [daily, setDaily] = useState<Record<string, DayStat>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadCalendar = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch(`/api/admin/analytics/calendar?year=${year}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load revenue calendar')
      setAvailableYears(json.availableYears || [year])
      setYearlyTotals(json.yearlyTotals || EMPTY_YEARLY_TOTALS)
      setMonths(json.months || [])
      setDaily(json.daily || {})
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load revenue calendar.')
    } finally {
      setLoading(false)
    }
  }, [year])

  useEffect(() => {
    loadCalendar()
  }, [loadCalendar])

  const activeMonthStat = months[selectedMonth - 1]
  const daysInMonth = new Date(Date.UTC(year, selectedMonth, 0)).getUTCDate()
  const firstDayWeekday = new Date(`${year}-${String(selectedMonth).padStart(2, '0')}-01T00:00:00+06:00`).getDay()

  const dayCells: Array<{ day: number | null; dateKey?: string; stat?: DayStat }> = []
  for (let i = 0; i < firstDayWeekday; i += 1) {
    dayCells.push({ day: null })
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dk = `${year}-${String(selectedMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    dayCells.push({ day: d, dateKey: dk, stat: daily[dk] })
  }

  const selectedDayStat = selectedDateKey ? daily[selectedDateKey] : null

  return (
    <div className="space-y-4">
      {/* Year Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
        <div className="flex items-center gap-2">
          <CalendarIcon className="size-4 text-emerald-600" />
          <span className="text-xs font-semibold">Revenue Year (Asia/Dhaka):</span>
          <select
            value={year}
            onChange={(e) => {
              setYear(Number(e.target.value))
              setSelectedDateKey(null)
            }}
            aria-label="Select revenue year"
            className="h-8 rounded-md border bg-background px-2.5 text-xs font-semibold"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={loadCalendar}
          disabled={loading}
          className="h-8 gap-1.5 text-xs"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {error && <ErrorState message={error} onRetry={loadCalendar} />}

      {/* Yearly Totals */}
      {loading && months.length === 0 ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="border-border/80">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                {year} Net Revenue
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {formatBDT(yearlyTotals.netRevenue)}
              </div>
              {yearlyTotals.refundAmount > 0 && (
                <p className="text-[10px] text-muted-foreground">
                  Gross {formatBDT(yearlyTotals.grossRevenue)} · Refunds{' '}
                  {formatBDT(yearlyTotals.refundAmount)}
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-border/80">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                {year} Verified Orders
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold">{formatNumber(yearlyTotals.orders)}</div>
            </CardContent>
          </Card>

          <Card className="border-border/80">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                {year} Courses Sold
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold">{formatNumber(yearlyTotals.coursesSold)}</div>
            </CardContent>
          </Card>

          <Card className="border-border/80">
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Selected Month ({activeMonthStat?.name || ''})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold">
                {formatBDT(activeMonthStat?.netRevenue || 0)}
              </div>
              <p className="text-[10px] text-muted-foreground">
                {formatNumber(activeMonthStat?.orders || 0)} orders
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Monthly Calendar + Daily Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 border-border/80">
          <CardHeader className="flex flex-row items-center justify-between pb-3 space-y-0">
            <div>
              <CardTitle className="text-sm font-semibold">
                {activeMonthStat?.name || `Month ${selectedMonth}`} {year}
              </CardTitle>
              <CardDescription className="text-xs">
                Click any date to inspect daily revenue and order count
              </CardDescription>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-7"
                aria-label="Previous month"
                onClick={() => {
                  setSelectedMonth((m) => (m > 1 ? m - 1 : 12))
                  setSelectedDateKey(null)
                }}
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-7"
                aria-label="Next month"
                onClick={() => {
                  setSelectedMonth((m) => (m < 12 ? m + 1 : 1))
                  setSelectedDateKey(null)
                }}
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground mb-1.5">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {dayCells.map((cell, idx) => {
                if (!cell.day || !cell.dateKey) {
                  return <div key={`empty-${idx}`} className="h-14 sm:h-16 rounded-lg bg-muted/15" />
                }
                const hasSales = (cell.stat?.orders || 0) > 0
                const isSelected = selectedDateKey === cell.dateKey
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => setSelectedDateKey(cell.dateKey!)}
                    className={`flex flex-col items-start justify-between h-14 sm:h-16 rounded-lg border p-1.5 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary/10 ring-1 ring-primary'
                        : hasSales
                        ? 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/15'
                        : 'border-border/60 bg-card hover:bg-muted/40'
                    }`}
                  >
                    <span className="text-[11px] font-semibold text-foreground">{cell.day}</span>
                    {hasSales ? (
                      <div className="w-full truncate">
                        <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 truncate">
                          {formatBDT(cell.stat!.netRevenue)}
                        </div>
                        <div className="text-[9px] text-muted-foreground hidden sm:block">
                          {cell.stat!.orders} {cell.stat!.orders === 1 ? 'order' : 'orders'}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[10px] text-muted-foreground/50">—</span>
                    )}
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Selected Day Breakdown */}
        <Card className="border-border/80">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Daily Breakdown</CardTitle>
            <CardDescription className="text-xs">
              {selectedDateKey ? selectedDateKey : 'Select a date from the calendar'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {selectedDateKey ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between rounded-lg border p-2.5">
                  <span className="text-muted-foreground">Net Revenue</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {formatBDT(selectedDayStat?.netRevenue || 0)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border p-2.5">
                  <span className="text-muted-foreground">Verified Orders</span>
                  <span className="font-bold">{formatNumber(selectedDayStat?.orders || 0)}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg border p-2.5">
                  <span className="text-muted-foreground">Courses Sold</span>
                  <span className="font-bold">
                    {formatNumber(selectedDayStat?.coursesSold || 0)}
                  </span>
                </div>
                {(selectedDayStat?.refundAmount || 0) > 0 && (
                  <div className="flex items-center justify-between rounded-lg border p-2.5">
                    <span className="text-muted-foreground">Refunds</span>
                    <span className="font-bold text-rose-600">
                      {formatBDT(selectedDayStat!.refundAmount)}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground py-6 text-center">
                Days highlighted in green have verified sales. Click any day to inspect its revenue.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Complete January-December Yearly Summary */}
      <Card className="border-border/80 overflow-hidden">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            {year} Monthly Summary (January – December)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div
            tabIndex={0}
            role="region"
            aria-label="January to December revenue summary"
            className="overflow-x-auto"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-muted/60 text-muted-foreground border-b">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Month</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Orders</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Courses Sold</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Gross Revenue</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Refunds</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Net Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {months.map((m) => (
                  <tr
                    key={m.month}
                    onClick={() => {
                      setSelectedMonth(m.month)
                      setSelectedDateKey(null)
                    }}
                    className={`cursor-pointer transition-colors hover:bg-muted/40 ${
                      selectedMonth === m.month ? 'bg-primary/5 font-semibold' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5 font-medium">{m.name}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatNumber(m.orders)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatNumber(m.coursesSold)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatBDT(m.grossRevenue)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-rose-600">
                      {m.refundAmount > 0 ? formatBDT(m.refundAmount) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatBDT(m.netRevenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-muted/40 border-t font-bold">
                <tr>
                  <td className="px-4 py-2.5">Total ({year})</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatNumber(yearlyTotals.orders)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatNumber(yearlyTotals.coursesSold)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {formatBDT(yearlyTotals.grossRevenue)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-rose-600">
                    {yearlyTotals.refundAmount > 0 ? formatBDT(yearlyTotals.refundAmount) : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatBDT(yearlyTotals.netRevenue)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
