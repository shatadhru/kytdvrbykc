"use client"

import React, { useEffect, useRef, useState } from "react"
import {
  CheckCircleBoldDuotone,
  CloseCircleBoldDuotone,
  PlayCircleBoldDuotone,
  VideoLibraryBoldDuotone,
} from "solar-icon-set"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { parseVideoSource } from "@/lib/manageCourseValidation"
import { cn } from "@/lib/utils"

function formatDurationSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return ""
  const mins = Math.max(1, Math.round(totalSeconds / 60))
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h > 0 && m > 0) return `${h}h ${m}m`
  if (h > 0) return `${h}h`
  return `${m}m`
}

interface VideoPreviewPlayerProps {
  value?: string | null
  title?: string
  defaultOpen?: boolean
  className?: string
  onDurationDetected?: (formatted: string) => void
}

export function VideoPreviewPlayer({
  value,
  title = "ভিডিও প্রিভিউ",
  defaultOpen = true,
  className,
  onDurationDetected,
}: VideoPreviewPlayerProps) {
  const parsed = parseVideoSource(value)
  const [showPlayer, setShowPlayer] = useState(defaultOpen)
  const [directError, setDirectError] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    setDirectError(false)
  }, [value])

  useEffect(() => {
    if (!parsed.embedUrl || !onDurationDetected) return
    const handleMsg = (event: MessageEvent) => {
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data
        const dur = Number(data?.info?.duration || 0)
        if (dur > 0) {
          onDurationDetected(formatDurationSeconds(dur))
        }
      } catch {
        // ignore non-JSON messages
      }
    }
    window.addEventListener("message", handleMsg)
    return () => window.removeEventListener("message", handleMsg)
  }, [parsed.embedUrl, onDurationDetected])

  if (parsed.type === "empty") {
    return (
      <div
        className={cn(
          "rounded-xl border border-dashed border-border/80 bg-muted/20 px-3 py-2.5 text-xs text-muted-foreground flex items-center gap-2",
          className,
        )}
      >
        <VideoLibraryBoldDuotone size={16} className="shrink-0 opacity-70" />
        <span>YouTube, Vimeo বা সরাসরি MP4 লিংক দিলে এখানে লাইভ প্লেয়ার দেখাবে।</span>
      </div>
    )
  }

  if (!parsed.valid || parsed.type === "invalid") {
    return (
      <div
        role="status"
        className={cn(
          "rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2",
          className,
        )}
      >
        <CloseCircleBoldDuotone size={16} className="shrink-0 text-amber-600 dark:text-amber-400" />
        <span>{parsed.reason || "ভিডিও লিংকটি সঠিক নয়।"}</span>
      </div>
    )
  }

  const platformLabel =
    parsed.type === "youtube" ? "YouTube" : parsed.type === "vimeo" ? "Vimeo" : "Direct Video"

  return (
    <div
      className={cn(
        "rounded-xl border border-emerald-500/30 bg-card overflow-hidden",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-emerald-500/5 border-b border-border/60">
        <div className="flex items-center gap-2 min-w-0">
          <CheckCircleBoldDuotone size={16} color="#10b981" className="shrink-0" />
          <span className="text-xs font-semibold text-foreground truncate">{title}</span>
          <Badge
            variant="outline"
            className="text-[10px] h-5 px-1.5 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
          >
            {platformLabel}
          </Badge>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowPlayer((v) => !v)}
          className="h-8 px-2.5 text-xs gap-1 text-emerald-700 dark:text-emerald-300"
        >
          <PlayCircleBoldDuotone size={15} />
          <span>{showPlayer ? "প্লেয়ার লুকান" : "প্লেয়ার দেখুন"}</span>
        </Button>
      </div>

      {showPlayer && (
        <div className="p-2.5 sm:p-3 bg-muted/20">
          {parsed.embedUrl ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black border border-border/60">
              <iframe
                ref={iframeRef}
                src={`${parsed.embedUrl}${parsed.embedUrl.includes("?") ? "&" : "?"}enablejsapi=1&cc_load_policy=0`}
                title={title}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                onLoad={() => {
                  iframeRef.current?.contentWindow?.postMessage(
                    JSON.stringify({ event: "listening" }),
                    "*",
                  )
                }}
                className="absolute inset-0 h-full w-full border-0"
              />
            </div>
          ) : parsed.directUrl ? (
            directError ? (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2">
                <CloseCircleBoldDuotone size={16} className="shrink-0" />
                <span>এই ভিডিও লিংকটি লোড করা যায়নি। লিংকটি পাবলিক ও সঠিক কি না যাচাই করুন।</span>
              </div>
            ) : (
              <video
                src={parsed.directUrl}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration
                  if (dur && onDurationDetected) {
                    onDurationDetected(formatDurationSeconds(dur))
                  }
                }}
                onError={() => setDirectError(true)}
                className="w-full aspect-video rounded-lg bg-black border border-border/60"
              />
            )
          ) : null}
        </div>
      )}
    </div>
  )
}
