'use client'

import React, { useEffect, useRef } from 'react'
import { ShieldCheck } from 'lucide-react'

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, any>) => string
      reset: (id: string) => void
      remove: (id: string) => void
    }
  }
}

export function CloudflareTurnstile({
  onVerify,
  className = '',
}: {
  onVerify: (token: string) => void
  className?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || ''

  useEffect(() => {
    if (!siteKey) {
      onVerify('turnstile-unconfigured')
      return
    }

    const renderWidget = () => {
      if (!containerRef.current || !window.turnstile || widgetIdRef.current) return
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: 'auto',
        callback: (token: string) => onVerify(token),
        'expired-callback': () => onVerify(''),
        'error-callback': () => onVerify(''),
      })
    }

    if (window.turnstile) {
      renderWidget()
    } else {
      const scriptId = 'cf-turnstile-script'
      let script = document.getElementById(scriptId) as HTMLScriptElement | null
      if (!script) {
        script = document.createElement('script')
        script.id = scriptId
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.async = true
        script.defer = true
        document.head.appendChild(script)
      }
      script.addEventListener('load', renderWidget)
      return () => {
        script?.removeEventListener('load', renderWidget)
      }
    }

    return () => {
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current)
        widgetIdRef.current = null
      }
    }
  }, [siteKey, onVerify])

  if (!siteKey) {
    return (
      <div
        className={`flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 ${className}`}
      >
        <ShieldCheck className="size-4 shrink-0" />
        <span>নিরাপত্তা যাচাই সক্রিয়</span>
      </div>
    )
  }

  return <div ref={containerRef} className={className} />
}
