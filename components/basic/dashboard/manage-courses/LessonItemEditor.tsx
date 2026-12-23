"use client"

import React, { useState } from "react"
import {
  AltArrowDownBoldDuotone,
  AltArrowUpBoldDuotone,
  CheckCircleBoldDuotone,
  CloseCircleBoldDuotone,
  PenNewSquareBoldDuotone,
  PlayCircleBoldDuotone,
  TrashBinTrashBoldDuotone,
} from "solar-icon-set"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { QURAN_MOTIVATIONAL_VERSES } from "@/payload/data/quranVerses"
import { parseVideoSource } from "@/lib/manageCourseValidation"
import { cn } from "@/lib/utils"
import { MediaUploadField } from "./MediaUploadField"
import { VideoPreviewPlayer } from "./VideoPreviewPlayer"
import type { LessonItem } from "./types"

interface LessonItemEditorProps {
  lesson: LessonItem
  index: number
  totalCount: number
  disabled?: boolean
  onChange: (updated: LessonItem) => void
  onMove: (direction: -1 | 1) => void
  onDelete: () => void
}

function getMediaId(val: LessonItem["classSlide"]): string | null {
  if (!val) return null
  if (typeof val === "string") return val
  if (typeof val === "object" && val.id) return String(val.id)
  return null
}

function getMediaUrl(val: LessonItem["classSlide"], fallbackUrl?: string): string {
  if (fallbackUrl) return fallbackUrl
  if (val && typeof val === "object" && val.url) return val.url
  return ""
}

