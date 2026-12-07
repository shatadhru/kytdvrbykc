import React from 'react'
import Link from 'next/link'
import { getPayload } from 'payload'
import config from '@payload-config'
import Header from '@/components/basic/header'
import { Footer } from '@/components/basic/footer'
import { CheckCircle2, Activity, Server, Database, Clock, ArrowLeft } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

export const dynamic = 'force-dynamic'

export default async function HealthPage() {
  const start = Date.now()
  let dbHealthy = false
  let dbLatencyMs = 0

  try {
    const payload = await getPayload({ config })
    await payload.find({
      collection: 'products',
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    dbHealthy = true
    dbLatencyMs = Date.now() - start
  } catch {
    dbHealthy = false
    dbLatencyMs = Date.now() - start
  }

  const uptimeSec = Math.floor(process.uptime())
  const hours = Math.floor(uptimeSec / 3600)
  const mins = Math.floor((uptimeSec % 3600) / 60)
  const secs = uptimeSec % 60

  return (
    <>
      <Header />
      <main className="min-h-[70vh] bg-background text-foreground py-10 sm:py-16 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Activity className="size-5 text-emerald-500" />
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  সিস্টেম হেলথ স্ট্যাটাস
                </h1>
                <Badge className={dbHealthy ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}>
                  {dbHealthy ? 'সচল (Operational)' : 'সমস্যা (Degraded)'}
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground">
                প্ল্যাটফর্মের সার্ভার, ডাটাবেজ এবং API-এর রিয়েল-টাইম অবস্থা।
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" />
              <span>হোমে ফিরুন</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">ওয়েব সার্ভার</span>
                <Server className="size-4 text-emerald-500" />
              </div>
              <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-4" />
                <span>সক্রিয় (200 OK)</span>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">ডাটাবেজ (MongoDB)</span>
                <Database className="size-4 text-sky-500" />
              </div>
              <div className="text-sm font-bold text-foreground">
                {dbHealthy ? `সংযুক্ত (${dbLatencyMs} ms)` : 'সংযোগ বিচ্ছিন্ন'}
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground">আপটাইম (Uptime)</span>
                <Clock className="size-4 text-amber-500" />
              </div>
              <div className="text-sm font-bold tabular-nums text-foreground">
                {hours}ঘ {mins}মি {secs}সে
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/25 p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>API এন্ডপয়েন্ট: <code className="font-mono text-foreground">/api/health</code></span>
            <span>সর্বশেষ যাচাই: {new Date().toLocaleString('bn-BD')}</span>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
