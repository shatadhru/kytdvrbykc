"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Clock,
  Lock,
  CheckCircle2,
  Upload,
  Trash2,
  FileText,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Send,
  AlertTriangle,
  Camera,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SafeCourseContent } from "@/components/basic/courses/SafeCourseContent"
import { EXAM_BOARD_MAP } from "@/lib/exams/constants"

interface ExamQuestionItem {
  id: string
  type: "mcq" | "cq"
  subject: string
  chapterNumber: number
  topic?: string
  boards: string[]
  year?: number | null
  rawSourceTags?: string
  stimulus?: string
  questionText: string
  options?: { a?: string; b?: string; c?: string; d?: string }
  cqParts?: Array<{ label: string; marks: number; text: string }>
  images: Array<{ url: string; caption?: string }>
}

interface AnswerEntry {
  questionId: string
  type: "mcq" | "cq"
  selectedOption?: "a" | "b" | "c" | "d" | null
  typedCqParts?: Record<string, string>
  lockedAt?: string
}

interface SheetEntry {
  path: string
  fileName: string
  mime: string
  size: number
  uploadedAt: string
  questionId?: string
}

interface ExamMeta {
  id: string
  title: string
  durationMinutes: number
  marksPerMcq: number
  negativeMarking: number
  lockMode: "per-question" | "on-submit"
  allowTypedCq: boolean
  allowAnswerSheetUpload: boolean
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const hrs = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  const pad = (n: number) => String(n).padStart(2, "0")
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
}

/**
 * Downscales large camera photos in the browser (max 2000px, JPEG 0.82)
 * before uploading to private Supabase answer-sheets bucket.
 */
async function maybeCompressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 900 * 1024) return file
  try {
    const bitmap = await createImageBitmap(file)
    const maxDim = 2000
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)
    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext("2d")
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    )
    if (!blob || blob.size >= file.size) return file
    const nextName = file.name.replace(/\.[^.]+$/, "") + ".jpg"
    return new File([blob], nextName, { type: "image/jpeg" })
  } catch {
    return file
  }
}

