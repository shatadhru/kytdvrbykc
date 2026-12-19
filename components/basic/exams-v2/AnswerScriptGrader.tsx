"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Save,
  RefreshCw,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { SafeCourseContent } from "@/components/basic/courses/SafeCourseContent"

interface AttemptQueueItem {
  id: string
  examId: string
  examTitle: string
  studentName: string
  studentEmail: string
  status: string
  submittedAt: string
  mcqScore: number
  cqScore: number
  cqTotalMarks: number
  totalScore: number
  maxScore: number
  answerSheetCount: number
  hasTypedCq: boolean
}

interface CqMarkInput {
  questionId: string
  partLabel: string
  awarded: number
  maxMarks: number
  comment: string
}

export function AnswerScriptGrader() {
  const [statusFilter, setStatusFilter] = useState<"submitted" | "graded" | "all">("submitted")
  const [queue, setQueue] = useState<AttemptQueueItem[]>([])
  const [loadingQueue, setLoadingQueue] = useState(true)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<any>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const [marks, setMarks] = useState<Record<string, CqMarkInput>>({})
  const [feedback, setFeedback] = useState("")
  const [saving, setSaving] = useState(false)
  const [activeSheetIdx, setActiveSheetIdx] = useState(0)
  const [zoom, setZoom] = useState(1)

  const fetchQueue = useCallback(async () => {
    setLoadingQueue(true)
    try {
      const res = await fetch(`/api/admin/exams/attempts?status=${statusFilter}`, { cache: "no-store" })
      const d = await res.json().catch(() => ({}))
      if (d?.success && Array.isArray(d.docs)) {
        setQueue(d.docs)
      }
    } finally {
      setLoadingQueue(false)
    }
  }, [statusFilter])

  useEffect(() => {
    fetchQueue()
  }, [fetchQueue])

  const openAttempt = async (attemptId: string) => {
    setSelectedId(attemptId)
    setLoadingDetail(true)
    setActiveSheetIdx(0)
    setZoom(1)
    try {
      const res = await fetch(`/api/admin/exams/attempts/${encodeURIComponent(attemptId)}`, {
        cache: "no-store",
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.success) {
        toast.error(d?.error || "খাতা লোড করা যায়নি।")
        setDetail(null)
        return
      }
      setDetail(d)
      setFeedback(d.attempt?.feedback || "")

      const existingMap = new Map<string, any>()
      for (const m of d.attempt?.cqMarks || []) {
        existingMap.set(`${m.questionId}:${m.partLabel}`, m)
      }

      const initialMarks: Record<string, CqMarkInput> = {}
      for (const q of d.cqQuestions || []) {
        const parts =
          Array.isArray(q.cqParts) && q.cqParts.length > 0
            ? q.cqParts
            : [{ label: "উত্তর", marks: 10 }]
        for (const p of parts) {
          const key = `${q.id}:${p.label}`
          const prev = existingMap.get(key)
          initialMarks[key] = {
            questionId: q.id,
            partLabel: p.label,
            awarded: prev ? Number(prev.awarded || 0) : 0,
            maxMarks: Number(p.marks || 1),
            comment: prev?.comment || "",
          }
        }
      }
      setMarks(initialMarks)
    } finally {
      setLoadingDetail(false)
    }
  }

  const totalCqAwarded = Object.values(marks).reduce((sum, m) => sum + Number(m.awarded || 0), 0)

  const handleSaveGrade = async () => {
    if (!selectedId) return
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/exams/attempts/${encodeURIComponent(selectedId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cqMarks: Object.values(marks),
          feedback,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.success) {
        toast.error(d?.error || "নম্বর সেভ করা যায়নি।")
        return
      }
      toast.success(`খাতা মূল্যায়ন সম্পন্ন! মোট নম্বর: ${d.attempt.totalScore}/${d.attempt.maxScore}`)
      fetchQueue()
      openAttempt(selectedId)
    } finally {
      setSaving(false)
    }
  }

  const sheets: any[] = detail?.attempt?.answerSheets || []
  const activeSheet = sheets[activeSheetIdx] || null

  return (
    <div className="space-y-4">
      {/* Queue Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {(
            [
              { key: "submitted", label: "অপেক্ষমাণ খাতা (Pending)" },
              { key: "graded", label: "মূল্যায়িত (Graded)" },
              { key: "all", label: "সব খাতা" },
            ] as const
          ).map((tab) => (
            <Button
              key={tab.key}
              type="button"
              size="sm"
              variant={statusFilter === tab.key ? "default" : "outline"}
              onClick={() => setStatusFilter(tab.key)}
              className="min-h-9"
            >
              {tab.label}
            </Button>
          ))}
        </div>
        <Button type="button" size="sm" variant="outline" onClick={fetchQueue} className="gap-1.5 min-h-9">
          <RefreshCw className="size-3.5" aria-hidden="true" />
          <span>রিফ্রেশ</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 items-start">
        {/* Left Queue List */}
        <aside className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-border text-xs font-bold text-muted-foreground">
            খাতার তালিকা ({queue.length})
          </div>
          {loadingQueue ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : queue.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              এই ফিল্টারে কোনো খাতা নেই।
            </div>
          ) : (
            <ul className="divide-y divide-border max-h-[70vh] overflow-y-auto">
              {queue.map((item) => {
                const isSelected = selectedId === item.id
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openAttempt(item.id)}
                      className={`w-full text-left p-3.5 space-y-1 transition-colors cursor-pointer ${
                        isSelected ? "bg-primary/10" : "hover:bg-muted/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-foreground truncate">
                          {item.studentName}
                        </span>
                        <Badge
                          variant={item.status === "graded" ? "secondary" : "default"}
                          className="text-[10px] shrink-0"
                        >
                          {item.status === "graded" ? "Graded" : "Pending"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{item.examTitle}</p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                        <span>MCQ: {item.mcqScore}</span>
                        <span>CQ: {item.cqScore}/{item.cqTotalMarks}</span>
                        {item.answerSheetCount > 0 && (
                          <span className="text-primary font-medium">
                            {item.answerSheetCount}টি ফাইল
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </aside>

        {/* Right Grading Workspace */}
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5 min-h-[420px]">
          {!selectedId ? (
            <div className="py-20 text-center text-sm text-muted-foreground">
              বাম পাশের তালিকা থেকে যেকোনো শিক্ষার্থীর খাতা নির্বাচন করে মূল্যায়ন শুরু করুন।
            </div>
          ) : loadingDetail ? (
            <div className="py-20 flex justify-center">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : !detail ? (
            <div className="py-20 text-center text-sm text-destructive">খাতা লোড করা যায়নি।</div>
          ) : (
            <div className="space-y-5">
              {/* Student & Exam Meta */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-bold text-foreground">
                    {detail.attempt.studentName}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      ({detail.attempt.studentEmail || "no email"})
                    </span>
                  </h2>
                  <p className="text-xs text-muted-foreground">{detail.exam.title}</p>
                </div>
                <div className="text-right text-xs tabular-nums space-y-0.5">
                  <div>
                    MCQ: <strong>{detail.attempt.mcqScore}</strong> · CQ:{" "}
                    <strong className="text-primary">{totalCqAwarded} / {detail.attempt.cqTotalMarks}</strong>
                  </div>
                  <div className="text-muted-foreground inline-flex items-center gap-1">
                    {detail.attempt.status === "graded" ? (
                      <CheckCircle2 className="size-3.5 text-emerald-600" />
                    ) : (
                      <Clock className="size-3.5 text-amber-600" />
                    )}
                    <span>স্ট্যাটাস: {detail.attempt.status}</span>
                  </div>
                </div>
              </div>

              {/* Uploaded Answer Sheets Viewer (Signed URLs from private Supabase bucket) */}
              {sheets.length > 0 && (
                <div className="space-y-2.5 rounded-xl border border-border bg-muted/20 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {sheets.map((s, idx) => (
                        <Button
                          key={s.path}
                          type="button"
                          size="sm"
                          variant={activeSheetIdx === idx ? "default" : "outline"}
                          onClick={() => {
                            setActiveSheetIdx(idx)
                            setZoom(1)
                          }}
                          className="h-8 text-xs gap-1"
                        >
                          <FileText className="size-3" />
                          <span>পৃষ্ঠা {idx + 1}</span>
                        </Button>
                      ))}
                    </div>
                    {activeSheet && (
                      <div className="flex items-center gap-1">
                        {activeSheet.mime !== "application/pdf" && (
                          <>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="size-8"
                              aria-label="Zoom out"
                              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                            >
                              <ZoomOut className="size-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="size-8"
                              aria-label="Reset zoom"
                              onClick={() => setZoom(1)}
                            >
                              <RotateCcw className="size-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              className="size-8"
                              aria-label="Zoom in"
                              onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                            >
                              <ZoomIn className="size-3.5" />
                            </Button>
                          </>
                        )}
                        {activeSheet.signedUrl && (
                          <Button asChild size="sm" variant="outline" className="h-8 text-xs gap-1">
                            <a href={activeSheet.signedUrl} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="size-3" />
                              <span>নতুন ট্যাবে</span>
                            </a>
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {activeSheet?.signedUrl ? (
                    activeSheet.mime === "application/pdf" ? (
                      <iframe
                        title={`Student Answer Sheet ${activeSheet.fileName}`}
                        src={activeSheet.signedUrl}
                        className="w-full h-[520px] rounded-lg border border-border bg-white"
                      />
                    ) : (
                      <div className="overflow-auto max-h-[540px] rounded-lg border border-border bg-background p-2">
                        <img
                          src={activeSheet.signedUrl}
                          alt={activeSheet.fileName}
                          style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }}
                          className="max-w-full rounded transition-transform"
                        />
                      </div>
                    )
                  ) : (
                    <p className="text-xs text-destructive">ফাইলের Signed URL তৈরি করা যায়নি।</p>
                  )}
                </div>
              )}

              {/* CQ Questions + Per-part Mark Entry */}
              <div className="space-y-4">
                {(detail.cqQuestions || []).map((q: any, qIdx: number) => (
                  <div key={q.id} className="rounded-xl border border-border p-4 space-y-3">
                    <div className="text-sm font-bold text-foreground">
                      সৃজনশীল প্রশ্ন #{qIdx + 1}
                    </div>
                    {q.stimulus && (
                      <div className="rounded-lg bg-muted/35 p-3 text-xs">
                        <SafeCourseContent content={q.stimulus} />
                      </div>
                    )}
                    <div className="text-sm">
                      <SafeCourseContent content={q.questionText} />
                    </div>

                    <div className="space-y-3 pt-2 border-t border-border">
                      {(Array.isArray(q.cqParts) && q.cqParts.length > 0
                        ? q.cqParts
                        : [{ label: "উত্তর", marks: 10, text: "", modelAnswer: "" }]
                      ).map((p: any) => {
                        const key = `${q.id}:${p.label}`
                        const entry = marks[key] || {
                          questionId: q.id,
                          partLabel: p.label,
                          awarded: 0,
                          maxMarks: Number(p.marks || 1),
                          comment: "",
                        }
                        return (
                          <div key={key} className="rounded-lg bg-muted/20 border border-border/70 p-3 space-y-2">
                            <div className="flex items-start justify-between gap-2 text-xs font-semibold">
                              <span>
                                ({p.label}) {p.text}
                              </span>
                              <span className="tabular-nums text-muted-foreground shrink-0">
                                পূর্ণমান: {p.marks}
                              </span>
                            </div>

                            {q.typedCqParts?.[p.label] && (
                              <div className="rounded bg-background border border-border/60 p-2.5 text-xs whitespace-pre-wrap">
                                <span className="font-bold text-muted-foreground block mb-0.5">
                                  শিক্ষার্থীর টাইপ করা উত্তর:
                                </span>
                                {q.typedCqParts[p.label]}
                              </div>
                            )}

                            {p.modelAnswer && (
                              <details className="text-xs text-muted-foreground">
                                <summary className="cursor-pointer font-semibold text-emerald-700 dark:text-emerald-400">
                                  আদর্শ উত্তর দেখুন
                                </summary>
                                <div className="mt-1.5 rounded bg-emerald-500/5 p-2 text-foreground">
                                  <SafeCourseContent content={p.modelAnswer} />
                                </div>
                              </details>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 pt-1">
                              <div>
                                <label htmlFor={`mk-${key}`} className="block text-[11px] font-medium text-muted-foreground mb-1">
                                  প্রাপ্ত নম্বর (0–{p.marks})
                                </label>
                                <Input
                                  id={`mk-${key}`}
                                  type="number"
                                  min={0}
                                  max={p.marks}
                                  step={0.5}
                                  value={entry.awarded}
                                  onChange={(e) =>
                                    setMarks((prev) => ({
                                      ...prev,
                                      [key]: { ...entry, awarded: Number(e.target.value) },
                                    }))
                                  }
                                  className="h-9 text-sm tabular-nums"
                                />
                              </div>
                              <div>
                                <label htmlFor={`cm-${key}`} className="block text-[11px] font-medium text-muted-foreground mb-1">
                                  মন্তব্য (ঐচ্ছিক)
                                </label>
                                <Input
                                  id={`cm-${key}`}
                                  type="text"
                                  value={entry.comment}
                                  onChange={(e) =>
                                    setMarks((prev) => ({
                                      ...prev,
                                      [key]: { ...entry, comment: e.target.value },
                                    }))
                                  }
                                  placeholder="যেমন: সমীকরণ ঠিক আছে, একক বাদ পড়েছে..."
                                  className="h-9 text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Overall Feedback + Save */}
              <div className="space-y-2 pt-2 border-t border-border">
                <label htmlFor="overall-feedback" className="block text-xs font-bold text-foreground">
                  সামগ্রিক শিক্ষকের মন্তব্য
                </label>
                <Textarea
                  id="overall-feedback"
                  rows={2}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="শিক্ষার্থীর জন্য পরামর্শ বা উৎসাহমূলক মন্তব্য লিখুন..."
                  className="text-sm"
                />
                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveGrade}
                    className="min-h-10 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                  >
                    {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    <span>নম্বর সেভ ও ফলাফল প্রকাশ করুন</span>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
