"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, Clock, Lock, FileUp, AlertTriangle, Loader2, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { EXAM_SUBJECT_MAP } from "@/lib/exams/constants"

export default function ExamBriefPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const examId = params?.id

  const [exam, setExam] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!examId) return
    fetch("/api/exams/v2", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const found = (d?.exams || []).find((e: any) => String(e.id) === String(examId))
        if (found) setExam(found)
        else setError("পরীক্ষাটি পাওয়া যায়নি।")
      })
      .catch(() => setError("তথ্য লোড করা যায়নি।"))
      .finally(() => setLoading(false))
  }, [examId])

  const handleStart = async () => {
    setStarting(true)
    setError(null)
    try {
      const res = await fetch(`/api/exams/v2/${encodeURIComponent(examId)}/start`, {
        method: "POST",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) {
        setError(data?.error || "পরীক্ষা শুরু করা যায়নি।")
        setStarting(false)
        return
      }
      router.push(`/dashboard/exams/${examId}/room`)
    } catch {
      setError("নেটওয়ার্ক ত্রুটি। আবার চেষ্টা করুন।")
      setStarting(false)
    }
  }

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!exam) {
    return (
      <div className="max-w-xl mx-auto py-12 space-y-4">
        <p className="text-sm text-destructive">{error || "পরীক্ষাটি পাওয়া যায়নি।"}</p>
        <Button asChild variant="outline">
          <Link href="/dashboard/exams">ফিরে যান</Link>
        </Button>
      </div>
    )
  }

  const alreadyDone = exam.attempt && exam.attempt.status !== "in_progress"

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-12">
      <Link
        href="/dashboard/exams"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>এক্সাম প্যানেলে ফিরে যান</span>
      </Link>

      <div className="rounded-2xl border border-border bg-card p-6 space-y-5">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{EXAM_SUBJECT_MAP[exam.subject] || exam.subject}</Badge>
            <Badge variant="outline" className="tabular-nums">
              মোট {exam.totalMarks} নম্বর
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              {exam.durationMinutes} মিনিট
            </Badge>
          </div>
          <h1 className="text-2xl font-bold text-foreground">{exam.title}</h1>
          {exam.description && <p className="text-sm text-muted-foreground leading-relaxed">{exam.description}</p>}
        </div>

        <div className="border-t border-border pt-4 space-y-3">
          <h2 className="text-sm font-bold text-foreground">পরীক্ষার নিয়মাবলি</h2>
          <ul className="space-y-2.5 text-sm text-muted-foreground">
            <li className="flex items-start gap-2.5">
              <Clock className="size-4 text-foreground shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                পরীক্ষা শুরু করার সাথে সাথে সার্ভার-নিয়ন্ত্রিত <strong className="text-foreground">{exam.durationMinutes} মিনিটের</strong> টাইমার চালু হবে। সময় শেষ হলে খাতা অটো-সাবমিট হয়ে যাবে।
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Lock className="size-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {exam.lockMode === "per-question"
                  ? "প্রতিটি MCQ প্রশ্নে একবার উত্তর সিলেক্ট করলে সেটি সাথে সাথে লক হয়ে যাবে — আর বদলানো যাবে না।"
                  : "পরীক্ষা সাবমিট না করা পর্যন্ত উত্তর পরিবর্তন করা যাবে; সাবমিটের পর পুরো খাতা লক হয়ে যাবে।"}
              </span>
            </li>
            {exam.negativeMarking > 0 && (
              <li className="flex items-start gap-2.5">
                <AlertTriangle className="size-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>প্রতিটি ভুল MCQ উত্তরের জন্য {exam.negativeMarking} নম্বর কাটা যাবে।</span>
              </li>
            )}
            {exam.cqCount > 0 && (
              <li className="flex items-start gap-2.5">
                <FileUp className="size-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  সৃজনশীল (CQ) প্রশ্নে তুমি সরাসরি টাইপ করে উত্তর লিখতে পারবে অথবা খাতায় লিখে ছবি/PDF উত্তরপত্র আপলোড করতে পারবে (শিক্ষক অ্যাডমিন প্যানেল থেকে খাতা কেটে নম্বর দেবেন)।
                </span>
              </li>
            )}
          </ul>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
            {error}
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center gap-3">
          {alreadyDone ? (
            <Button asChild className="min-h-11 px-6">
              <Link href={`/dashboard/exams/${exam.id}/result`}>ফলাফল ও উত্তরপত্র দেখুন</Link>
            </Button>
          ) : (
            <Button
              type="button"
              onClick={handleStart}
              disabled={starting}
              className="min-h-11 px-6 gap-2 font-semibold"
            >
              {starting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-4" aria-hidden="true" />
              )}
              <span>
                {exam.attempt?.status === "in_progress" ? "চলমান পরীক্ষা চালিয়ে যান" : "এখনই পরীক্ষা শুরু করুন"}
              </span>
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
