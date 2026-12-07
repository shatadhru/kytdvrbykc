'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { ArrowUpDown, Search } from 'lucide-react'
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
  DateRangeToolbar,
  EmptyState,
  ErrorState,
  PaymentStatusBadge,
  TablePagination,
  TableSkeleton,
  formatBDT,
  formatDateTimeDhaka,
  type DatePreset,
} from './AnalyticsShared'

interface SaleRow {
  id: string
  orderNumber: string
  customerName: string
  customerEmail: string
  courses: Array<{ id: string; title: string; quantity: number }>
  amount: number
  currency: string
  paymentMethod: string
  paymentStatus: string
  orderStatus: string
  trxId: string
  createdAt: string
}

interface SaleDetail extends SaleRow {
  city: string
  paymentRef: string
  nagadSender: string
  verificationNote: string
  confirmationSmsSent: boolean
  confirmationEmailSent: boolean
  updatedAt: string
  items: Array<{ productId: string; title: string; quantity: number; unitPrice: number }>
}

export function SalesTab() {
  const [preset, setPreset] = useState<DatePreset>('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [method, setMethod] = useState('all')
  const [sortBy, setSortBy] = useState<'createdAt' | 'amount'>('createdAt')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)

  const [orders, setOrders] = useState<SaleRow[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: 15, totalDocs: 0, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<SaleDetail | null>(null)

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams({
        preset,
        status,
        method,
        sortBy,
        sortDir,
        page: String(page),
        limit: '15',
      })
      if (search.trim()) params.set('search', search.trim())
      if (preset === 'custom') {
        if (customFrom) params.set('from', customFrom)
        if (customTo) params.set('to', customTo)
      }

      const res = await fetch(`/api/admin/analytics/sales?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load orders')
      setOrders(json.orders || [])
      setPagination(json.pagination || { page: 1, limit: 15, totalDocs: 0, totalPages: 1 })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load sales history.')
    } finally {
      setLoading(false)
    }
  }, [preset, customFrom, customTo, search, status, method, sortBy, sortDir, page])

  useEffect(() => {
    loadOrders()
  }, [loadOrders])

  const openOrderDetail = async (orderId: string) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setSelectedOrder(null)
    try {
      const res = await fetch(`/api/admin/analytics/sales?orderId=${encodeURIComponent(orderId)}`)
      const json = await res.json()
      if (res.ok && json.order) {
        setSelectedOrder(json.order)
      }
    } catch {
      // Handled by fallback UI when selectedOrder remains null
    } finally {
      setDetailLoading(false)
    }
  }

  const toggleSort = (col: 'createdAt' | 'amount') => {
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
      <DateRangeToolbar
        preset={preset}
        onPresetChange={(p) => {
          setPreset(p)
          setPage(1)
        }}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFromChange={setCustomFrom}
        onCustomToChange={setCustomTo}
        onRefresh={loadOrders}
        loading={loading}
      />

      {/* Search & Filter Row */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search order ID, customer, email, or TrxID..."
            className="h-8 pl-8 text-xs"
          />
        </div>

        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
          aria-label="Filter by payment status"
          className="h-8 rounded-md border bg-background px-2.5 text-xs font-medium"
        >
          <option value="all">All Statuses</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>

        <select
          value={method}
          onChange={(e) => {
            setMethod(e.target.value)
            setPage(1)
          }}
          aria-label="Filter by payment method"
          className="h-8 rounded-md border bg-background px-2.5 text-xs font-medium"
        >
          <option value="all">All Methods</option>
          <option value="bkash">bKash</option>
          <option value="nagad">Nagad</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={loadOrders} />}

      <Card className="border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <TableSkeleton rows={6} />
          ) : orders.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No orders found"
                description="Try adjusting your search query, payment status, or date range."
              />
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Sales orders table"
              className="overflow-x-auto"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-muted/60 text-muted-foreground border-b">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Order</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Customer</th>
                    <th className="px-4 py-2.5 font-semibold">Courses</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1 text-xs font-semibold"
                        onClick={() => toggleSort('amount')}
                      >
                        Amount <ArrowUpDown className="ml-1 size-3" />
                      </Button>
                    </th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Method</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Status</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">TrxID</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1 text-xs font-semibold"
                        onClick={() => toggleSort('createdAt')}
                      >
                        Date <ArrowUpDown className="ml-1 size-3" />
                      </Button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {orders.map((order) => (
                    <tr
                      key={order.id}
                      onClick={() => openOrderDetail(order.id)}
                      className="cursor-pointer hover:bg-muted/40 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-foreground whitespace-nowrap">
                        {order.orderNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground truncate max-w-[160px]">
                          {order.customerName}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate max-w-[160px]">
                          {order.customerEmail || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="max-w-[220px] truncate text-foreground">
                          {order.courses.map((c) => c.title).join(', ') || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold whitespace-nowrap">
                        {formatBDT(order.amount)}
                      </td>
                      <td className="px-4 py-3 uppercase text-[11px] font-semibold text-muted-foreground whitespace-nowrap">
                        {order.paymentMethod}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                        {order.trxId || '—'}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {formatDateTimeDhaka(order.createdAt)}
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

      {/* Order Detail Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">
              {selectedOrder ? `Order ${selectedOrder.orderNumber}` : 'Order Details'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Verified order summary, purchased courses, and payment reference
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <TableSkeleton rows={4} />
          ) : selectedOrder ? (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3">
                <div>
                  <span className="text-muted-foreground block">Customer</span>
                  <span className="font-semibold text-foreground">{selectedOrder.customerName}</span>
                  <span className="block text-muted-foreground">{selectedOrder.customerEmail}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Payment Status</span>
                  <div className="mt-0.5 flex items-center gap-2">
                    <PaymentStatusBadge status={selectedOrder.paymentStatus} />
                    <span className="uppercase text-[11px] font-semibold">
                      {selectedOrder.paymentMethod}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground block">Transaction ID</span>
                  <span className="font-mono font-semibold">{selectedOrder.trxId || '—'}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Payment Reference</span>
                  <span className="font-mono">{selectedOrder.paymentRef || '—'}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Created (Dhaka)</span>
                  <span>{formatDateTimeDhaka(selectedOrder.createdAt)}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Updated (Dhaka)</span>
                  <span>{formatDateTimeDhaka(selectedOrder.updatedAt)}</span>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-2">Purchased Items</h4>
                <div className="divide-y rounded-lg border">
                  {selectedOrder.items.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <span className="font-medium text-foreground">{item.title}</span>
                        <span className="ml-2 text-muted-foreground">× {item.quantity}</span>
                      </div>
                      <span className="font-semibold">{formatBDT(item.unitPrice * item.quantity)}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between bg-muted/30 px-3 py-2 font-bold">
                    <span>Total Paid</span>
                    <span>{formatBDT(selectedOrder.amount)}</span>
                  </div>
                </div>
              </div>

              {selectedOrder.verificationNote && (
                <div className="rounded-lg border p-3">
                  <span className="text-muted-foreground block mb-1">Admin Verification Note</span>
                  <p className="text-foreground">{selectedOrder.verificationNote}</p>
                </div>
              )}
            </div>
          ) : (
            <ErrorState message="Order details unavailable." />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
