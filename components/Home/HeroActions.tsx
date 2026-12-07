'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useSiteSettings } from '@/components/basic/context/SiteSettingsContext'
import { ArrowRight, PlayCircle, Loader2, ShieldCheck, CheckCircle2 } from 'lucide-react'

function extractYouTubeId(urlOrId?: string): string | null {
  if (!urlOrId) return null
  const str = urlOrId.trim()
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str
  const match = str.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/,
  )
  return match ? match[1] : null
}

export function HeroActions() {
  const router = useRouter()
  const { settings } = useSiteSettings()
  const [navLoading, setNavLoading] = useState(false)
  const [guideLoading, setGuideLoading] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)

  const guide = (settings as any)?.coursePurchaseGuide
  const videoId = extractYouTubeId(guide?.youtubeUrl || '')
  const guideTitle = guide?.title || 'কোর্স কেনার সহজ নিয়ম ও ভিডিও নির্দেশিকা'

  const handleGoCourses = () => {
    setNavLoading(true)
    router.push('/courses')
  }

  const handleOpenGuide = () => {
    setGuideLoading(true)
    if (videoId) {
      setGuideOpen(true)
      setGuideLoading(false)
    } else {
      router.push('/courses')
    }
  }

  return (
    <>
      <div className="mt-5 flex flex-wrap justify-center gap-3 sm:gap-4">
        <div className="relative inline-flex overflow-hidden rounded-xl p-[1.5px] shadow-lg shadow-red-950/60 transition-transform duration-300 hover:-translate-y-0.5">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[-120%] bg-[conic-gradient(from_0deg,transparent_0_260deg,#fca5a5_300deg,#ffffff_330deg,transparent_360deg)] animate-[border-spin_3.2s_linear_infinite] motion-reduce:animate-none"
          />
          <Button
            type="button"
            size="lg"
            disabled={navLoading}
            onClick={handleGoCourses}
            className="group relative overflow-hidden h-11 sm:h-12 rounded-[10.5px] bg-red-600 hover:bg-red-500 text-white font-bold text-xs sm:text-sm active:translate-y-0.5 transition-all duration-300 px-6 cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent animate-[shimmer_2.6s_infinite] motion-reduce:animate-none"
            />
            <span className="relative z-10 flex items-center gap-2">
              <span>প্রিমিয়াম ও ফ্রি কোর্সসমূহ</span>
              {navLoading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
              )}
            </span>
          </Button>
        </div>

        <div className="relative inline-flex overflow-hidden rounded-xl p-[1.5px] shadow-sm transition-transform duration-300 hover:-translate-y-0.5">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[-120%] bg-[conic-gradient(from_180deg,transparent_0_250deg,#ef4444_300deg,#fca5a5_330deg,transparent_360deg)] animate-[border-spin_4.2s_linear_infinite] motion-reduce:animate-none"
          />
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={guideLoading}
            onClick={handleOpenGuide}
            className="relative h-11 sm:h-12 rounded-[10.5px] border-0 bg-neutral-950/90 hover:bg-red-600 hover:text-white text-red-100 font-semibold text-xs sm:text-sm backdrop-blur-md transition-all px-5 cursor-pointer flex items-center gap-2"
          >
            {guideLoading ? (
              <Loader2 className="size-4 animate-spin text-red-400" />
            ) : (
              <PlayCircle className="size-4 text-red-400" />
            )}
            <span>কোর্সে ভর্তি প্রক্রিয়া</span>
          </Button>
        </div>
      </div>

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="sm:max-w-3xl p-0 overflow-hidden bg-background border-border">
          <DialogHeader className="px-5 py-4 border-b border-border bg-muted/40">
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <PlayCircle className="size-5 text-emerald-500" />
              <span>{guideTitle}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="p-4 sm:p-5 space-y-4">
            {videoId && (
              <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black border border-border shadow-md">
                <iframe
                  src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`}
                  title={guideTitle}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-lg border border-border bg-card p-3 flex items-center gap-2">
                <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                <span>পছন্দের কোর্স সিলেক্ট করে &apos;ভর্তি হোন&apos; বাটনে ক্লিক করুন</span>
              </div>
              <div className="rounded-lg border border-border bg-card p-3 flex items-center gap-2">
                <ShieldCheck className="size-4 text-sky-500 shrink-0" />
                <span>বিকাশ বা নগদের মাধ্যমে নিরাপদ পেমেন্ট সম্পন্ন করুন</span>
              </div>
              <div className="rounded-lg border border-border bg-card p-3 flex items-center gap-2">
                <PlayCircle className="size-4 text-indigo-500 shrink-0" />
                <span>তাৎক্ষণিক ড্যাশবোর্ডে ক্লাসরুম ও আর্কাইভ আনলক হয়ে যাবে</span>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
