'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { ArrowUpDown, RefreshCw, Search } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  EmptyState,
  ErrorState,
  PaymentStatusBadge,
  TablePagination,
  TableSkeleton,
  formatBDT,
  formatDateDhaka,
  formatDateTimeDhaka,
  formatNumber,
} from './AnalyticsShared'

interface CustomerRow {
  customerKey: string
  name: string
  email: string
  totalOrders: number
  totalSpent: number
  coursesPurchased: number
  courseTitles: string[]
  firstPurchaseAt: string
  lastPurchaseAt: string
}

interface CustomerOrderSummary {
  id: string
  orderNumber: string
  amount: number
  paymentMethod: string
  paymentStatus: string
  trxId: string
  createdAt: string
}

export function CustomersTab() {
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<'totalSpent' | 'totalOrders' | 'coursesPurchased' | 'lastPurchaseAt'>('totalSpent')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)

  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: 15, totalDocs: 0, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(null)
  const [customerOrders, setCustomerOrders] = useState<CustomerOrderSummary[]>([])

  const loadCustomers = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams({
        sortBy,
        sortDir,
        page: String(page),
        limit: '15',
      })
      if (search.trim()) params.set('search', search.trim())
      const res = await fetch(`/api/admin/analytics/customers?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load customers')
      setCustomers(json.customers || [])
      setPagination(json.pagination || { page: 1, limit: 15, totalDocs: 0, totalPages: 1 })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load customer analytics.')
    } finally {
      setLoading(false)
    }
  }, [search, sortBy, sortDir, page])

  useEffect(() => {
    loadCustomers()
  }, [loadCustomers])

  const openCustomerDetail = async (customerKey: string) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setSelectedCustomer(null)
    setCustomerOrders([])
    try {
      const res = await fetch(
        `/api/admin/analytics/customers?customerKey=${encodeURIComponent(customerKey)}`,
      )
      const json = await res.json()
      if (res.ok && json.customer) {
        setSelectedCustomer(json.customer)
        setCustomerOrders(json.orders || [])
      }
    } catch {
      // Handled by fallback UI when selectedCustomer remains null
    } finally {
      setDetailLoading(false)
    }
  }

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortBy(col)
      setSortDir('desc')
    }
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search customer name or email..."
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={loadCustomers}
          disabled={loading}
          className="h-8 gap-1.5 text-xs"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>
      </div>

      {error && <ErrorState message={error} onRetry={loadCustomers} />}

      <Card className="border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <TableSkeleton rows={6} />
          ) : customers.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No customers found"
                description="Customers with verified paid orders will appear here."
              />
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Customers analytics table"
              className="overflow-x-auto"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-muted/60 text-muted-foreground border-b">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Customer</th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1 text-xs font-semibold"
                        onClick={() => toggleSort('totalOrders')}
                      >
                        Orders <ArrowUpDown className="ml-1 size-3" />
                      </Button>
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1 text-xs font-semibold"
                        onClick={() => toggleSort('coursesPurchased')}
                      >
                        Courses <ArrowUpDown className="ml-1 size-3" />
                      </Button>
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1 text-xs font-semibold"
                        onClick={() => toggleSort('totalSpent')}
                      >
                        Total Spent <ArrowUpDown className="ml-1 size-3" />
                      </Button>
                    </th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">First Purchase</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1 text-xs font-semibold"
                        onClick={() => toggleSort('lastPurchaseAt')}
                      >
                        Most Recent <ArrowUpDown className="ml-1 size-3" />
                      </Button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {customers.map((c) => (
                    <tr
                      key={c.customerKey}
                      onClick={() => openCustomerDetail(c.customerKey)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{c.name}</div>
                        <div className="text-[11px] text-muted-foreground">{c.email || '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(c.totalOrders)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatNumber(c.coursesPurchased)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatBDT(c.totalSpent)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {formatDateDhaka(c.firstPurchaseAt)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {formatDateDhaka(c.lastPurchaseAt)}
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

      {/* Customer Purchase History Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">
              {selectedCustomer?.name || 'Customer Purchase History'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {selectedCustomer?.email || 'Verified order and course history'}
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <TableSkeleton rows={4} />
          ) : selectedCustomer ? (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border p-2.5">
                  <span className="text-muted-foreground block">Orders</span>
                  <span className="font-bold text-sm">{selectedCustomer.totalOrders}</span>
                </div>
                <div className="rounded-lg border p-2.5">
                  <span className="text-muted-foreground block">Courses</span>
                  <span className="font-bold text-sm">{selectedCustomer.coursesPurchased}</span>
                </div>
                <div className="rounded-lg border p-2.5">
                  <span className="text-muted-foreground block">Total Spent</span>
                  <span className="font-bold text-sm text-emerald-600">
                    {formatBDT(selectedCustomer.totalSpent)}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-1.5">Purchased Courses</h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedCustomer.courseTitles.map((title, idx) => (
                    <span
                      key={idx}
                      className="rounded-md border bg-muted/40 px-2 py-1 text-[11px] font-medium"
                    >
                      {title}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-1.5">Order History</h4>
                <div className="divide-y rounded-lg border">
                  {customerOrders.map((ord) => (
                    <div key={ord.id} className="flex items-center justify-between gap-2 p-2.5">
                      <div>
                        <div className="font-mono font-semibold">{ord.orderNumber}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatDateTimeDhaka(ord.createdAt)} · {ord.paymentMethod.toUpperCase()}
                          {ord.trxId ? ` · ${ord.trxId}` : ''}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold">{formatBDT(ord.amount)}</div>
                        <PaymentStatusBadge status={ord.paymentStatus} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <ErrorState message="Customer details unavailable." />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
