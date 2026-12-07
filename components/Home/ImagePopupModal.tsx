'use client'

import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'

interface PopupData {
  id?: string
  isActive: boolean
  imageUrl: string
  linkUrl?: string
}

export function ImagePopupModal() {
  const [popup, setPopup] = useState<PopupData | null>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    try {
      if (sessionStorage.getItem('utm_image_popup_dismissed') === '1') return
    } catch {
      // ignore
    }

    let active = true
    fetch('/api/v1/manage/popup', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.success || !data.popup?.isActive || !data.popup?.imageUrl) return
        setPopup(data.popup)
        setOpen(true)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [])

  const handleClose = () => {
    setOpen(false)
    try {
      sessionStorage.setItem('utm_image_popup_dismissed', '1')
    } catch {
      // ignore
    }
  }

  if (!open || !popup?.imageUrl) return null

  const imgEl = (
    <img
      src={popup.imageUrl}
      alt="Announcement"
      className="w-full h-auto max-h-[80dvh] object-contain rounded-2xl shadow-2xl"
    />
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Announcement Popup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={handleClose}
    >
      <div
        className="relative max-w-lg w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close popup"
          className="absolute -top-3 -right-3 z-10 size-8 rounded-full bg-background text-foreground border border-border shadow-md flex items-center justify-center hover:bg-muted cursor-pointer"
        >
          <X className="size-4" />
        </button>

        {popup.linkUrl ? (
          <a
            href={popup.linkUrl}
            target={popup.linkUrl.startsWith('http') ? '_blank' : undefined}
            rel={popup.linkUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
            onClick={handleClose}
            className="block"
          >
            {imgEl}
          </a>
        ) : (
          imgEl
        )}
      </div>
    </div>
  )
}