export function ExamRoom({ examId }: { examId: string }) {
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [exam, setExam] = useState<ExamMeta | null>(null)
  const [questions, setQuestions] = useState<ExamQuestionItem[]>([])
  const [answers, setAnswers] = useState<Record<string, AnswerEntry>>({})
  const [sheets, setSheets] = useState<SheetEntry[]>([])
  const [deadlineMs, setDeadlineMs] = useState<number>(0)
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0)
  const [remainingMs, setRemainingMs] = useState<number>(0)
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("")

  const [currentIdx, setCurrentIdx] = useState(0)
  const [savingQId, setSavingQId] = useState<string | null>(null)
  const [uploadingSheet, setUploadingSheet] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const warnedRef = useRef<{ five: boolean; one: boolean; zero: boolean }>({
    five: false,
    one: false,
    zero: false,
  })
  const autoSubmittedRef = useRef(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)

  // Initial load / resume attempt + server clock sync
  useEffect(() => {
    let alive = true
    const init = async () => {
      try {
        const [startRes, timeRes] = await Promise.all([
          fetch(`/api/exams/v2/${encodeURIComponent(examId)}/start`, { method: "POST" }),
          fetch("/api/exams/v2/time", { cache: "no-store" }).catch(() => null),
        ])
        const data = await startRes.json().catch(() => ({}))
        if (!alive) return

        if (!startRes.ok || !data?.success) {
          setError(data?.error || "পরীক্ষা লোড করা যায়নি।")
          setLoading(false)
          return
        }

        if (data.attempt?.status && data.attempt.status !== "in_progress") {
          router.replace(`/dashboard/exams/${examId}/result`)
          return
        }

        const timeData = timeRes ? await timeRes.json().catch(() => null) : null
        const serverNow = Number(timeData?.serverNow || data.serverNow || Date.now())
        const offset = serverNow - Date.now()
        const deadline = Date.parse(data.attempt.deadlineAt)

        setExam(data.exam)
        setQuestions(Array.isArray(data.questions) ? data.questions : [])

        const ansMap: Record<string, AnswerEntry> = {}
        for (const a of Array.isArray(data.attempt.answers) ? data.attempt.answers : []) {
          if (a?.questionId) ansMap[String(a.questionId)] = a
        }
        setAnswers(ansMap)
        setSheets(Array.isArray(data.attempt.answerSheets) ? data.attempt.answerSheets : [])
        setClockOffsetMs(offset)
        setDeadlineMs(deadline)
        setRemainingMs(Math.max(0, deadline - (Date.now() + offset)))
      } catch {
        if (alive) setError("সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।")
      } finally {
        if (alive) setLoading(false)
      }
    }
    init()
    return () => {
      alive = false
    }
  }, [examId, router])

  const submitExam = useCallback(
    async (isAuto = false) => {
      if (submitting) return
      setSubmitting(true)
      try {
        const res = await fetch(`/api/exams/v2/${encodeURIComponent(examId)}/submit`, {
          method: "POST",
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data?.success) {
          toast.error(data?.error || "সাবমিট করা যায়নি। আবার চেষ্টা করুন।")
          setSubmitting(false)
          return
        }
        toast.success(isAuto ? "সময় শেষ — খাতা অটো-সাবমিট হয়েছে!" : "পরীক্ষা সফলভাবে সাবমিট হয়েছে!")
        router.replace(`/dashboard/exams/${examId}/result`)
      } catch {
        toast.error("নেটওয়ার্ক ত্রুটি! সাবমিট ব্যর্থ হয়েছে।")
        setSubmitting(false)
      }
    },
    [examId, router, submitting],
  )

  // Server-authoritative derived countdown timer
  useEffect(() => {
    if (!deadlineMs) return
    const tick = () => {
      const rem = Math.max(0, deadlineMs - (Date.now() + clockOffsetMs))
      setRemainingMs(rem)

      if (rem <= 5 * 60 * 1000 && rem > 60 * 1000 && !warnedRef.current.five) {
        warnedRef.current.five = true
        toast.warning("পরীক্ষার আর ৫ মিনিট বাকি আছে!")
        setLiveAnnouncement("পরীক্ষার আর ৫ মিনিট বাকি আছে।")
      }
      if (rem <= 60 * 1000 && rem > 0 && !warnedRef.current.one) {
        warnedRef.current.one = true
        toast.error("শেষ ১ মিনিট! দ্রুত উত্তর শেষ করুন।")
        setLiveAnnouncement("পরীক্ষার আর মাত্র ১ মিনিট বাকি আছে।")
      }
      if (rem === 0 && !warnedRef.current.zero) {
        warnedRef.current.zero = true
        setLiveAnnouncement("পরীক্ষার সময় শেষ হয়েছে, খাতা সাবমিট হচ্ছে।")
        if (!autoSubmittedRef.current) {
          autoSubmittedRef.current = true
          submitExam(true)
        }
      }
    }
    tick()
    const timer = window.setInterval(tick, 500)
    return () => window.clearInterval(timer)
  }, [deadlineMs, clockOffsetMs, submitExam])

  const handleSelectMcq = async (questionId: string, option: "a" | "b" | "c" | "d") => {
    if (!exam || savingQId === questionId) return
    const existing = answers[questionId]
    if (exam.lockMode === "per-question" && existing?.selectedOption) {
      toast.info("এই প্রশ্নের উত্তর ইতিমধ্যে লক করা আছে।")
      return
    }

    setSavingQId(questionId)
    try {
      const res = await fetch(`/api/exams/v2/${encodeURIComponent(examId)}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, selectedOption: option }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 409) {
        if (data?.expired) {
          submitExam(true)
          return
        }
        toast.warning(data?.error || "উত্তরটি লক হয়ে গেছে।")
        return
      }
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "উত্তর সেভ করা যায়নি।")
        return
      }
      setAnswers((prev) => ({ ...prev, [questionId]: data.answer }))
      if (data.locked) {
        toast.success("উত্তর সেভ ও লক করা হয়েছে।")
      }
    } catch {
      toast.error("নেটওয়ার্ক ত্রুটি — উত্তর সেভ হয়নি।")
    } finally {
      setSavingQId(null)
    }
  }

  const handleTypedCqChange = (questionId: string, partLabel: string, value: string) => {
    setAnswers((prev) => {
      const cur = prev[questionId] || { questionId, type: "cq", typedCqParts: {} }
      return {
        ...prev,
        [questionId]: {
          ...cur,
          typedCqParts: { ...(cur.typedCqParts || {}), [partLabel]: value },
        },
      }
    })
  }

  const saveTypedCq = async (questionId: string, showToast = true) => {
    const entry = answers[questionId]
    if (!entry?.typedCqParts) return
    setSavingQId(questionId)
    try {
      const res = await fetch(`/api/exams/v2/${encodeURIComponent(examId)}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, typedCqParts: entry.typedCqParts }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "সৃজনশীল উত্তর সেভ হয়নি।")
        return
      }
      setAnswers((prev) => ({ ...prev, [questionId]: data.answer }))
      if (showToast) toast.success("সৃজনশীল উত্তর সেভ হয়েছে।")
    } catch {
      toast.error("নেটওয়ার্ক ত্রুটি।")
    } finally {
      setSavingQId(null)
    }
  }

  const handleSheetUpload = async (e: React.ChangeEvent<HTMLInputElement>, questionId?: string) => {
    const rawFiles = Array.from(e.target.files || [])
    e.target.value = ""
    if (rawFiles.length === 0) return

    setUploadingSheet(true)
    try {
      for (const rawFile of rawFiles) {
        const fileToSend = await maybeCompressImage(rawFile)
        if (fileToSend.size > 10 * 1024 * 1024) {
          toast.error(`"${rawFile.name}" ফাইলটি 10 MB-এর বেশি।`)
          continue
        }
        const fd = new FormData()
        fd.append("file", fileToSend)
        if (questionId) fd.append("questionId", questionId)

        const res = await fetch(`/api/exams/v2/${encodeURIComponent(examId)}/upload-sheet`, {
          method: "POST",
          body: fd,
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data?.success) {
          toast.error(data?.error || `"${rawFile.name}" আপলোড ব্যর্থ।`)
          continue
        }
        setSheets(Array.isArray(data.answerSheets) ? data.answerSheets : [])
        toast.success(`"${rawFile.name}" উত্তরপত্র আপলোড হয়েছে।`)
      }
    } finally {
      setUploadingSheet(false)
    }
  }

  const handleDeleteSheet = async (sheetPath: string) => {
    try {
      const res = await fetch(`/api/exams/v2/${encodeURIComponent(examId)}/upload-sheet`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: sheetPath }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.success) {
        setSheets(Array.isArray(data.answerSheets) ? data.answerSheets : [])
        toast.success("উত্তরপত্র মুছে ফেলা হয়েছে।")
      }
    } catch {
      toast.error("মুছতে সমস্যা হয়েছে।")
    }
  }

  const stats = useMemo(() => {
    let answered = 0
    for (const q of questions) {
      const a = answers[q.id]
      if (q.type === "mcq" && a?.selectedOption) answered++
      else if (q.type === "cq") {
        const hasTyped = Object.values(a?.typedCqParts || {}).some((v) => v.trim().length > 0)
        const hasSheet = sheets.some((s) => !s.questionId || s.questionId === q.id)
        if (hasTyped || hasSheet) answered++
      }
    }
    return { answered, total: questions.length, unanswered: Math.max(0, questions.length - answered) }
  }, [questions, answers, sheets])

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <Loader2 className="size-6 animate-spin" aria-hidden="true" />
        <span>পরীক্ষার কক্ষ প্রস্তুত হচ্ছে...</span>
      </div>
    )
  }

  if (error || !exam || questions.length === 0) {
    return (
      <div className="max-w-lg mx-auto py-16 space-y-4 text-center">
        <AlertTriangle className="size-8 text-destructive mx-auto" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">{error || "এই পরীক্ষায় কোনো প্রশ্ন পাওয়া যায়নি।"}</p>
        <Button variant="outline" onClick={() => router.push("/dashboard/exams")}>
          এক্সাম প্যানেলে ফিরে যান
        </Button>
      </div>
    )
  }

  const currentQ = questions[currentIdx]
  const currentAns = answers[currentQ.id]
  const isCurrentMcqLocked =
    currentQ.type === "mcq" && exam.lockMode === "per-question" && Boolean(currentAns?.selectedOption)

  const timerTone =
    remainingMs <= 60 * 1000
      ? "border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-300"
      : remainingMs <= 5 * 60 * 1000
      ? "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300"
      : "border-border bg-card text-foreground"

  const optionLabels: Array<{ key: "a" | "b" | "c" | "d"; bn: string }> = [
    { key: "a", bn: "ক" },
    { key: "b", bn: "খ" },
    { key: "c", bn: "গ" },
    { key: "d", bn: "ঘ" },
  ]

  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-12">
      {/* Centralized polite screen-reader announcement region for threshold alerts */}
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Sticky Top Exam Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/95 backdrop-blur-sm px-4 py-3">
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-foreground truncate">{exam.title}</h1>
          <p className="text-xs text-muted-foreground tabular-nums">
            প্রশ্ন {currentIdx + 1} / {questions.length} · উত্তর সম্পন্ন: {stats.answered}/{stats.total}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-bold tabular-nums ${timerTone}`}
            aria-label={`বাকি সময় ${formatCountdown(remainingMs)}`}
          >
            <Clock className="size-4" aria-hidden="true" />
            <span>{formatCountdown(remainingMs)}</span>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => setConfirmOpen(true)}
            disabled={submitting}
            className="min-h-10 px-4 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            <Send className="size-4" aria-hidden="true" />
            <span>সাবমিট করুন</span>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_260px] gap-5 items-start">
        {/* Main Active Question Area */}
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={currentQ.type === "cq" ? "default" : "secondary"}>
                {currentQ.type === "cq" ? "সৃজনশীল (CQ)" : "বহুনির্বাচনি (MCQ)"} #{currentIdx + 1}
              </Badge>
              {currentQ.topic && <span className="text-xs text-muted-foreground">{currentQ.topic}</span>}
              {currentQ.boards.length > 0 && (
                <span className="text-xs font-medium text-muted-foreground">
                  {currentQ.boards.map((b) => EXAM_BOARD_MAP[b]?.split(" ")[0] || b).join(", ")}
                  {currentQ.year ? ` '${String(currentQ.year).slice(-2)}` : ""}
                </span>
              )}
            </div>

            {isCurrentMcqLocked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                <Lock className="size-3" aria-hidden="true" />
                উত্তর লক করা হয়েছে
              </span>
            )}
          </div>

          {/* Stimulus (CQ) */}
          {currentQ.stimulus && (
            <div className="rounded-xl bg-muted/40 border border-border/70 p-4 space-y-1">
              <p className="text-xs font-bold text-muted-foreground">উদ্দীপক:</p>
              <SafeCourseContent content={currentQ.stimulus} className="text-sm text-foreground" />
            </div>
          )}

          {/* Question Images */}
          {currentQ.images.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentQ.images.map((im, idx) => (
                <figure key={`${im.url}-${idx}`} className="rounded-xl border border-border bg-background p-2 space-y-1.5">
                  <img
                    src={im.url}
                    alt={im.caption || `প্রশ্ন ${currentIdx + 1}-এর চিত্র`}
                    className="w-full max-h-64 object-contain rounded-lg"
                    loading="lazy"
                  />
                  {im.caption && <figcaption className="text-xs text-muted-foreground text-center">{im.caption}</figcaption>}
                </figure>
              ))}
            </div>
          )}

          {/* Main Question Stem */}
          <div className="text-[15px] leading-relaxed font-medium text-foreground">
            <SafeCourseContent content={currentQ.questionText} />
          </div>

          {/* MCQ Options */}
          {currentQ.type === "mcq" && currentQ.options && (
            <fieldset className="space-y-2.5">
              <legend className="sr-only">সঠিক বিকল্প নির্বাচন করুন</legend>
              {optionLabels.map(({ key, bn }) => {
                const text = currentQ.options?.[key]
                if (!text) return null
                const isSelected = currentAns?.selectedOption === key
                const isDisabled = savingQId === currentQ.id || (isCurrentMcqLocked && !isSelected)

                return (
                  <button
                    key={key}
                    type="button"
                    disabled={isDisabled}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectMcq(currentQ.id, key)}
                    className={`w-full min-h-12 text-left flex items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary"
                        : "border-border bg-background hover:bg-muted/50 text-foreground"
                    } ${isDisabled && !isSelected ? "opacity-55 cursor-not-allowed" : "cursor-pointer"}`}
                  >
                    <span
                      className={`size-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {bn}
                    </span>
                    <span className="flex-1 text-sm leading-relaxed">
                      <SafeCourseContent content={text} />
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary shrink-0 mt-1">
                        {isCurrentMcqLocked ? (
                          <Lock className="size-3.5" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        )}
                      </span>
                    )}
                  </button>
                )
              })}
            </fieldset>
          )}

          {/* CQ Parts + Dual Answer Mode (Type OR Upload Script) */}
          {currentQ.type === "cq" && (
            <div className="space-y-5">
              {currentQ.cqParts && currentQ.cqParts.length > 0 && (
                <div className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-4">
                  {currentQ.cqParts.map((part, idx) => (
                    <div key={`${part.label}-${idx}`} className="flex items-start justify-between gap-3 text-sm">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="font-bold text-foreground shrink-0">({part.label})</span>
                        <SafeCourseContent content={part.text} className="text-foreground" />
                      </div>
                      <span className="text-xs font-semibold text-muted-foreground tabular-nums shrink-0">
                        [{part.marks}]
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <Tabs defaultValue={exam.allowAnswerSheetUpload ? "upload" : "type"} className="space-y-3">
                <TabsList className="grid w-full grid-cols-2">
                  {exam.allowAnswerSheetUpload && (
                    <TabsTrigger value="upload" className="gap-1.5">
                      <Upload className="size-3.5" aria-hidden="true" />
                      উত্তরপত্র আপলোড (ছবি/PDF)
                    </TabsTrigger>
                  )}
                  {exam.allowTypedCq && (
                    <TabsTrigger value="type" className="gap-1.5">
                      <FileText className="size-3.5" aria-hidden="true" />
                      টাইপ করে উত্তর লিখুন
                    </TabsTrigger>
                  )}
                </TabsList>

                {exam.allowAnswerSheetUpload && (
                  <TabsContent value="upload" className="space-y-3">
                    <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 space-y-3">
                      <p className="text-xs text-muted-foreground">
                        খাতায় উত্তর লিখে পরিষ্কার ছবি তুলে অথবা PDF তৈরি করে আপলোড করো (সর্বোচ্চ ১০টি ফাইল, প্রতি ফাইল ১০ MB)। শিক্ষক `/admin` প্যানেল থেকে খাতা কেটে নম্বর দেবেন।
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          onChange={(e) => handleSheetUpload(e, currentQ.id)}
                          className="sr-only"
                          id={`sheet-file-${currentQ.id}`}
                        />
                        <input
                          ref={cameraInputRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => handleSheetUpload(e, currentQ.id)}
                          className="sr-only"
                          id={`sheet-cam-${currentQ.id}`}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={uploadingSheet}
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-11 gap-2"
                        >
                          {uploadingSheet ? (
                            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Upload className="size-4" aria-hidden="true" />
                          )}
                          <span>ছবি / PDF বেছে নিন</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={uploadingSheet}
                          onClick={() => cameraInputRef.current?.click()}
                          className="min-h-11 gap-2"
                        >
                          <Camera className="size-4" aria-hidden="true" />
                          <span>ক্যামেরা দিয়ে ছবি তুলুন</span>
                        </Button>
                      </div>

                      {sheets.length > 0 && (
                        <ul className="space-y-2 pt-2 border-t border-border/60">
                          {sheets.map((s) => (
                            <li
                              key={s.path}
                              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {s.mime === "application/pdf" ? (
                                  <FileText className="size-4 text-rose-500 shrink-0" aria-hidden="true" />
                                ) : (
                                  <ImageIcon className="size-4 text-emerald-600 shrink-0" aria-hidden="true" />
                                )}
                                <span className="truncate font-medium">{s.fileName}</span>
                                <span className="text-muted-foreground tabular-nums shrink-0">
                                  ({(s.size / 1024).toFixed(0)} KB)
                                </span>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDeleteSheet(s.path)}
                                aria-label={`মুছুন ${s.fileName}`}
                                className="size-8 text-muted-foreground hover:text-destructive shrink-0"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </TabsContent>
                )}

                {exam.allowTypedCq && (
                  <TabsContent value="type" className="space-y-3">
                    {(currentQ.cqParts && currentQ.cqParts.length > 0
                      ? currentQ.cqParts
                      : [{ label: "উত্তর", marks: 10, text: "" }]
                    ).map((part) => {
                      const fieldId = `cq-${currentQ.id}-${part.label}`
                      return (
                        <div key={part.label} className="space-y-1.5">
                          <label htmlFor={fieldId} className="block text-xs font-bold text-foreground">
                            ({part.label}) অংশের উত্তর লিখুন [{part.marks} নম্বর]
                          </label>
                          <Textarea
                            id={fieldId}
                            rows={3}
                            value={currentAns?.typedCqParts?.[part.label] || ""}
                            onChange={(e) => handleTypedCqChange(currentQ.id, part.label, e.target.value)}
                            onBlur={() => saveTypedCq(currentQ.id, false)}
                            placeholder={`(${part.label}) এর উত্তর এখানে লিখুন...`}
                            className="text-sm"
                          />
                        </div>
                      )
                    })}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={savingQId === currentQ.id}
                      onClick={() => saveTypedCq(currentQ.id, true)}
                      className="min-h-10 gap-1.5"
                    >
                      {savingQId === currentQ.id ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      )}
                      <span>টাইপ করা উত্তর সেভ করুন</span>
                    </Button>
                  </TabsContent>
                )}
              </Tabs>
            </div>
          )}

          {/* Previous / Next Question Footer */}
          <div className="flex items-center justify-between pt-4 border-t border-border">
            <Button
              type="button"
              variant="outline"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              className="min-h-10 gap-1"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
              <span>আগের প্রশ্ন</span>
            </Button>

            {currentIdx < questions.length - 1 ? (
              <Button
                type="button"
                onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                className="min-h-10 gap-1"
              >
                <span>পরের প্রশ্ন</span>
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="min-h-10 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Send className="size-4" aria-hidden="true" />
                <span>পরীক্ষা সাবমিট</span>
              </Button>
            )}
          </div>
        </section>

        {/* Question Palette Sidebar */}
        <aside className="rounded-2xl border border-border bg-card p-4 space-y-3 lg:sticky lg:top-20">
          <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            প্রশ্ন নেভিগেটর
          </h2>
          <div className="grid grid-cols-5 gap-1.5">
            {questions.map((q, idx) => {
              const a = answers[q.id]
              const isAnswered =
                (q.type === "mcq" && Boolean(a?.selectedOption)) ||
                (q.type === "cq" &&
                  (Object.values(a?.typedCqParts || {}).some((v) => v.trim().length > 0) ||
                    sheets.some((s) => !s.questionId || s.questionId === q.id)))
              const isCurrent = idx === currentIdx
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={`প্রশ্ন ${idx + 1} (${isAnswered ? "উত্তর দেওয়া হয়েছে" : "বাকি"})`}
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-10 rounded-lg text-xs font-bold tabular-nums border transition-colors cursor-pointer ${
                    isCurrent
                      ? "border-primary bg-primary text-primary-foreground"
                      : isAnswered
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-border bg-background text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {idx + 1}
                </button>
              )
            })}
          </div>
          <div className="pt-2 border-t border-border text-[11px] text-muted-foreground space-y-1 tabular-nums">
            <div>উত্তর সম্পন্ন: {stats.answered}</div>
            <div>বাকি আছে: {stats.unanswered}</div>
            {sheets.length > 0 && <div>আপলোডকৃত খাতা: {sheets.length}টি ফাইল</div>}
          </div>
        </aside>
      </div>

      {/* Submit Confirmation Dialog (Cancel is safe primary focus) */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>পরীক্ষা সাবমিট করবেন?</DialogTitle>
            <DialogDescription>
              সাবমিট করার পর আপনার পুরো উত্তরপত্র চূড়ান্তভাবে লক হয়ে যাবে।
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl bg-muted/40 p-3.5 text-sm space-y-1 tabular-nums">
            <div>মোট প্রশ্ন: <strong>{stats.total}</strong></div>
            <div>উত্তর দেওয়া হয়েছে: <strong className="text-emerald-600">{stats.answered}</strong></div>
            {stats.unanswered > 0 && (
              <div className="text-amber-700 dark:text-amber-400">
                উত্তর দেওয়া বাকি আছে: <strong>{stats.unanswered}টি</strong>
              </div>
            )}
            {sheets.length > 0 && <div>সংযুক্ত CQ উত্তরপত্র: <strong>{sheets.length}টি ফাইল</strong></div>}
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)} autoFocus>
              ফিরে যান (Cancel)
            </Button>
            <Button
              type="button"
              disabled={submitting}
              onClick={() => submitExam(false)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {submitting ? <Loader2 className="size-4 animate-spin mr-1.5" /> : null}
              নিশ্চিত সাবমিট করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