export function LessonItemEditor({
  lesson,
  index,
  totalCount,
  disabled = false,
  onChange,
  onMove,
  onDelete,
}: LessonItemEditorProps) {
  const [expanded, setExpanded] = useState(!lesson.lessonTitle)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const parsedVideo = parseVideoSource(lesson.youtubeVideoIdOrUrl)
  const hasValidVideo = parsedVideo.type !== "empty" && parsedVideo.valid
  const hasInvalidVideo = !parsedVideo.valid

  const slideId = getMediaId(lesson.classSlide)
  const slideUrl = getMediaUrl(lesson.classSlide, lesson.classSlideUrl)
  const noteId = getMediaId(lesson.classNote)
  const noteUrl = getMediaUrl(lesson.classNote, lesson.classNoteUrl)
  const qbId = getMediaId(lesson.questionBank)
  const qbUrl = getMediaUrl(lesson.questionBank, lesson.questionBankUrl)

  const updateField = <K extends keyof LessonItem>(key: K, value: LessonItem[K]) => {
    onChange({ ...lesson, [key]: value })
  }

  return (
    <div
      className={cn(
        "rounded-xl border bg-background transition-colors",
        expanded ? "border-sky-500/40" : "border-border/80 hover:border-border",
      )}
    >
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex flex-1 items-center gap-2.5 min-w-0 text-left min-h-10"
          aria-expanded={expanded}
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold tabular-nums text-foreground">
            {index + 1}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-semibold text-foreground truncate">
                {lesson.lessonTitle || "নতুন ক্লাস (শিরোনাম দিন)"}
              </span>
              {lesson.isFreePreview && (
                <Badge className="text-[10px] h-4 px-1.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
                  ফ্রি
                </Badge>
              )}
              {hasValidVideo && (
                <Badge
                  variant="outline"
                  className="text-[10px] h-4 px-1.5 border-sky-500/40 text-sky-600 dark:text-sky-400 gap-0.5"
                >
                  <PlayCircleBoldDuotone size={10} />
                  <span>ভিডিও</span>
                </Badge>
              )}
              {hasInvalidVideo && (
                <Badge variant="destructive" className="text-[10px] h-4 px-1.5">
                  ভুল লিংক
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
              {lesson.moduleName && <span className="truncate">{lesson.moduleName}</span>}
              {lesson.duration && (
                <>
                  <span>•</span>
                  <span className="tabular-nums">{lesson.duration}</span>
                </>
              )}
            </div>
          </div>
        </button>

        {/* Action Buttons (Touch-friendly) */}
        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled || index === 0}
            onClick={() => onMove(-1)}
            title="উপরে নিন"
            aria-label="Move lesson up"
            className="min-h-10 min-w-10 sm:min-h-8 sm:min-w-8"
          >
            <AltArrowUpBoldDuotone size={16} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled || index === totalCount - 1}
            onClick={() => onMove(1)}
            title="নিচে নিন"
            aria-label="Move lesson down"
            className="min-h-10 min-w-10 sm:min-h-8 sm:min-w-8"
          >
            <AltArrowDownBoldDuotone size={16} />
          </Button>

          <Button
            type="button"
            variant={expanded ? "secondary" : "outline"}
            size="sm"
            onClick={() => setExpanded((v) => !v)}
            className="min-h-10 sm:min-h-8 px-2.5 text-xs gap-1"
          >
            <PenNewSquareBoldDuotone size={14} />
            <span>{expanded ? "সংকুচিত" : "এডিট"}</span>
          </Button>

          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={disabled}
                onClick={onDelete}
                className="min-h-10 sm:min-h-8 px-2 text-xs"
              >
                নিশ্চিত
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(false)}
                className="min-h-10 sm:min-h-8 px-2 text-xs"
              >
                না
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              onClick={() => setConfirmDelete(true)}
              title="ক্লাস মুছুন"
              aria-label="Delete lesson"
              className="min-h-10 min-w-10 sm:min-h-8 sm:min-w-8 text-destructive hover:bg-destructive/10"
            >
              <TrashBinTrashBoldDuotone size={16} />
            </Button>
          )}
        </div>
      </div>

      {/* Expanded Editor */}
      {expanded && (
        <div className="border-t border-border/70 p-3 sm:p-4 space-y-4 bg-muted/15">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs font-semibold">ক্লাসের শিরোনাম (Lesson Title) *</Label>
              <Input
                value={lesson.lessonTitle}
                onChange={(e) => updateField("lessonTitle", e.target.value)}
                placeholder="যেমন: Lecture 1: ভেক্টর পরিচিতি"
                disabled={disabled}
                className="min-h-11 sm:min-h-9 text-base sm:text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">অধ্যায় / মডিউল (Module)</Label>
              <Input
                value={lesson.moduleName || ""}
                onChange={(e) => updateField("moduleName", e.target.value)}
                placeholder="যেমন: অধ্যায় ১"
                disabled={disabled}
                className="min-h-11 sm:min-h-9 text-base sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">সময়কাল (Duration)</Label>
                <Input
                  value={lesson.duration || ""}
                  onChange={(e) => updateField("duration", e.target.value)}
                  placeholder="45m"
                  disabled={disabled}
                  className="min-h-11 sm:min-h-9 text-base sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">ক্রম (Index)</Label>
                <Input
                  type="number"
                  min={1}
                  value={lesson.order || index + 1}
                  onChange={(e) => updateField("order", Math.max(1, Number(e.target.value) || 1))}
                  disabled={disabled}
                  className="min-h-11 sm:min-h-9 text-base sm:text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border/70 bg-background px-3 py-2.5">
            <div>
              <p className="text-xs font-semibold text-foreground">ফ্রি প্রিভিউ (Free Preview)</p>
              <p className="text-[11px] text-muted-foreground">
                ভর্তি ছাড়াও শিক্ষার্থীরা এই ক্লাসটি দেখতে পারবে
              </p>
            </div>
            <Switch
              checked={Boolean(lesson.isFreePreview)}
              disabled={disabled}
              onCheckedChange={(checked) => updateField("isFreePreview", checked)}
            />
          </div>

          {/* Video URL + Live Player Validation */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-semibold">
                ভিডিও লিংক / YouTube ID (Video Link)
              </Label>
              {hasValidVideo && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircleBoldDuotone size={13} />
                  ভ্যালিড ভিডিও
                </span>
              )}
              {hasInvalidVideo && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  <CloseCircleBoldDuotone size={13} />
                  লিংক যাচাই করুন
                </span>
              )}
            </div>

            <Input
              type="text"
              value={lesson.youtubeVideoIdOrUrl || ""}
              onChange={(e) => updateField("youtubeVideoIdOrUrl", e.target.value)}
              placeholder="https://youtu.be/... বা YouTube ID বা MP4 লিংক"
              disabled={disabled}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="min-h-11 sm:min-h-9 text-base sm:text-sm"
            />

            <VideoPreviewPlayer
              value={lesson.youtubeVideoIdOrUrl}
              title={lesson.lessonTitle || "লেকচার ভিডিও প্রিভিউ"}
              defaultOpen={true}
              onDurationDetected={(dur) => {
                if (dur && dur !== lesson.duration) {
                  updateField("duration", dur)
                }
              }}
            />
          </div>

          {/* Class Slide, Note & Question Bank (VPS Supabase Storage OR Google Drive Link) */}
          <div className="grid grid-cols-1 gap-3">
            <MediaUploadField
              label="ক্লাস স্লাইড (Supabase আপলোড বা Google Drive লিংক)"
              accept=".ppt,.pptx,.pdf,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,image/*"
              mode="document"
              storageTarget="supabase"
              folderHint="slides"
              mediaId={slideId}
              url={slideUrl}
              altHint={`${lesson.lessonTitle || "Lesson"} slide`}
              placeholder="Google Drive লিংক পেস্ট করুন অথবা ফাইল আপলোড করুন..."
              onUploaded={({ id, url }) =>
                onChange({ ...lesson, classSlide: id || null, classSlideUrl: url })
              }
              onUrlChange={(url) => updateField("classSlideUrl", url)}
              onClear={() => onChange({ ...lesson, classSlide: null, classSlideUrl: "" })}
            />

            <MediaUploadField
              label="ক্লাস নোট (PDF / Image / DOCX — Supabase বা Drive লিংক)"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*"
              mode="document"
              storageTarget="supabase"
              folderHint="notes"
              mediaId={noteId}
              url={noteUrl}
              altHint={`${lesson.lessonTitle || "Lesson"} note`}
              placeholder="Google Drive লিংক পেস্ট করুন অথবা ফাইল আপলোড করুন..."
              onUploaded={({ id, url }) =>
                onChange({ ...lesson, classNote: id || null, classNoteUrl: url })
              }
              onUrlChange={(url) => updateField("classNoteUrl", url)}
              onClear={() => onChange({ ...lesson, classNote: null, classNoteUrl: "" })}
            />

            <MediaUploadField
              label="প্রশ্নব্যাঙ্ক PDF (ঐচ্ছিক — না দিলেও প্রতিটি ক্লাসের নিচে প্রশ্নব্যাঙ্ক এক্সাম বাটন থাকবে)"
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,application/pdf,image/*"
              mode="document"
              storageTarget="supabase"
              folderHint="qbank"
              mediaId={qbId}
              url={qbUrl}
              altHint={`${lesson.lessonTitle || "Lesson"} question bank`}
              placeholder="প্রশ্নব্যাঙ্ক PDF / Drive লিংক (ঐচ্ছিক)..."
              onUploaded={({ id, url }) =>
                onChange({ ...lesson, questionBank: id || null, questionBankUrl: url })
              }
              onUrlChange={(url) => updateField("questionBankUrl", url)}
              onClear={() => onChange({ ...lesson, questionBank: null, questionBankUrl: "" })}
            />
          </div>

          {/* Quran Motivational Verse */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold">
              অনুপ্রেরণামূলক কুরআনের আয়াত (ঐচ্ছিক)
            </Label>
            <Select
              value={lesson.quranVersePreset || "none"}
              disabled={disabled}
              onValueChange={(val) => updateField("quranVersePreset", val || "none")}
            >
              <SelectTrigger className="w-full min-h-11 sm:min-h-9">
                <SelectValue placeholder="আয়াত নির্বাচন করুন" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">কোনো আয়াত নেই (None)</SelectItem>
                {QURAN_MOTIVATIONAL_VERSES.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {v.surah} — {v.theme}
                  </SelectItem>
                ))}
                <SelectItem value="custom">কাস্টম আয়াত যোগ করুন</SelectItem>
              </SelectContent>
            </Select>

            {lesson.quranVersePreset === "custom" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <Input
                  value={lesson.customVerseSurah || ""}
                  onChange={(e) => updateField("customVerseSurah", e.target.value)}
                  placeholder="সূরা রেফারেন্স (৯৪:৫)"
                  className="min-h-10 text-sm"
                />
                <Input
                  value={lesson.customVerseArabic || ""}
                  onChange={(e) => updateField("customVerseArabic", e.target.value)}
                  placeholder="আরবি আয়াত"
                  className="min-h-10 text-sm"
                />
                <Input
                  value={lesson.customVerseBangla || ""}
                  onChange={(e) => updateField("customVerseBangla", e.target.value)}
                  placeholder="বাংলা অনুবাদ"
                  className="min-h-10 text-sm"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
