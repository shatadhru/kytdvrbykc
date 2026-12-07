'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { ShieldCheck, Download, Search, Loader2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { downloadCsv, printColorfulPdfReport } from '@/lib/exportUtils'
import {
  DateRangeToolbar,
  EmptyState,
  ErrorState,
  PaymentStatusBadge,
  TablePagination,
  TableSkeleton,
  formatBDT,
  formatDateTimeDhaka,
  formatNumber,
  type DatePreset,
} from './AnalyticsShared'

interface MethodSummary {
  method: string
  label: string
  verificationMode: string
  attempts: number
  successful: number
  pending: number
  failed: number
  refunded: number
  collectedAmount: number
}

interface PaymentTx {
  orderId: string
  orderNumber: string
  customerName: string
  customerEmail: string
  paymentMethod: string
  amount: number
  currency: string
  paymentStatus: string
  trxId: string
  paymentRef: string
  createdAt: string
  verifiedAt: string | null
}

export function PaymentsTab() {
  const [preset, setPreset] = useState<DatePreset>('all')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [method, setMethod] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)

  const [methods, setMethods] = useState<MethodSummary[]>([])
  const [transactions, setTransactions] = useState<PaymentTx[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: 15, totalDocs: 0, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [bkashTrxInput, setBkashTrxInput] = useState('')
  const [bkashLookupLoading, setBkashLookupLoading] = useState(false)
  const [bkashLookupResult, setBkashLookupResult] = useState<any>(null)
  const [bkashLookupError, setBkashLookupError] = useState<string | null>(null)
  const [downloadingBkash, setDownloadingBkash] = useState(false)

  const handleBkashSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bkashTrxInput.trim()) return
    setBkashLookupLoading(true)
    setBkashLookupError(null)
    setBkashLookupResult(null)
    try {
      const res = await fetch(
        `/api/v1/manage/bkash/report?trxID=${encodeURIComponent(bkashTrxInput.trim())}`,
        { cache: 'no-store' },
      )
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'bKash থেকে তথ্য পাওয়া যায়নি।')
      setBkashLookupResult(data.transaction)
    } catch (err: any) {
      setBkashLookupError(err?.message || 'bKash সার্চ ব্যর্থ হয়েছে।')
    } finally {
      setBkashLookupLoading(false)
    }
  }

  const handleDownloadBkashReport = async (format: 'pdf' | 'csv') => {
    setDownloadingBkash(true)
    try {
      const res = await fetch('/api/v1/manage/bkash/report', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'রিপোর্ট পাওয়া যায়নি।')
      const rows = Array.isArray(data.rows) ? data.rows : []
      const headers = ['ইনভয়েস', 'শিক্ষার্থী', 'ইমেইল', 'মোবাইল', 'কোর্স', 'পরিমাণ (BDT)', 'স্ট্যাটাস', 'bKash TrxID', 'PaymentID', 'তারিখ']
      const tableRows = rows.map((r: any) => [
        r.invoiceNo,
        r.customerName,
        r.customerEmail,
        r.phone || '—',
        r.courses || '—',
        `৳${Number(r.amount || 0).toLocaleString('en-IN')}`,
        r.paymentStatus,
        r.trxID || '—',
        r.paymentID || '—',
        r.createdAt ? new Date(r.createdAt).toLocaleString('bn-BD') : '—',
      ])
      if (format === 'csv') {
        downloadCsv(`bkash-report-${new Date().toISOString().slice(0, 10)}`, headers, tableRows)
      } else {
        const totalPaid = rows
          .filter((r: any) => r.paymentStatus === 'paid')
          .reduce((s: number, r: any) => s + Number(r.amount || 0), 0)
        printColorfulPdfReport({
          title: 'bKash অফিশিয়াল পেমেন্ট ও কালেকশন রিপোর্ট',
          subtitle: 'বিকাশ টোকেনাইজড চেকআউট লেনদেন বিবরণী (TrxID & PaymentID সহ)',
          accentGradient: 'linear-gradient(135deg, #be185d 0%, #e11d48 100%)',
          summaryCards: [
            { label: 'মোট bKash লেনদেন', value: String(rows.length), color: '#e11d48' },
            { label: 'মোট সফল আদায়', value: `৳${totalPaid.toLocaleString('en-IN')}`, color: '#059669' },
            { label: 'সফল পেমেন্ট', value: String(rows.filter((r: any) => r.paymentStatus === 'paid').length), color: '#16a34a' },
          ],
          columns: headers,
          rows: tableRows,
        })
      }
    } catch (err: any) {
      setBkashLookupError(err?.message || 'ডাউনলোড ব্যর্থ হয়েছে।')
    } finally {
      setDownloadingBkash(false)
    }
  }

  const loadPayments = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const params = new URLSearchParams({
        preset,
        method,
        status,
        page: String(page),
        limit: '15',
      })
      if (preset === 'custom') {
        if (customFrom) params.set('from', customFrom)
        if (customTo) params.set('to', customTo)
      }

      const res = await fetch(`/api/admin/analytics/payments?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load payment analytics')
      setMethods(json.methods || [])
      setTransactions(json.transactions || [])
      setPagination(json.pagination || { page: 1, limit: 15, totalDocs: 0, totalPages: 1 })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load payment analytics.')
    } finally {
      setLoading(false)
    }
  }, [preset, customFrom, customTo, method, status, page])

  useEffect(() => {
    loadPayments()
  }, [loadPayments])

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
        onRefresh={loadPayments}
        loading={loading}
      />

      {/* Method Breakdown Cards */}
      {methods.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {methods.map((m) => (
            <Card key={m.method} className="border-border/80">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold">{m.label}</CardTitle>
                  <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    {formatBDT(m.collectedAmount)}
                  </span>
                </div>
                <CardDescription className="flex items-center gap-1 text-[11px]">
                  <ShieldCheck className="size-3.5 text-emerald-600 shrink-0" />
                  <span>{m.verificationMode}</span>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="rounded-lg border p-2">
                    <div className="text-[10px] text-muted-foreground">Attempts</div>
                    <div className="font-bold">{formatNumber(m.attempts)}</div>
                  </div>
                  <div className="rounded-lg border p-2">
                    <div className="text-[10px] text-muted-foreground">Paid</div>
                    <div className="font-bold text-emerald-600">{formatNumber(m.successful)}</div>
                  </div>
                  <div className="rounded-lg border p-2">
                    <div className="text-[10px] text-muted-foreground">Pending</div>
                    <div className="font-bold text-amber-600">{formatNumber(m.pending)}</div>
                  </div>
                  <div className="rounded-lg border p-2">
                    <div className="text-[10px] text-muted-foreground">Failed</div>
                    <div className="font-bold text-rose-600">{formatNumber(m.failed)}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* bKash Official Report Download & Live TrxID Verification */}
      <Card className="border-pink-500/30 bg-pink-500/5">
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm sm:text-base font-bold text-foreground">
              bKash অফিশিয়াল রিপোর্ট ও লাইভ TrxID যাচাই
            </CardTitle>
            <CardDescription className="text-xs">
              bKash Tokenized Checkout Search Transaction API দিয়ে লাইভ যাচাই করুন অথবা রঙিন PDF/CSV রিপোর্ট ডাউনলোড করুন।
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={downloadingBkash}
              onClick={() => handleDownloadBkashReport('pdf')}
              className="h-8 text-xs font-bold border-pink-500/40 text-pink-600 dark:text-pink-400 hover:bg-pink-500/10 gap-1.5 cursor-pointer"
            >
              <Download className="size-3.5" />
              bKash PDF রিপোর্ট
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={downloadingBkash}
              onClick={() => handleDownloadBkashReport('csv')}
              className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
            >
              <Download className="size-3.5" />
              CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2.5">
          <form onSubmit={handleBkashSearch} className="flex flex-col sm:flex-row gap-2">
            <Input
              value={bkashTrxInput}
              onChange={(e) => setBkashTrxInput(e.target.value)}
              placeholder="bKash TrxID দিন (যেমন: BLB40A1X9Z)..."
              className="h-9 text-xs font-mono bg-background"
            />
            <Button
              type="submit"
              size="sm"
              disabled={bkashLookupLoading || !bkashTrxInput.trim()}
              className="h-9 px-4 bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold gap-1.5 shrink-0 cursor-pointer"
            >
              {bkashLookupLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
              <span>bKash API যাচাই</span>
            </Button>
          </form>
          {bkashLookupError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{bkashLookupError}</p>
          )}
          {bkashLookupResult && (
            <div className="rounded-lg border border-emerald-500/30 bg-background p-3 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div><span className="text-muted-foreground block">TrxID</span><strong>{bkashLookupResult.trxID}</strong></div>
              <div><span className="text-muted-foreground block">স্ট্যাটাস</span><strong className="text-emerald-600">{bkashLookupResult.transactionStatus}</strong></div>
              <div><span className="text-muted-foreground block">পরিমাণ</span><strong>৳{bkashLookupResult.amount} {bkashLookupResult.currency}</strong></div>
              <div><span className="text-muted-foreground block">গ্রাহক নম্বর</span><strong>{bkashLookupResult.customerMsisdn || bkashLookupResult.payerReference || '—'}</strong></div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
        <span className="text-xs font-medium text-muted-foreground">
          Payment Verification Log (credentials, PINs, and OTPs are never stored or displayed)
        </span>
        <div className="flex items-center gap-2">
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
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadPayments} />}

      <Card className="border-border/80 overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <TableSkeleton rows={6} />
          ) : transactions.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No payment transactions found"
                description="No payment records match the selected method, status, or date range."
              />
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Payment transactions table"
              className="overflow-x-auto"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-muted/60 text-muted-foreground border-b">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Order</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Customer</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Method</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Transaction ID</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Reference</th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                      Amount
                    </th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Status</th>
                    <th className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      Verification / Time
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {transactions.map((tx) => (
                    <tr key={tx.orderId} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 font-mono font-semibold whitespace-nowrap">
                        {tx.orderNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{tx.customerName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {tx.customerEmail || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 uppercase text-[11px] font-semibold text-muted-foreground whitespace-nowrap">
                        {tx.paymentMethod}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap">
                        {tx.trxId || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                        {tx.paymentRef || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap">
                        {formatBDT(tx.amount)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <PaymentStatusBadge status={tx.paymentStatus} />
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {tx.verifiedAt ? (
                          <span>Verified: {formatDateTimeDhaka(tx.verifiedAt)}</span>
                        ) : (
                          <span>Attempt: {formatDateTimeDhaka(tx.createdAt)}</span>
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
