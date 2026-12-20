'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { Logo } from '@/components/ui/Logo'
import { footerConfig } from '@/config/footer'
import { NewsletterForm } from './NewsletterForm'
import { PaymentIcons } from './PaymentIcons'
import { SiteConfig } from '@/config/site'
import { ShieldCheck } from 'lucide-react'

export interface FooterProps {
  className?: string
}

import { SocialIcons } from '@/components/basic/footer/SocialIcons'
import { useSiteSettings } from '@/components/basic/context/SiteSettingsContext'
import { WhatsAppHelplineButton } from '@/components/ui/WhatsAppIcon'

export function Footer({ className = '' }: FooterProps) {
  const currentYear = new Date().getFullYear().toString()
  const defaultCopyright = `© ${currentYear} ${SiteConfig.site.name}। সর্বস্বত্ব সংরক্ষিত।`
  const defaultTagline = SiteConfig.site.description || 'ইউনিক টিচিং মেথড - আধুনিক ও সহজ পদ্ধতিতে পাঠদান ও অনলাইন শিক্ষা প্ল্যাটফর্ম।'

  const { settings, isLoading: _settingsLoading } = useSiteSettings()

  const [copyright, setCopyright] = useState(defaultCopyright)
  const [tagline, setTagline] = useState(defaultTagline)
  const [socialLinks, setSocialLinks] = useState(footerConfig.socials)
  const [isLoading, setIsLoading] = useState(true)
  const [paymentSettings, setPaymentSettings] = useState<{
    showPaymentMethods?: boolean
    enabledMethods?: string[]
    customMethods?: any[]
  }>({
    showPaymentMethods: true,
    enabledMethods: ['visa', 'mastercard', 'amex', 'paypal'],
    customMethods: [],
  })

  // Live Site Health check (runs on mount and every 5 minutes)
  const [siteHealth, setSiteHealth] = useState<{
    status: 'checking' | 'ok' | 'degraded'
    latencyMs: number | null
    lastChecked: string | null
  }>({ status: 'checking', latencyMs: null, lastChecked: null })

  useEffect(() => {
    let active = true
    const checkHealth = async () => {
      const start = performance.now()
      try {
        const res = await fetch('/api/health', { cache: 'no-store' })
        const latencyMs = Math.round(performance.now() - start)
        if (!active) return
        if (res.ok) {
          setSiteHealth({
            status: 'ok',
            latencyMs,
            lastChecked: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }),
          })
        } else {
          setSiteHealth({
            status: 'degraded',
            latencyMs,
            lastChecked: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }),
          })
        }
      } catch {
        if (!active) return
        setSiteHealth({
          status: 'degraded',
          latencyMs: null,
          lastChecked: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }),
        })
      }
    }
    void checkHealth()
    const interval = window.setInterval(checkHealth, 5 * 60 * 1000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    if (!settings) return

    if (settings.copyright) {
      setCopyright(settings.copyright.replace('{year}', currentYear))
    }
    if (settings.footerTagline) {
      setTagline(settings.footerTagline)
    }
    if (settings.socialLinks && Array.isArray(settings.socialLinks)) {
      setSocialLinks(settings.socialLinks)
    }
    if (settings.paymentMethods) {
      setPaymentSettings({
        showPaymentMethods: settings.paymentMethods.showPaymentMethods !== false,
        enabledMethods: Array.isArray(settings.paymentMethods.enabledMethods)
          ? settings.paymentMethods.enabledMethods
          : ['visa', 'mastercard', 'amex', 'paypal'],
        customMethods: Array.isArray(settings.paymentMethods.customMethods)
          ? settings.paymentMethods.customMethods
          : [],
      })
    }
    setIsLoading(false)
  }, [settings, currentYear])

  const columnTones = [
    { pill: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500' },
    { pill: 'bg-sky-500/15 text-sky-600 dark:text-sky-400', dot: 'bg-sky-500' },
    { pill: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', dot: 'bg-amber-500' },
  ]

  return (
    <footer className={`border-t border-emerald-500/25 bg-gradient-to-b from-slate-50/90 via-card to-emerald-500/[0.04] dark:from-[#0d1420] dark:via-[#0b111a] dark:to-[#0d1824] text-muted-foreground text-xs relative overflow-hidden ${className}`}>
      {/* Colorful /dashboard-style top accent bar */}
      <div className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-emerald-500 via-sky-500 to-amber-500" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 space-y-10">
        {/* Main Grid: Brand & Newsletter + Colorful Navigation Columns */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12">
          {/* Brand & Newsletter Column */}
          <div className="md:col-span-5 space-y-5">
            <div className="flex items-center gap-3">
              <Logo href="/" size="md" />
            </div>

            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-sm">
              এখানে শুধু মুখস্থ নয়—ধারণা বুঝে শেখা, অনুশীলন এবং নিয়মিত মূল্যায়নের মাধ্যমে শিক্ষার্থীদের আত্মবিশ্বাসের সঙ্গে এগিয়ে নেওয়াই আমাদের লক্ষ্য।
            </p>

            {/* Newsletter Subscription Box */}
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] dark:bg-emerald-500/[0.07] p-4 max-w-sm space-y-2.5">
              <span className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                <span className="size-2 rounded-full bg-emerald-500" />
                যুক্ত থাকুন
              </span>
              <NewsletterForm />
            </div>
          </div>

          {/* Navigation Menu Columns with Dashboard-style Colorful Icon Pills */}
          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6 sm:gap-8">
            {footerConfig.columns.map((column, colIdx) => {
              const tone = columnTones[colIdx % columnTones.length]
              return (
                <div key={colIdx} className="space-y-3.5">
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
                    <span className={`size-2 rounded-full ${tone.dot}`} />
                    <span>{column.title}</span>
                  </h4>
                  <ul className="space-y-2">
                    {column.items.map((item, itemIdx) => {
                      const IconComponent = item.icon
                      return (
                        <li key={itemIdx}>
                          <Link
                            href={item.href}
                            target={item.external ? '_blank' : undefined}
                            rel={item.external ? 'noopener noreferrer' : undefined}
                            className="group inline-flex items-center gap-2.5 text-xs text-muted-foreground hover:text-foreground transition-colors py-0.5"
                          >
                            {IconComponent && (
                              <span className={`flex size-6 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-110 ${tone.pill}`}>
                                <IconComponent className="size-3.5" />
                              </span>
                            )}
                            <span className="group-hover:translate-x-0.5 transition-transform font-medium">
                              {item.title}
                            </span>
                            {item.badge && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                                {item.badge}
                              </span>
                            )}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
          </div>
        </div>

        {/* Divider with Payment Badges & Social Links */}
        <div className="pt-6 border-t border-border/70 flex flex-col md:flex-row items-center justify-between gap-6">
          {/* Payment Badges (Controlled from Admin) */}
          <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
            <span className="text-xs font-semibold text-foreground/85 whitespace-nowrap flex items-center gap-1.5">
              <span className="flex size-6 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="size-3.5" />
              </span>
              <span>নিরাপদ পেমেন্ট মাধ্যম:</span>
            </span>
            <PaymentIcons
              enabledMethods={paymentSettings.enabledMethods}
              customMethods={paymentSettings.customMethods}
              showPayments={paymentSettings.showPaymentMethods}
            />
          </div>

          {/* Social Links & WhatsApp Helpline */}
          <div className="flex items-center gap-3">
            <WhatsAppHelplineButton className="size-9 rounded-full" iconClassName="size-4" />
            <SocialIcons
              socialLinks={socialLinks}
              isLoading={isLoading}
              iconSize={32}
            />
          </div>
        </div>

        {/* Bottom Bar: Company Info, Copyright Text & Links */}
        <div className="pt-6 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-muted-foreground">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
            <p>{copyright}</p>
            <span className="hidden sm:inline">•</span>
            <p className="font-medium text-foreground/80">
              কোম্পানি তথ্য | ট্রেড লাইসেন্স নং : 011B-155E-TIN নম্বর : 476655532048
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/health"
              title={
                siteHealth.lastChecked
                  ? `শেষ যাচাই: ${siteHealth.lastChecked} (প্রতি ৫ মিনিটে অটো-চেক)`
                  : 'প্রতি ৫ মিনিটে অটো-চেক'
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/80 px-2.5 py-1 text-[11px] font-semibold text-foreground hover:border-emerald-500/40 transition-colors"
            >
              <span
                className={`size-2 rounded-full ${
                  siteHealth.status === 'ok'
                    ? 'bg-emerald-500'
                    : siteHealth.status === 'degraded'
                      ? 'bg-rose-500'
                      : 'bg-amber-400 animate-pulse'
                }`}
              />
              <span>
                {siteHealth.status === 'ok'
                  ? `সিস্টেম সক্রিয়${siteHealth.latencyMs !== null ? ` (${siteHealth.latencyMs}ms)` : ''}`
                  : siteHealth.status === 'degraded'
                    ? 'সিস্টেম সমস্যা'
                    : 'হেলথ চেক...'}
              </span>
            </Link>
            <span>•</span>
            <Link href="/auth/privacy" className="hover:text-foreground transition-colors">
              গোপনীয়তা নীতি
            </Link>
            <span>•</span>
            <Link href="/auth/terms" className="hover:text-foreground transition-colors">
              শর্তাবলী
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}

export default Footer
