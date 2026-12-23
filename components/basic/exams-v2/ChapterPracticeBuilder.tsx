"use client"

import React, { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  Loader2,
  Lock,
  Search,
  SlidersHorizontal,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { EXAM_BOARDS } from "@/lib/exams/constants"

interface ChapterItem {
  chapterNumber: number
  chapterName: string
  mcqCount: number
  cqCount: number
}

interface SubjectItem {
  subject: string
  subjectName: string
  totalMcq: number
  totalCq: number
  chapters: ChapterItem[]
}

interface ClassItem {
  classLevel: string
  totalMcq: number
  totalCq: number
  subjects: SubjectItem[]
}

interface CatalogResponse {
  success: boolean
  totalQuestions: number
  totalMcq: number
  totalCq: number
  classes: ClassItem[]
  error?: string
}

interface ChapterPracticeBuilderProps {
  initialSubject?: string | null
  initialChapter?: string | null
  initialClass?: string | null
}

const MCQ_PRESETS = [10, 15, 20, 30, 50]
const CQ_PRESETS = [1, 2, 3, 5]
const DURATION_PRESETS = [10, 15, 25, 40, 60]

export function ChapterPracticeBuilder({
  initialSubject,
  initialChapter,
  initialClass,
}: ChapterPracticeBuilderProps) {
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null)

  const [classLevel, setClassLevel] = useState<string>(initialClass || "SSC")
  const [subjectSearch, setSubjectSearch] = useState("")
  const [selectedSubject, setSelectedSubject] = useState<string>(initialSubject || "")
  const [selectedChapter, setSelectedChapter] = useState<string>(initialChapter || "all")

  const [mode, setMode] = useState<"mcq" | "cq" | "mixed">("mcq")
  const [mcqCount, setMcqCount] = useState<number>(20)
  const [cqCount, setCqCount] = useState<number>(2)
  const [durationMinutes, setDurationMinutes] = useState<number>(25)
  const [board, setBoard] = useState<string>("ALL")

  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    fetch("/api/exams/v2/catalog", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: CatalogResponse) => {
        if (!alive) return
        if (!d?.success) {
          setError(d?.error || "প্রশ্নব্যাঙ্ক লোড করা যায়নি।")
          return
        }
        setCatalog(d)

        // Resolve initial subject/class match if deep-linked from a class page
        if (initialSubject && d.classes.length > 0) {
          const needle = initialSubject.toLowerCase().trim()
          for (const cls of d.classes) {
            const match = cls.subjects.find(
              (s) =>
                s.subject.toLowerCase() === needle ||
                s.subjectName.toLowerCase().includes(needle) ||
                needle.includes(s.subject.toLowerCase()),
            )
            if (match) {
              setClassLevel(cls.classLevel)
              setSelectedSubject(match.subject)
              if (initialChapter) {
                const chNum = Number(initialChapter)
                if (Number.isFinite(chNum) && match.chapters.some((c) => c.chapterNumber === chNum)) {
                  setSelectedChapter(String(chNum))
                }
              }
              return
            }
          }
        }

        const defaultCls = d.classes.find((c) => c.classLevel === (initialClass || "SSC")) || d.classes[0]
        if (defaultCls) {
          setClassLevel(defaultCls.classLevel)
          if (defaultCls.subjects[0]) {
            setSelectedSubject(defaultCls.subjects[0].subject)
          }
        }
      })
      .catch(() => alive && setError("নেটওয়ার্ক ত্রুটি। আবার চেষ্টা করুন।"))
      .finally(() => alive && setLoading(false))

    return () => {
      alive = false
    }
  }, [initialClass, initialSubject, initialChapter])

  const activeClassObj = useMemo(
    () => catalog?.classes.find((c) => c.classLevel === classLevel) || catalog?.classes[0] || null,
    [catalog, classLevel],
  )

  const filteredSubjects = useMemo(() => {
    const list = activeClassObj?.subjects || []
    const q = subjectSearch.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (s) => s.subjectName.toLowerCase().includes(q) || s.subject.toLowerCase().includes(q),
    )
  }, [activeClassObj, subjectSearch])

  const activeSubjectObj = useMemo(
    () =>
      activeClassObj?.subjects.find((s) => s.subject === selectedSubject) ||
      filteredSubjects[0] ||
      null,
    [activeClassObj, selectedSubject, filteredSubjects],
  )

  const activeChapterObj = useMemo(() => {
    if (!activeSubjectObj || selectedChapter === "all") return null
    return activeSubjectObj.chapters.find((c) => String(c.chapterNumber) === selectedChapter) || null
  }, [activeSubjectObj, selectedChapter])

  const availableMcq = activeChapterObj ? activeChapterObj.mcqCount : activeSubjectObj?.totalMcq || 0
  const availableCq = activeChapterObj ? activeChapterObj.cqCount : activeSubjectObj?.totalCq || 0

  // Auto-adjust mode if selected chapter only has CQ or only MCQ
  useEffect(() => {
    if (mode === "mcq" && availableMcq === 0 && availableCq > 0) {
      setMode("cq")
    } else if (mode === "cq" && availableCq === 0 && availableMcq > 0) {
      setMode("mcq")
    }
  }, [availableMcq, availableCq, mode])

  const handleClassChange = (cls: string) => {
    setClassLevel(cls)
    setSubjectSearch("")
    setSelectedChapter("all")
    const found = catalog?.classes.find((c) => c.classLevel === cls)
    setSelectedSubject(found?.subjects[0]?.subject || "")
  }

  const handleSubjectSelect = (subj: string) => {
    setSelectedSubject(subj)
    setSelectedChapter("all")
  }

  const handleStartExam = async () => {
    if (!activeSubjectObj || starting) return
    setStarting(true)
    setStartError(null)
    try {
      const res = await fetch("/api/exams/v2/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classLevel: activeClassObj?.classLevel || classLevel,
          subject: activeSubjectObj.subject,
          subjectName: activeSubjectObj.subjectName,
          chapterNumber: selectedChapter === "all" ? null : Number(selectedChapter),
          chapterName: activeChapterObj?.chapterName || "",
          mode,
          mcqCount: mode === "cq" ? 0 : Math.min(mcqCount, Math.max(1, availableMcq)),
          cqCount: mode === "mcq" ? 0 : Math.min(cqCount, Math.max(1, availableCq)),
          durationMinutes,
          board,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success || !data?.examId) {
        setStartError(data?.error || "পরীক্ষা শুরু করা যায়নি।")
        return
      }

      // Immediately start timed attempt so student goes straight to ExamRoom
      const startRes = await fetch(`/api/exams/v2/${encodeURIComponent(data.examId)}/start`, {
        method: "POST",
      })
      if (startRes.ok) {
        router.push(`/dashboard/exams/${data.examId}/room`)
      } else {
        router.push(`/dashboard/exams/${data.examId}`)
      }
    } catch {
      setStartError("সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে। আবার চেষ্টা করুন।")
    } finally {
      setStarting(false)
    }
  }

  if (loading) {
    return (
      <div className="py-14 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        <span>সম্পূর্ণ প্রশ্নব্যাঙ্ক লোড হচ্ছে...</span>
      </div>
    )
  }

  if (error || !catalog) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
      >
        {error || "প্রশ্নব্যাঙ্ক পাওয়া যায়নি।"}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Top Stats + Class Switcher */}
      <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-foreground">
              অধ্যায়ভিত্তিক লাইভ প্র্যাকটিস এক্সাম
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground tabular-nums">
              মোট {catalog.totalQuestions.toLocaleString("bn-BD")}টি যাচাইকৃত প্রশ্ন ({catalog.totalMcq.toLocaleString("bn-BD")} MCQ ·{" "}
              {catalog.totalCq.toLocaleString("bn-BD")} CQ) — নিজের পছন্দমতো অধ্যায় বেছে পরীক্ষা দাও।
            </p>
          </div>

          {/* Class Level Pill Switcher */}
          <div
            role="radiogroup"
            aria-label="শ্রেণি নির্বাচন"
            className="inline-flex rounded-xl bg-muted p-1 shrink-0 self-start sm:self-auto"
          >
            {catalog.classes.map((cls) => {
              const active = cls.classLevel === (activeClassObj?.classLevel || classLevel)
              return (
                <button
                  key={cls.classLevel}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleClassChange(cls.classLevel)}
                  className={`min-h-10 px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                    active
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {cls.classLevel}
                  <span className="ml-1.5 text-[11px] opacity-70 tabular-nums">
                    ({cls.subjects.length})
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Step 1: Subject Search + Horizontal Scroll / Grid */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label
              htmlFor="chapter-subject-search"
              className="text-xs font-semibold text-foreground flex items-center gap-1.5"
            >
              <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
              ১. বিষয় নির্বাচন করুন
            </label>
            <div className="relative w-full sm:w-64">
              <Search
                className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                id="chapter-subject-search"
                value={subjectSearch}
                onChange={(e) => setSubjectSearch(e.target.value)}
                placeholder="বিষয় খুঁজুন..."
                className="pl-8 h-9 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-1">
            {filteredSubjects.map((s) => {
              const isSelected = activeSubjectObj?.subject === s.subject
              return (
                <button
                  key={s.subject}
                  type="button"
                  onClick={() => handleSubjectSelect(s.subject)}
                  className={`min-h-12 text-left rounded-xl border px-3 py-2 transition-colors ${
                    isSelected
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background hover:border-foreground/30 text-foreground"
                  }`}
                >
                  <div className="text-xs sm:text-sm font-semibold truncate">{s.subjectName}</div>
                  <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                    {s.chapters.length} অধ্যায় · {(s.totalMcq + s.totalCq).toLocaleString("bn-BD")} প্রশ্ন
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Step 2 + Step 3: Chapter Selection & Exam Configuration */}
      {activeSubjectObj && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Chapter List */}
          <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                <Layers className="size-4 text-primary" aria-hidden="true" />
                ২. অধ্যায় বেছে নিন ({activeSubjectObj.subjectName})
              </h3>
              <Badge variant="secondary" className="text-[11px] tabular-nums">
                {activeSubjectObj.chapters.length}টি অধ্যায়
              </Badge>
            </div>

            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
              {/* All Chapters option */}
              <button
                type="button"
                onClick={() => setSelectedChapter("all")}
                className={`w-full min-h-12 flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  selectedChapter === "all"
                    ? "border-primary bg-primary/10"
                    : "border-border bg-background hover:border-foreground/25"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-foreground">
                    সকল অধ্যায় একসাথে (পূর্ণাঙ্গ মডেল টেস্ট)
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                  {activeSubjectObj.totalMcq > 0 && (
                    <Badge variant="outline" className="text-[11px]">
                      {activeSubjectObj.totalMcq} MCQ
                    </Badge>
                  )}
                  {activeSubjectObj.totalCq > 0 && (
                    <Badge variant="outline" className="text-[11px]">
                      {activeSubjectObj.totalCq} CQ
                    </Badge>
                  )}
                </div>
              </button>

              {activeSubjectObj.chapters.map((ch) => {
                const isSelected = selectedChapter === String(ch.chapterNumber)
                return (
                  <button
                    key={`${activeSubjectObj.subject}-${ch.chapterNumber}-${ch.chapterName}`}
                    type="button"
                    onClick={() => setSelectedChapter(String(ch.chapterNumber))}
                    className={`w-full min-h-12 flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/10"
                        : "border-border bg-background hover:border-foreground/25"
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      {isSelected ? (
                        <CheckCircle2 className="size-4 text-primary shrink-0" aria-hidden="true" />
                      ) : (
                        <span className="size-6 rounded-md bg-muted text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {ch.chapterNumber}
                        </span>
                      )}
                      <span className="text-xs sm:text-sm font-medium text-foreground truncate">
                        {ch.chapterName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 tabular-nums">
                      {ch.mcqCount > 0 && (
                        <Badge variant="secondary" className="text-[10px] px-1.5">
                          {ch.mcqCount} MCQ
                        </Badge>
                      )}
                      {ch.cqCount > 0 && (
                        <Badge variant="outline" className="text-[10px] px-1.5">
                          {ch.cqCount} CQ
                        </Badge>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Exam Settings Panel */}
          <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                  <SlidersHorizontal className="size-4 text-primary" aria-hidden="true" />
                  ৩. পরীক্ষার সেটিংস
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                  <Lock className="size-3" aria-hidden="true" />
                  উত্তর লক চালু
                </span>
              </div>

              {/* Mode Selector */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-muted-foreground">প্রশ্নের ধরন</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "mcq", label: "MCQ", disabled: availableMcq === 0 },
                      { id: "cq", label: "সৃজনশীল (CQ)", disabled: availableCq === 0 },
                      {
                        id: "mixed",
                        label: "MCQ + CQ",
                        disabled: availableMcq === 0 || availableCq === 0,
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => setMode(opt.id)}
                      className={`min-h-11 rounded-xl border px-2 text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                        mode === opt.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:border-foreground/30"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* MCQ Count */}
              {mode !== "cq" && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-muted-foreground">MCQ সংখ্যা</span>
                    <span className="text-muted-foreground tabular-nums">
                      সর্বোচ্চ {Math.min(50, availableMcq)}টি
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {MCQ_PRESETS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={availableMcq === 0}
                        onClick={() => {
                          setMcqCount(Math.min(n, availableMcq))
                          if (mode === "mcq") setDurationMinutes(Math.max(10, Math.min(n, availableMcq)))
                        }}
                        className={`min-h-10 min-w-11 px-3 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                          mcqCount === Math.min(n, availableMcq) && mcqCount === n
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-background text-foreground hover:border-foreground/30"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* CQ Count */}
              {mode !== "mcq" && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-muted-foreground">CQ সংখ্যা</span>
                    <span className="text-muted-foreground tabular-nums">
                      সর্বোচ্চ {Math.min(5, availableCq)}টি
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CQ_PRESETS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={availableCq === 0}
                        onClick={() => setCqCount(Math.min(n, availableCq))}
                        className={`min-h-10 min-w-11 px-3 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                          cqCount === n
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-background text-foreground hover:border-foreground/30"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Timer + Board */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
                    <Clock className="size-3.5" aria-hidden="true" />
                    সময়সীমা (মিনিট)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DURATION_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDurationMinutes(m)}
                        className={`min-h-9 px-2.5 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                          durationMinutes === m
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-background text-foreground"
                        }`}
                      >
                        {m} মি.
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-muted-foreground">বোর্ড ফিল্টার</span>
                  <Select value={board} onValueChange={(v) => v && setBoard(v)}>
                    <SelectTrigger className="min-h-10 text-xs">
                      <SelectValue placeholder="সকল বোর্ড" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">সকল বোর্ড (ডিফল্ট)</SelectItem>
                      {EXAM_BOARDS.map((b) => (
                        <SelectItem key={b.value} value={b.value}>
                          {b.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-border">
              {startError && (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {startError}
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <FileText className="size-3.5" aria-hidden="true" />
                  {mode === "mcq"
                    ? `${Math.min(mcqCount, availableMcq)} MCQ`
                    : mode === "cq"
                      ? `${Math.min(cqCount, availableCq)} CQ`
                      : `${Math.min(mcqCount, availableMcq)} MCQ + ${Math.min(cqCount, availableCq)} CQ`}
                </span>
                <span>{durationMinutes} মিনিট</span>
              </div>

              <Button
                type="button"
                onClick={handleStartExam}
                disabled={starting || (availableMcq === 0 && availableCq === 0)}
                className="w-full min-h-12 text-sm font-bold gap-2 rounded-xl"
              >
                {starting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    <span>প্রশ্নপত্র তৈরি হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <span>অধ্যায়ভিত্তিক পরীক্ষা শুরু করুন</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
