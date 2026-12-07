"use client"

import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { Download } from "lucide-react"
import { InvoiceReceiptModal, type InvoiceOrder } from "@/components/basic/dashboard/payments/InvoiceReceiptModal"

export function CheckoutReceiptButton({
  order,
  qrDataUrl,
  verifyUrl,
}: {
  order: InvoiceOrder
  qrDataUrl?: string
  verifyUrl?: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full sm:w-auto gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
      >
        <Download className="size-4" />
        <span>রসিদ ডাউনলোড করুন (PAID সিল ও QR)</span>
      </Button>
      <InvoiceReceiptModal
        order={order}
        isOpen={open}
        onClose={() => setOpen(false)}
        initialQrDataUrl={qrDataUrl}
        initialVerifyUrl={verifyUrl}
      />
    </>
  )
}
