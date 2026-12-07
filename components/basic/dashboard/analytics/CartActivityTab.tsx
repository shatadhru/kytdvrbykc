'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Clock, RefreshCw, Search, ShoppingBag, ShoppingCart } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  EmptyState,
  ErrorState,
  TablePagination,
  TableSkeleton,
  formatBDT,
  formatDateTimeDhaka,
  formatNumber,
} from './AnalyticsShared'

interface CartRow {
  id: string
  customerLabel: string
  customerEmail: string | null
  isGuest: boolean
  items: Array<{ id: string; title: string; quantity: number; price: number }>
  itemCount: number
  cartTotal: number
  lastActivityAt: string
  inactiveMinutes: number
  cartStatus: 'active' | 'abandoned'
  isRecent: boolean
}

type CartStatusFilter = 'all' | 'active' | 'abandoned' | 'recent'

const DEFAULT_CART_SUMMARY = {
  totalOpenCarts: 0,
  activeCarts: 0,
  abandonedCarts: 0,
  totalPotentialValue: 0,
}

export function CartActivityTab() {
  const [status, setStatus] = useState<CartStatusFilter>('all')
  const [abandonedMinutes, setAbandonedMinutes] = useState(60)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const [summary, setSummary] = useState(DEFAULT_CART_SUMMARY)
  const [carts, setCarts] = useState<CartRow[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: 15, totalDocs: 0, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadCarts = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams({
        status,
        abandonedMinutes: String(abandonedMinutes),
        page: String(page),
        limit: '15',
      })
      if (search.trim()) params.set('search', search.trim())
      const res = await fetch(`/api/admin/analytics/carts?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load cart activity')
      setSummary(json.summary || DEFAULT_CART_SUMMARY)
      setCarts(json.carts || [])
      setPagination(json.pagination || { page: 1, limit: 15, totalDocs: 0, totalPages: 1 })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load cart activity.')
    } finally {
      setLoading(false)
    }
  }, [status, abandonedMinutes, search, page])

  useEffect(() => {
    loadCarts()
  }, [loadCarts])

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-border/80">
          <CardHeader className="flex flex-row items-center justify-between pb-1 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">খোলা কার্ট</CardTitle>
            <ShoppingCart className="size-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{formatNumber(summary.totalOpenCarts)}</div>
          </CardContent>
        </Card>

        <Card className="border-border/80">
          <CardHeader className="flex flex-row items-center justify-between pb-1 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">সক্রিয় কার্ট</CardTitle>
            <ShoppingBag className="size-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-emerald-600">
              {formatNumber(summary.activeCarts)}
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/80">
          <CardHeader className="flex flex-row items-center justify-between pb-1 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              অসম্পূর্ণ কার্ট
            </CardTitle>
            <Clock className="size-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-amber-600">
              {formatNumber(summary.abandonedCarts)}
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/80">
          <CardHeader className="flex flex-row items-center justify-between pb-1 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              সম্ভাব্য কার্ট মূল্য
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{formatBDT(summary.totalPotentialValue)}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'All Open' },
            { id: 'active', label: 'Active' },
            { id: 'abandoned', label: 'Abandoned' },
            { id: 'recent', label: 'Recently Updated (24h)' },
          ].map((btn) => (
            <Button
              key={btn.id}
              type="button"
              size="sm"
              variant={status === btn.id ? 'default' : 'outline'}
              onClick={() => {
                setStatus(btn.id as CartStatusFilter)
                setPage(1)
              }}
              className="h-8 text-xs"
            >
              {btn.label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px]">
            <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search customer or course..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <select
            value={abandonedMinutes}
            onChange={(e) => {
              setAbandonedMinutes(Number(e.target.value))
              setPage(1)
            }}
            aria-label="Abandoned inactivity period"
            className="h-8 rounded-md border bg-background px-2.5 text-xs font-medium"
          >
            <option value={30}>Abandoned after 30m</option>
            <option value={60}>Abandoned after 1h</option>
            <option value={360}>Abandoned after 6h</option>
            <option value={1440}>Abandoned after 24h</option>
          </select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadCarts}
            disabled={loading}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadCarts} />}

      <Card className="border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <TableSkeleton rows={5} />
          ) : carts.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No matching carts"
                description="No open customer or guest carts match your current filter."
              />
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Cart activity table"
              className="overflow-x-auto"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-muted/60 text-muted-foreground border-b">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Customer / Guest</th>
                    <th className="px-4 py-2.5 font-semibold">Courses in Cart</th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">Items</th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      Cart Total
                    </th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Last Activity</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {carts.map((cart) => (
                    <tr key={cart.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{cart.customerLabel}</div>
                        {cart.customerEmail && (
                          <div className="text-[11px] text-muted-foreground">
                            {cart.customerEmail}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="max-w-[260px] truncate text-foreground">
                          {cart.items.map((i) => i.title).join(', ')}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{cart.itemCount}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums">
                        {formatBDT(cart.cartTotal)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        <div>{formatDateTimeDhaka(cart.lastActivityAt)}</div>
                        <div className="text-[10px]">{cart.inactiveMinutes}m ago</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {cart.cartStatus === 'abandoned' ? (
                          <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30">
                            Abandoned
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30">
                            Active
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <TablePagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalDocs={pagination.totalDocs}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>
    </div>
  )
}
