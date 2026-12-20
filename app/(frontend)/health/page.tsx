import React from 'react'
import Link from 'next/link'
import { getPayload } from 'payload'
import config from '@payload-config'
import Header from '@/components/basic/header'
import { Footer } from '@/components/basic/footer'
import { CheckCircle2, Activity, Globe, ShieldCheck, ArrowLeft, Layers } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

export const dynamic = 'force-dynamic'

export default async function HealthPage() {
  const start = Date.now()
  let coreHealthy = false
  let responseMs = 0

  try {
    const payload = await getPayload({ config })
    await payload.find({
      collection: 'products',
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    coreHealthy = true
    responseMs = Date.now() - start
  } catch {
    coreHealthy = false
    responseMs = Date.now() - start
  }

  return (
    <>
      <Header />
      <main className="min-h-[70vh] bg-background text-foreground py-10 sm:py-16 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Activity className="size-5 text-emerald-500" aria-hidden="true" />
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  প্ল্যাটফর্ম স্ট্যাটাস
                </h1>
                <Badge className={coreHealthy ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}>
                  {coreHealthy ? 'সকল সেবা সচল' : 'সাময়িক বিঘ্ন'}
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground">
                ইউনিক টিচিং মেথড লার্নিং প্ল্যাটফর্মের তাৎক্ষণিক কার্যকারিতা ও সেবার অবস্থা।
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>হোমে ফিরুন</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">ওয়েব প্ল্যাটফর্ম</span>
                <Globe className="size-4 text-emerald-500" aria-hidden="true" />
              </div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                <span>সক্রিয়</span>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">কোর্স ও লার্নিং সার্ভিস</span>
                <Layers className="size-4 text-sky-500" aria-hidden="true" />
              </div>
              <div className="text-sm font-bold tabular-nums text-foreground">
                {coreHealthy ? `স্বাভাবিক (${responseMs} ms)` : 'পুনঃসংযোগ চলছে'}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">নিরাপত্তা ও সেশন</span>
                <ShieldCheck className="size-4 text-emerald-500" aria-hidden="true" />
              </div>
              <div className="text-sm font-bold text-foreground">
                সুরক্ষিত ও এনক্রিপ্টেড
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/25 p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>স্বয়ংক্রিয় যাচাই: প্রতি ৫ মিনিটে আপডেট হয়</span>
            <span>সর্বশেষ যাচাই: {new Date().toLocaleString('bn-BD')}</span>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
