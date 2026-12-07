'use client'

import React from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'

export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return `৳${Math.round(safe).toLocaleString('en-US')}`
}

export function formatNumber(n: number): string {
  const safe = Number.isFinite(n) ? n : 0
  return safe.toLocaleString('en-US')
}

export function formatDateDhaka(input?: string | null): string {
  if (!input) return '—'
  const d = new Date(input)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

export function formatDateTimeDhaka(input?: string | null): string {
  if (!input) return '—'
  const d = new Date(input)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d)
}

export function PaymentStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'paid':
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20">
          সফল (Paid)
        </Badge>
      )
    case 'pending':
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20">
          অপেক্ষমাণ
        </Badge>
      )
    case 'refunded':
      return (
        <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30 hover:bg-sky-500/20">
          রিফান্ড
        </Badge>
      )
    default:
      return (
        <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/20">
          ব্যর্থ
        </Badge>
      )
  }
}

export type DatePreset = 'today' | '7d' | '30d' | 'month' | 'year' | 'all' | 'custom'

export function DateRangeToolbar({
  preset,
  onPresetChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  onRefresh,
  loading,
}: {
  preset: DatePreset
  onPresetChange: (p: DatePreset) => void
  customFrom: string
  customTo: string
  onCustomFromChange: (v: string) => void
  onCustomToChange: (v: string) => void
  onRefresh: () => void
  loading: boolean
}) {
  const presets: Array<{ value: DatePreset; label: string }> = [
    { value: 'today', label: 'আজ' },
    { value: '7d', label: '৭ দিন' },
    { value: '30d', label: '৩০ দিন' },
    { value: 'month', label: 'এই মাস' },
    { value: 'year', label: 'এই বছর' },
    { value: 'all', label: 'সবসময়' },
    { value: 'custom', label: 'কাস্টম' },
  ]

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {presets.map((item) => (
          <Button
            key={item.value}
            type="button"
            size="sm"
            variant={preset === item.value ? 'default' : 'outline'}
            onClick={() => onPresetChange(item.value)}
            className="h-8 text-xs"
          >
            {item.label}
          </Button>
        ))}

        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-1.5 ml-1">
            <Input
              type="date"
              value={customFrom}
              onChange={(e) => onCustomFromChange(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="From date"
            />
            <span className="text-xs text-muted-foreground">to</span>
            <Input
              type="date"
              value={customTo}
              onChange={(e) => onCustomToChange(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="To date"
            />
          </div>
        )}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onRefresh}
        disabled={loading}
        className="h-8 gap-1.5 text-xs"
      >
        <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
        <span>Refresh</span>
      </Button>
    </div>
  )
}

export function TablePagination({
  page,
  totalPages,
  totalDocs,
  onPageChange,
}: {
  page: number
  totalPages: number
  totalDocs: number
  onPageChange: (p: number) => void
}) {
  if (totalDocs === 0) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
      <span>
        Page <strong className="text-foreground">{page}</strong> of{' '}
        <strong className="text-foreground">{totalPages}</strong> ({formatNumber(totalDocs)} total)
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-3.5" />
          Prev
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/5 p-6 text-center">
      <AlertCircle className="size-6 text-rose-500" />
      <p className="text-sm font-medium text-foreground">{message}</p>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry} className="mt-1 h-8 text-xs">
          Try Again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed p-8 text-center">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground max-w-md">{description}</p>
    </div>
  )
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full rounded-lg" />
      ))}
    </div>
  )
}
