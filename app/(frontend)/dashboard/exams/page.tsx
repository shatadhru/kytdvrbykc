"use client"

import React, { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Clock,
  FileText,
  CheckCircle2,
  Calendar,
  ArrowRight,
  Lock,
  Award,
  Loader2,
  BookOpen,
  Layers,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { EXAM_SUBJECT_MAP } from "@/lib/exams/constants"
import { ChapterPracticeBuilder } from "@/components/basic/exams-v2/ChapterPracticeBuilder"

interface ExamListItem {
  id: string
  title: string
  description: string
  kind: "daily" | "chapter" | "model" | "custom"
  subject: string
  subjectName?: string
  chapterNumber: number | null
  durationMinutes: number
  startAt: string | null
  endAt: string | null
  scheduleState: "live" | "upcoming" | "ended"
  status: string
  mcqCount: number
  cqCount: number
  totalQuestions: number
  totalMarks: number
  negativeMarking: number
  lockMode: "per-question" | "on-submit"
  allowAnswerSheetUpload: boolean
  attempt: {
    id: string
    status: "in_progress" | "submitted" | "expired" | "graded"
    totalScore: number
    maxScore: number
    percentage: number
    passed: boolean
  } | null
}

const KIND_LABELS: Record<string, string> = {
  daily: "ডেইলি এক্সাম",
  chapter: "অধ্যায়ভিত্তিক",
  model: "মডেল টেস্ট",
  custom: "কাস্টম এক্সাম",
}

function formatDateBn(iso: string | null): string {
  if (!iso) return "যেকোনো সময়"
  try {
    return new Date(iso).toLocaleString("bn-BD", {
      dateStyle: "medium",
      timeStyle: "short",
    })
  } catch {
    return iso
  }
}

export default function StudentExamsHubPage() {
  const [exams, setExams] = useState<ExamListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState("chapter")
  const [deepSubject, setDeepSubject] = useState<string | null>(null)
  const [deepChapter, setDeepChapter] = useState<string | null>(null)
  const [deepClass, setDeepClass] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    const sp = new URLSearchParams(window.location.search)
    const tab = sp.get("tab")
    if (tab && ["chapter", "live", "daily", "upcoming", "past"].includes(tab)) {
      setActiveTab(tab)
    }
    if (sp.get("subject")) setDeepSubject(sp.get("subject"))
    if (sp.get("chapter")) setDeepChapter(sp.get("chapter"))
    if (sp.get("class")) setDeepClass(sp.get("class"))
  }, [])

  useEffect(() => {
    let alive = true
    fetch("/api/exams/v2", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return
        if (d?.success && Array.isArray(d.exams)) {
          setExams(d.exams)
        } else {
          setError(d?.error || "পরীক্ষার তালিকা লোড করা যায়নি।")
        }
      })
      .catch(() => alive && setError("নেটওয়ার্ক ত্রুটি। আবার চেষ্টা করুন।"))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const grouped = useMemo(() => {
    const live: ExamListItem[] = []
    const daily: ExamListItem[] = []
    const upcoming: ExamListItem[] = []
    const past: ExamListItem[] = []

    for (const ex of exams) {
      const done = ex.attempt && ex.attempt.status !== "in_progress"
      if (done || ex.scheduleState === "ended") {
        past.push(ex)
      } else if (ex.scheduleState === "upcoming") {
        upcoming.push(ex)
      } else {
        live.push(ex)
      }
      if (ex.kind === "daily") daily.push(ex)
    }
    return { live, daily, upcoming, past }
  }, [exams])

  const renderExamRow = (ex: ExamListItem) => {
    const attemptStatus = ex.attempt?.status
    const isCompleted = attemptStatus === "submitted" || attemptStatus === "graded" || attemptStatus === "expired"
    const isInProgress = attemptStatus === "in_progress"
    const subjectLabel =
      ex.subject === "mixed"
        ? "সমন্বিত বিষয়"
        : ex.subjectName || EXAM_SUBJECT_MAP[ex.subject] || ex.subject

    return (
      <div
        key={ex.id}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/25"
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary" className="text-[11px] font-semibold">
              {KIND_LABELS[ex.kind] || ex.kind}
            </Badge>
            <Badge variant="outline" className="text-[11px]">
              {subjectLabel}
            </Badge>
            {ex.chapterNumber ? (
              <Badge variant="outline" className="text-[11px]">
                অধ্যায় {ex.chapterNumber}
              </Badge>
            ) : null}
            {ex.lockMode === "per-question" && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                <Lock className="size-3" aria-hidden="true" />
                উত্তর লক সিস্টেম
              </span>
            )}
          </div>

          <h2 className="text-base font-bold text-foreground leading-snug">{ex.title}</h2>
          {ex.description && (
            <p className="text-xs text-muted-foreground line-clamp-2 max-w-2xl">{ex.description}</p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" />
              {ex.durationMinutes} মিনিট
            </span>
            <span className="inline-flex items-center gap-1">
              <FileText className="size-3.5" aria-hidden="true" />
              {ex.mcqCount > 0 ? `${ex.mcqCount} MCQ` : ""}
              {ex.mcqCount > 0 && ex.cqCount > 0 ? " + " : ""}
              {ex.cqCount > 0 ? `${ex.cqCount} CQ` : ""}
            </span>
            <span className="inline-flex items-center gap-1">
              <Award className="size-3.5" aria-hidden="true" />
              মোট {ex.totalMarks} নম্বর
            </span>
            {ex.startAt && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-3.5" aria-hidden="true" />
                {formatDateBn(ex.startAt)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 sm:flex-col sm:items-end">
          {isCompleted && ex.attempt ? (
            <>
              <div className="text-right tabular-nums">
                <div className="text-sm font-bold text-foreground">
                  {ex.attempt.totalScore} / {ex.attempt.maxScore}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {ex.attempt.status === "submitted"
                    ? "CQ খাতা মূল্যায়নাধীন"
                    : `${ex.attempt.percentage}% · ${ex.attempt.passed ? "উত্তীর্ণ" : "অনুত্তীর্ণ"}`}
                </div>
              </div>
              <Button asChild size="sm" variant="outline" className="min-h-10 gap-1.5">
                <Link href={`/dashboard/exams/${ex.id}/result`}>
                  <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
                  <span>ফলাফল দেখুন</span>
                </Link>
              </Button>
            </>
          ) : isInProgress ? (
            <Button asChild size="sm" className="min-h-10 gap-1.5 bg-amber-600 hover:bg-amber-700 text-white">
              <Link href={`/dashboard/exams/${ex.id}/room`}>
                <span>পরীক্ষা চালিয়ে যান</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : ex.scheduleState === "upcoming" ? (
            <Button size="sm" variant="secondary" disabled className="min-h-10">
              শুরু হবে: {formatDateBn(ex.startAt)}
            </Button>
          ) : ex.scheduleState === "ended" ? (
            <Badge variant="outline" className="text-xs text-muted-foreground">
              সময় শেষ
            </Badge>
          ) : (
            <Button asChild size="sm" className="min-h-10 gap-1.5">
              <Link href={`/dashboard/exams/${ex.id}`}>
                <span>পরীক্ষা দিন</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">এক্সাম প্যানেল</h1>
          <p className="text-sm text-muted-foreground mt-1">
            ডেইলি এক্সাম, অধ্যায়ভিত্তিক MCQ ও সৃজনশীল (CQ) পরীক্ষা — টাইমার ও তাৎক্ষণিক মূল্যায়নসহ।
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="w-fit gap-1.5 min-h-10">
          <Link href="/dashboard/ai">
            <BookOpen className="size-4" aria-hidden="true" />
            <span>দেলোয়ার স্যারের সাথে রিভিশন</span>
          </Link>
        </Button>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          <span>পরীক্ষার তালিকা লোড হচ্ছে...</span>
        </div>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <div className="overflow-x-auto -mx-1 px-1 pb-1">
            <TabsList className="inline-flex w-max sm:w-fit min-h-11">
              <TabsTrigger value="chapter" className="min-h-9 gap-1.5 px-3">
                <Layers className="size-3.5" aria-hidden="true" />
                <span>অধ্যায়ভিত্তিক</span>
              </TabsTrigger>
              <TabsTrigger value="live" className="min-h-9 gap-1.5 px-3">
                চলমান <span className="text-xs opacity-75 tabular-nums">({grouped.live.length})</span>
              </TabsTrigger>
              <TabsTrigger value="daily" className="min-h-9 gap-1.5 px-3">
                ডেইলি <span className="text-xs opacity-75 tabular-nums">({grouped.daily.length})</span>
              </TabsTrigger>
              <TabsTrigger value="upcoming" className="min-h-9 gap-1.5 px-3">
                আসন্ন <span className="text-xs opacity-75 tabular-nums">({grouped.upcoming.length})</span>
              </TabsTrigger>
              <TabsTrigger value="past" className="min-h-9 gap-1.5 px-3">
                সম্পন্ন <span className="text-xs opacity-75 tabular-nums">({grouped.past.length})</span>
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="chapter" className="space-y-3">
            <ChapterPracticeBuilder
              initialSubject={deepSubject}
              initialChapter={deepChapter}
              initialClass={deepClass}
            />
          </TabsContent>

          {(["live", "daily", "upcoming", "past"] as const).map((tabKey) => (
            <TabsContent key={tabKey} value={tabKey} className="space-y-3">
              {grouped[tabKey].length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                  এই বিভাগে এখনো কোনো পরীক্ষা নেই।
                </div>
              ) : (
                grouped[tabKey].map(renderExamRow)
              )}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  )
}
