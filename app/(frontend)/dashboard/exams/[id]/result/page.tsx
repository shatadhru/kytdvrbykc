"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  ExternalLink,
  Loader2,
  BookOpen,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { SafeCourseContent } from "@/components/basic/courses/SafeCourseContent"

export default function ExamResultPage() {
  const params = useParams<{ id: string }>()
  const examId = params?.id

  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!examId) return
    fetch(`/api/exams/v2/${encodeURIComponent(examId)}/result`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success) setData(d)
        else setError(d?.error || "ফলাফল লোড করা যায়নি।")
      })
      .catch(() => setError("নেটওয়ার্ক ত্রুটি।"))
      .finally(() => setLoading(false))
  }, [examId])

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="max-w-xl mx-auto py-12 space-y-4">
        <p className="text-sm text-destructive">{error || "ফলাফল পাওয়া যায়নি।"}</p>
        <Button asChild variant="outline">
          <Link href="/dashboard/exams">এক্সাম প্যানেলে ফিরে যান</Link>
        </Button>
      </div>
    )
  }

  const { exam, attempt, reviews, hideAnswersUntilEnd } = data
  const isPendingCq = attempt.status === "submitted" && attempt.cqTotalMarks > 0

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <Link
        href="/dashboard/exams"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>সব পরীক্ষায় ফিরে যান</span>
      </Link>

      {/* Score Summary */}
      <section className="rounded-2xl border border-border bg-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-foreground">{exam.title}</h1>
            <p className="text-xs text-muted-foreground mt-1">
              সাবমিট সময়:{" "}
              {attempt.submittedAt
                ? new Date(attempt.submittedAt).toLocaleString("bn-BD", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })
                : "—"}
            </p>
          </div>
          <Badge
            variant={isPendingCq ? "secondary" : attempt.passed ? "default" : "destructive"}
            className="text-xs px-3 py-1"
          >
            {isPendingCq ? "CQ খাতা মূল্যায়নাধীন" : attempt.passed ? "উত্তীর্ণ (Passed)" : "অনুত্তীর্ণ"}
          </Badge>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-border tabular-nums">
          <div className="rounded-xl bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">মোট প্রাপ্ত নম্বর</div>
            <div className="text-xl font-bold text-foreground mt-0.5">
              {attempt.totalScore} / {attempt.maxScore}
            </div>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">শতকরা</div>
            <div className="text-xl font-bold text-foreground mt-0.5">{attempt.percentage}%</div>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">MCQ সঠিক / ভুল</div>
            <div className="text-xl font-bold text-foreground mt-0.5">
              <span className="text-emerald-600">{attempt.mcqCorrect}</span> /{" "}
              <span className="text-rose-600">{attempt.mcqWrong}</span>
            </div>
          </div>
          <div className="rounded-xl bg-muted/40 p-3">
            <div className="text-xs text-muted-foreground">CQ নম্বর</div>
            <div className="text-xl font-bold text-foreground mt-0.5">
              {isPendingCq ? (
                <span className="text-sm font-semibold text-amber-600 inline-flex items-center gap-1">
                  <Clock className="size-3.5" /> পেন্ডিং
                </span>
              ) : (
                `${attempt.cqScore} / ${attempt.cqTotalMarks}`
              )}
            </div>
          </div>
        </div>

        {attempt.feedback && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 mb-1">শিক্ষকের মন্তব্য:</p>
            <p className="text-foreground whitespace-pre-wrap">{attempt.feedback}</p>
          </div>
        )}

        {/* Student's uploaded answer sheets */}
        {Array.isArray(attempt.answerSheets) && attempt.answerSheets.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-border">
            <h2 className="text-xs font-bold text-muted-foreground uppercase">আপলোডকৃত উত্তরপত্রসমূহ</h2>
            <div className="flex flex-wrap gap-2">
              {attempt.answerSheets.map((s: any) => (
                <a
                  key={s.path}
                  href={s.signedUrl || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 py-2 text-xs font-medium text-foreground"
                >
                  <FileText className="size-3.5 text-primary" aria-hidden="true" />
                  <span className="max-w-[180px] truncate">{s.fileName}</span>
                  <ExternalLink className="size-3 text-muted-foreground" aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Detailed Answer Review */}
      {hideAnswersUntilEnd ? (
        <div className="rounded-xl border border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
          পরীক্ষার নির্ধারিত সময় শেষ হওয়ার পর সঠিক উত্তর ও ব্যাখ্যা প্রকাশিত হবে।
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-foreground">বিস্তারিত উত্তর ও ব্যাখ্যা</h2>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href="/dashboard/ai">
                <BookOpen className="size-4" aria-hidden="true" />
                <span>ভুল প্রশ্ন দেলোয়ার স্যারের কাছে বুঝুন</span>
              </Link>
            </Button>
          </div>

          {reviews.map((item: any, idx: number) => (
            <article key={item.id} className="rounded-xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline">
                  {item.type === "cq" ? "CQ" : "MCQ"} #{idx + 1}
                </Badge>
                {item.type === "mcq" && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold ${
                      item.isCorrect ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {item.isCorrect ? (
                      <>
                        <CheckCircle2 className="size-4" aria-hidden="true" /> সঠিক
                      </>
                    ) : (
                      <>
                        <XCircle className="size-4" aria-hidden="true" />{" "}
                        {item.selectedOption ? "ভুল উত্তর" : "উত্তর দেওয়া হয়নি"}
                      </>
                    )}
                  </span>
                )}
              </div>

              {item.stimulus && (
                <div className="rounded-lg bg-muted/40 p-3 text-sm">
                  <SafeCourseContent content={item.stimulus} />
                </div>
              )}

              <div className="font-medium text-sm text-foreground">
                <SafeCourseContent content={item.questionText} />
              </div>

              {item.type === "mcq" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {(["a", "b", "c", "d"] as const).map((k) => {
                    const txt = item.options?.[k]
                    if (!txt) return null
                    const isCorrect = item.correctOption === k
                    const isPicked = item.selectedOption === k
                    return (
                      <div
                        key={k}
                        className={`rounded-lg border px-3 py-2 flex items-start gap-2 ${
                          isCorrect
                            ? "border-emerald-500/60 bg-emerald-500/10 text-foreground"
                            : isPicked
                            ? "border-rose-500/60 bg-rose-500/10 text-foreground"
                            : "border-border bg-background text-muted-foreground"
                        }`}
                      >
                        <strong className="uppercase">{k}.</strong>
                        <SafeCourseContent content={txt} />
                      </div>
                    )
                  })}
                </div>
              )}

              {item.explanation && (
                <div className="rounded-lg bg-muted/30 border border-border/60 p-3 text-xs text-foreground">
                  <strong className="block mb-1 text-muted-foreground">ব্যাখ্যা:</strong>
                  <SafeCourseContent content={item.explanation} />
                </div>
              )}

              {item.type === "cq" && Array.isArray(item.cqParts) && (
                <div className="space-y-2.5 pt-2 border-t border-border">
                  {item.cqParts.map((p: any, pIdx: number) => (
                    <div key={`${p.label}-${pIdx}`} className="rounded-lg border border-border/70 p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span>
                          ({p.label}) {p.text}
                        </span>
                        <span className="tabular-nums text-primary shrink-0">
                          {p.awarded !== null ? `${p.awarded} / ${p.marks}` : `পূর্ণমান ${p.marks}`}
                        </span>
                      </div>
                      {item.typedCqParts?.[p.label] && (
                        <div className="rounded bg-muted/40 p-2">
                          <span className="font-semibold text-muted-foreground">আপনার উত্তর: </span>
                          {item.typedCqParts[p.label]}
                        </div>
                      )}
                      {p.comment && (
                        <div className="text-emerald-700 dark:text-emerald-300 font-medium">
                          মন্তব্য: {p.comment}
                        </div>
                      )}
                      {p.modelAnswer && (
                        <div className="rounded bg-emerald-500/5 border border-emerald-500/20 p-2">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300">আদর্শ উত্তর: </span>
                          <SafeCourseContent content={p.modelAnswer} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </div>
  )
}
