"use client"

import React, { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Printer,
  X,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
  GraduationCap,
  Mail,
  Phone,
  Globe,
  Download,
  QrCode,
} from "lucide-react"
import { SiteConfig } from "@/config/site"
import { escapeHtml, printHtmlDocument } from "@/lib/exportUtils"

export interface InvoiceOrder {
  id: string
  createdAt: string
  amount: number
  currency?: string
  paymentMethod?: string
  paymentStatus?: "pending" | "paid" | "failed" | string
  status?: string
  customerEmail?: string
  customer?: any
  shippingAddress?: {
    firstName?: string
    lastName?: string
    phone?: string
    addressLine1?: string
    city?: string
    postalCode?: string
    country?: string
  }
  items?: Array<{
    product?: any
    quantity?: number
  }>
  bkash?: {
    paymentID?: string
    trxID?: string
  }
  nagad?: {
    manualTrxId?: string
    senderNumber?: string
  }
}

interface InvoiceReceiptModalProps {
  order: InvoiceOrder | null
  isOpen: boolean
  onClose: () => void
  initialQrDataUrl?: string
  initialVerifyUrl?: string
}

export function InvoiceReceiptModal({
  order,
  isOpen,
  onClose,
  initialQrDataUrl,
  initialVerifyUrl,
}: InvoiceReceiptModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>(initialQrDataUrl || "")
  const [verifyUrl, setVerifyUrl] = useState<string>(initialVerifyUrl || "")

  useEffect(() => {
    if (initialQrDataUrl) setQrDataUrl(initialQrDataUrl)
    if (initialVerifyUrl) setVerifyUrl(initialVerifyUrl)
  }, [initialQrDataUrl, initialVerifyUrl])

  useEffect(() => {
    if (!isOpen || !order?.id || initialQrDataUrl) return
    let cancelled = false
    fetch(`/api/user/receipt-token?orderId=${encodeURIComponent(order.id)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d?.success && d.qrDataUrl) {
          setQrDataUrl(d.qrDataUrl)
          if (d.verifyUrl) setVerifyUrl(d.verifyUrl)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [isOpen, order?.id, initialQrDataUrl])

  if (!order) return null

  const invoiceNumber = `UTM-${String(order.id).slice(-8).toUpperCase()}`
  const isPaid = order.paymentStatus === "paid" || order.status === "completed"
  const isPending = order.paymentStatus === "pending" || order.status === "processing"
  const isFailed = order.paymentStatus === "failed" || order.status === "cancelled"

  const customerName =
    order.shippingAddress?.firstName
      ? `${order.shippingAddress.firstName} ${order.shippingAddress.lastName || ""}`.trim()
      : typeof order.customer === "object" && order.customer?.name
      ? order.customer.name
      : "সম্মানিত শিক্ষার্থী"

  const customerEmail =
    order.customerEmail ||
    (typeof order.customer === "object" ? order.customer?.email : "") ||
    "N/A"

  const customerPhone =
    order.shippingAddress?.phone ||
    order.nagad?.senderNumber ||
    (typeof order.customer === "object" ? order.customer?.phone : "") ||
    "—"

  const formattedDateEn = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—"

  const formattedDateBn = order.createdAt
    ? new Date(order.createdAt).toLocaleDateString("bn-BD", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "—"

  const paymentMethodLabel =
    order.amount === 0
      ? "বিনামূল্যে (Free Enrollment)"
      : order.paymentMethod === "bkash"
      ? "bKash (অটো পেমেন্ট)"
      : order.paymentMethod === "nagad"
      ? "নগদ (ম্যানুয়াল ভেরিফিকেশন)"
      : (order.paymentMethod || "অনলাইন").toUpperCase()

  const trxId =
    order.bkash?.trxID ||
    order.nagad?.manualTrxId ||
    order.bkash?.paymentID ||
    (order.amount === 0 ? "FREE-DISCOUNT-100" : "অপেক্ষমাণ")

  const items = Array.isArray(order.items) ? order.items : []

  const handlePrint = () => {
    const statusTitle = isPaid
      ? "PAID • পরিশোধিত"
      : isFailed
      ? "FAILED • পেমেন্ট ব্যর্থ"
      : "PENDING • অপেক্ষমাণ"
    const statusColor = isPaid ? "#059669" : isFailed ? "#dc2626" : "#d97706"
    const statusBg = isPaid ? "#ecfdf5" : isFailed ? "#fef2f2" : "#fffbeb"

    const itemsRows =
      items.length > 0
        ? items
            .map((item: any, idx: number) => {
              const title =
                typeof item.product === "object" && item.product?.title
                  ? item.product.title
                  : "কোর্স এনরোলমেন্ট"
              const qty = item.quantity || 1
              return `<tr>
                <td>${idx + 1}</td>
                <td>${escapeHtml(title)}</td>
                <td style="text-align:center">${qty}</td>
                <td style="text-align:right;font-weight:700">৳${Number(order.amount || 0).toLocaleString("en-IN")}</td>
              </tr>`
            })
            .join("")
        : `<tr>
            <td>1</td>
            <td>কোর্স এনরোলমেন্ট</td>
            <td style="text-align:center">1</td>
            <td style="text-align:right;font-weight:700">৳${Number(order.amount || 0).toLocaleString("en-IN")}</td>
          </tr>`

    const html = `<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <title>Receipt ${escapeHtml(invoiceNumber)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: 'Segoe UI', 'Noto Sans Bengali', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; background: #fff; }
    .card { border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; }
    .header { background: linear-gradient(135deg, #064e3b 0%, #0369a1 100%); color: #fff; padding: 22px 24px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 800; }
    .header p { margin: 4px 0 0; font-size: 12px; opacity: 0.9; }
    .contact { text-align: right; font-size: 11px; line-height: 1.6; opacity: 0.95; }
    .body { padding: 22px 24px; }
    .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; margin-bottom: 18px; font-size: 11px; }
    .meta-label { color: #64748b; font-weight: 600; }
    .meta-val { color: #0f172a; font-weight: 800; font-size: 13px; margin-top: 2px; }
    .customer { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 18px; font-size: 12px; background: #f8fafc; padding: 12px 14px; border-radius: 10px; border: 1px solid #e2e8f0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 12px; }
    thead th { background: #0f172a; color: #fff; padding: 10px 12px; text-align: left; }
    tbody td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
    .total-box { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-radius: 10px; background: ${statusBg}; border: 2px solid ${statusColor}; }
    .seal { border: 3px double ${statusColor}; color: ${statusColor}; padding: 8px 16px; border-radius: 10px; font-weight: 900; font-size: 13px; letter-spacing: 0.06em; }
    .footer { margin-top: 16px; padding-top: 12px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <h1>${escapeHtml(SiteConfig.site.name)}</h1>
        <p>${escapeHtml(SiteConfig.site.tagline)}</p>
      </div>
      <div class="contact">
        <div>delowarsir.io</div>
        <div>support@uniqueteachingmethod.com</div>
        <div>+880 1832-840909</div>
      </div>
    </div>
    <div class="body">
      <div class="meta">
        <div><div class="meta-label">ইনভয়েস নম্বর</div><div class="meta-val">${escapeHtml(invoiceNumber)}</div></div>
        <div><div class="meta-label">তারিখ</div><div class="meta-val">${escapeHtml(formattedDateEn)}</div></div>
        <div><div class="meta-label">পেমেন্ট মাধ্যম</div><div class="meta-val">${escapeHtml(paymentMethodLabel)}</div></div>
        <div><div class="meta-label">TrxID / রেফারেন্স</div><div class="meta-val">${escapeHtml(trxId)}</div></div>
      </div>
      <div class="customer">
        <div><strong>শিক্ষার্থী:</strong> ${escapeHtml(customerName)}<br/><strong>ইমেইল:</strong> ${escapeHtml(customerEmail)}</div>
        <div><strong>মোবাইল:</strong> ${escapeHtml(customerPhone)}<br/><strong>তারিখ (বাংলা):</strong> ${escapeHtml(formattedDateBn)}</div>
      </div>
      <table>
        <thead>
          <tr><th>#</th><th>কোর্স / বিবরণ</th><th style="text-align:center">পরিমাণ</th><th style="text-align:right">মূল্য</th></tr>
        </thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <div class="total-box">
        <div>
          <div style="font-size:11px;color:#475569;font-weight:600;">সর্বমোট পরিশোধযোগ্য</div>
          <div style="font-size:22px;font-weight:900;color:#0f172a;">৳${Number(order.amount || 0).toLocaleString("en-IN")}</div>
        </div>
        <div style="display:flex;align-items:center;gap:14px;">
          ${qrDataUrl ? `<div style="text-align:center;"><img src="${qrDataUrl}" alt="Verify QR" style="width:78px;height:78px;border:1px solid #cbd5e1;border-radius:8px;padding:3px;background:#fff;" /><div style="font-size:9px;color:#475569;margin-top:2px;">Scan to Verify</div></div>` : ""}
          <div class="seal">${escapeHtml(statusTitle)}</div>
        </div>
      </div>
      <div class="footer">
        <span>কোম্পানি তথ্য | ট্রেড লাইসেন্স নং : 011B-155E | TIN নম্বর : 476655532048</span>
        <span>কম্পিউটার জেনারেটেড ডিজিটাল রসিদ</span>
      </div>
    </div>
  </div>
</body>
</html>`

    printHtmlDocument(html)
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto p-0 border-border shadow-2xl">
        <style dangerouslySetInnerHTML={{
          __html: `
            @media print {
              body * {
                visibility: hidden !important;
              }
              #printable-invoice, #printable-invoice * {
                visibility: visible !important;
              }
              #printable-invoice {
                position: fixed !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 24px !important;
                background: white !important;
                color: black !important;
                box-shadow: none !important;
                border: none !important;
                z-index: 999999 !important;
              }
              .no-print {
                display: none !important;
              }
            }
          `
        }} />

        <div className="p-6 md:p-8 space-y-6 bg-card text-card-foreground" id="printable-invoice">
          {/* Header with Branding */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <div className="size-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-lg border border-primary/20">
                  <GraduationCap className="size-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-foreground tracking-tight">
                    {SiteConfig.site.name}
                  </h2>
                  <p className="text-xs text-muted-foreground font-medium">
                    {SiteConfig.site.tagline}
                  </p>
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right space-y-0.5 text-xs text-muted-foreground">
              <div className="flex items-center sm:justify-end gap-1.5">
                <Globe className="size-3.5 text-primary" />
                <span className="font-mono">uniqueteachingmethod.com</span>
              </div>
              <div className="flex items-center sm:justify-end gap-1.5">
                <Mail className="size-3.5 text-primary" />
                <span>support@uniqueteachingmethod.com</span>
              </div>
              <div className="flex items-center sm:justify-end gap-1.5">
                <Phone className="size-3.5 text-primary" />
                <span>+880 1832-840909</span>
              </div>
            </div>
          </div>

          {/* Invoice Meta Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-muted/40 border text-xs">
            <div>
              <p className="text-muted-foreground font-medium">ইনভয়েস নম্বর</p>
              <p className="font-mono font-bold text-foreground text-sm mt-0.5">
                {invoiceNumber}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground font-medium">তারিখ</p>
              <p className="font-semibold text-foreground text-sm mt-0.5">
                {formattedDateEn}
              </p>
              <p className="text-[10px] text-muted-foreground">({formattedDateBn})</p>
            </div>
            <div>
              <p className="text-muted-foreground font-medium">পেমেন্ট মেথড</p>
              <p className="font-semibold text-foreground text-sm mt-0.5">
                {paymentMethodLabel}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground font-medium">স্ট্যাটাস</p>
              <div className="mt-1">
                {isPaid && (
                  <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                    <CheckCircle2 className="size-3 mr-1" />
                    পরিশোধিত (Paid)
                  </Badge>
                )}
                {isPending && (
                  <Badge variant="outline" className="border-amber-500 text-amber-600 font-semibold">
                    <Clock className="size-3 mr-1" />
                    অপেক্ষমাণ (Pending)
                  </Badge>
                )}
                {isFailed && (
                  <Badge variant="destructive" className="font-semibold">
                    <AlertCircle className="size-3 mr-1" />
                    ব্যর্থ (Failed)
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Student & Trx Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-lg border bg-background/50 space-y-1">
              <p className="font-semibold text-foreground text-xs uppercase tracking-wider text-muted-foreground">
                শিক্ষার্থীর তথ্য (Bill To)
              </p>
              <p className="font-bold text-sm text-foreground">{customerName}</p>
              <p className="text-muted-foreground">{customerEmail}</p>
              <p className="text-muted-foreground">মোবাইল: {customerPhone}</p>
            </div>

            <div className="p-3.5 rounded-lg border bg-background/50 space-y-1">
              <p className="font-semibold text-foreground text-xs uppercase tracking-wider text-muted-foreground">
                লেনদেন সংক্রান্ত তথ্য (Transaction Details)
              </p>
              <p className="text-muted-foreground">
                ট্রানজেকশন আইডি:{" "}
                <span className="font-mono font-bold text-foreground select-all">
                  {trxId}
                </span>
              </p>
              <p className="text-muted-foreground">
                অর্ডার আইডি: <span className="font-mono">{order.id}</span>
              </p>
              <p className="text-muted-foreground">
                কোর্স এনরোলমেন্ট:{" "}
                <span className="font-semibold text-foreground">
                  {isPaid ? "সক্রিয় (Active)" : isPending ? "যাচাই চলছে (Reviewing)" : "নিষ্ক্রিয়"}
                </span>
              </p>
            </div>
          </div>

          {/* Purchased Items Table & Watermark */}
          <div className="relative overflow-hidden rounded-xl border">
            {/* PAID Stamp Watermark */}
            {isPaid && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-10 select-none"
                aria-hidden="true"
              >
                <div className="border-8 border-emerald-600 text-emerald-600 font-black text-6xl tracking-widest px-8 py-3 rounded-2xl rotate-[-15deg] uppercase">
                  PAID
                </div>
              </div>
            )}

            <table className="w-full text-left text-xs">
              <thead className="bg-muted/70 border-b text-muted-foreground font-semibold">
                <tr>
                  <th className="py-2.5 px-3">বিবরণ / কোর্স</th>
                  <th className="py-2.5 px-3 text-center">পরিমাণ</th>
                  <th className="py-2.5 px-3 text-right">মূল্য (৳)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.length > 0 ? (
                  items.map((item, idx) => {
                    const productObj =
                      typeof item.product === "object" && item.product !== null
                        ? item.product
                        : null
                    const title =
                      productObj?.title ||
                      productObj?.name ||
                      productObj?.courseName ||
                      "কোর্স এনরোলমেন্ট"
                    const unitPrice =
                      Number(productObj?.priceInBDT) ||
                      Number(productObj?.price) ||
                      (items.length === 1 ? order.amount : 0)
                    const qty = item.quantity || 1

                    return (
                      <tr key={idx} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-3">
                          <p className="font-semibold text-foreground text-sm">{title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            লাইফটাইম ক্লাসরুম ও ভিডিও অ্যাক্সেস
                          </p>
                        </td>
                        <td className="py-3 px-3 text-center font-medium">{qty}</td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-sm">
                          ৳{(unitPrice * qty).toLocaleString("en-US")}
                        </td>
                      </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td className="py-3 px-3">
                      <p className="font-semibold text-foreground">কোর্স এনরোলমেন্ট</p>
                      <p className="text-[11px] text-muted-foreground">
                        লাইফটাইম ক্লাসরুম অ্যাক্সেস
                      </p>
                    </td>
                    <td className="py-3 px-3 text-center font-medium">১</td>
                    <td className="py-3 px-3 text-right font-mono font-semibold">
                      ৳{Number(order.amount || 0).toLocaleString("en-US")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Total Footer */}
            <div className="p-4 bg-muted/40 border-t space-y-1.5 text-xs">
              <div className="flex justify-between font-bold text-sm text-foreground pt-1">
                <span>সর্বমোট পরিশোধিত অর্থ:</span>
                <span className="text-primary font-mono text-base">
                  ৳{Number(order.amount || 0).toLocaleString("en-US")}
                </span>
              </div>
            </div>
          </div>

          {/* Official Paid Seal & QR Code Verification */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl border bg-muted/20">
            {/* QR Code */}
            <div className="flex items-center gap-3">
              <div className="size-16 rounded-lg border bg-white p-1 flex items-center justify-center shadow-xs shrink-0">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(`https://delowarsir.io/verify/invoice/${invoiceNumber}`)}`}
                  alt="Invoice QR Code"
                  className="size-full object-contain"
                />
              </div>
              <div className="space-y-0.5 text-left">
                <p className="text-xs font-bold text-foreground flex items-center gap-1">
                  <QrCode className="size-3.5 text-primary" />
                  ডিজিটাল যাচাইকরণ (QR Code)
                </p>
                <p className="text-[10px] text-muted-foreground">
                  মোবাইল দিয়ে স্ক্যান করে ইনভয়েসের সত্যতা যাচাই করুন
                </p>
                <p className="text-[9px] font-mono text-muted-foreground/80">
                  ID: {invoiceNumber}
                </p>
              </div>
            </div>

            {/* Official Paid / Failed / Pending Seal */}
            {isPaid ? (
              <div className="relative border-4 border-double border-emerald-600 dark:border-emerald-500 rounded-xl px-4 py-2 text-center rotate-[-4deg] shadow-xs bg-emerald-500/10 shrink-0">
                <div className="flex items-center justify-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-black text-sm tracking-widest uppercase">
                  <CheckCircle2 className="size-4" />
                  <span>PAID • পরিশোধিত</span>
                </div>
                <p className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 tracking-wider uppercase mt-0.5">
                  UNIQUE TEACHING METHOD
                </p>
              </div>
            ) : isFailed ? (
              <div className="relative border-4 border-double border-rose-600 dark:border-rose-500 rounded-xl px-4 py-2 text-center rotate-[-4deg] shadow-xs bg-rose-500/10 shrink-0">
                <div className="flex items-center justify-center gap-1.5 text-rose-600 dark:text-rose-400 font-black text-sm tracking-widest uppercase">
                  <AlertCircle className="size-4" />
                  <span>FAILED • ব্যর্থ</span>
                </div>
                <p className="text-[9px] font-bold text-rose-700 dark:text-rose-400 tracking-wider uppercase mt-0.5">
                  PAYMENT UNSUCCESSFUL
                </p>
              </div>
            ) : (
              <div className="border-2 border-dashed border-amber-500 rounded-xl px-3 py-1.5 text-center text-amber-600 text-xs font-bold shrink-0">
                {paymentMethodLabel} — অপেক্ষমাণ
              </div>
            )}
          </div>

          {/* Footer note & QR Verification */}
          <div className="pt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] text-muted-foreground border-t">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
              <span>এটি কম্পিউটার জেনারেটেড ডিজিটাল ইনভয়েস। QR স্ক্যান করে পাবলিক ভেরিফিকেশন করা যাবে।</span>
            </div>
            {qrDataUrl ? (
              <a
                href={verifyUrl || "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-lg border border-border bg-white p-1.5 shrink-0"
                title="QR স্ক্যান করে রসিদ যাচাই করুন"
              >
                <img src={qrDataUrl} alt="Receipt QR Code" className="size-16 rounded" />
                <span className="text-[10px] font-semibold text-slate-700 pr-1">Scan to<br />Verify</span>
              </a>
            ) : (
              <span className="font-mono text-[10px]">SCALVIO GUARD Verified</span>
            )}
          </div>
        </div>

        {/* Modal Action Buttons (Hidden on Print) */}
        <DialogFooter className="no-print p-4 bg-muted/30 border-t flex flex-row items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="cursor-pointer"
          >
            <X className="size-4 mr-1.5" />
            বন্ধ করুন
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shadow-sm gap-1.5"
          >
            <Download className="size-4" />
            <span>ইনভয়েস ডাউনলোড / প্রিন্ট (PDF)</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default InvoiceReceiptModal

