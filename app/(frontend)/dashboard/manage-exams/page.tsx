"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Plus,
  Search,
  Trash2,
  Eye,
  Upload,
  CheckSquare,
  Square,
  Shuffle,
  Loader2,
  ExternalLink,
  FileCheck2,
  Globe,
  FileEdit,
  Image as ImageIcon,
  AlertTriangle,
  CheckCircle2,
  Layers,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  SafeCourseContent,
  ZoomableImage,
  validateLatexInText,
} from "@/components/basic/courses/SafeCourseContent"
import { AnswerScriptGrader } from "@/components/basic/exams-v2/AnswerScriptGrader"
import {
  ALL_BOARD_CODES,
  EXAM_BOARDS,
  EXAM_SUBJECTS,
  EXAM_SUBJECT_MAP,
  type ExamBoardCode,
} from "@/lib/exams/constants"

interface QuestionDoc {
  id: string
  type: "mcq" | "cq"
  subject: string
  subjectName?: string
  chapterNumber: number
  topic?: string
  boards?: string[]
  year?: number
  rawSourceTags?: string
  stimulus?: string
  questionText: string
  options?: { a?: string; b?: string; c?: string; d?: string }
  correctOption?: string
  explanation?: string
  cqParts?: Array<{ label: string; marks: number; text?: string }>
  images?: Array<{ url: string; caption?: string }>
}

interface AdminExamDoc {
  id: string
  title: string
  kind: string
  subject: string
  durationMinutes: number
  status: "draft" | "published"
  questionCount: number
  attemptCount: number
  pendingReviewCount: number
  startAt?: string
  lockMode?: string
}

export default function AdminManageExamsPage() {
  const [activeTab, setActiveTab] = useState("builder")

  // Support direct link /dashboard/manage-exams?tab=grading from /dashboard sidebar
  useEffect(() => {
    if (typeof window === "undefined") return
    const tabParam = new URLSearchParams(window.location.search).get("tab")
    if (tabParam && ["builder", "exams", "add-question", "checker", "grading"].includes(tabParam)) {
      setActiveTab(tabParam)
    }
  }, [])

  // Exams list state
  const [exams, setExams] = useState<AdminExamDoc[]>([])
  const [loadingExams, setLoadingExams] = useState(true)

  // Builder form state
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [kind, setKind] = useState<"daily" | "chapter" | "model" | "custom">("daily")
  const [subject, setSubject] = useState<string>("chemistry")
  const [durationMinutes, setDurationMinutes] = useState<number>(25)
  const [startAt, setStartAt] = useState<string>("")
  const [endAt, setEndAt] = useState<string>("")
  const [marksPerMcq, setMarksPerMcq] = useState<number>(1)
  const [negativeMarking, setNegativeMarking] = useState<number>(0)
  const [lockMode, setLockMode] = useState<"per-question" | "on-submit">("per-question")
  const [allowTypedCq, setAllowTypedCq] = useState(true)
  const [allowAnswerSheetUpload, setAllowAnswerSheetUpload] = useState(true)
  const [requiresEnrollment, setRequiresEnrollment] = useState(false)
  const [showResult, setShowResult] = useState<"immediate" | "after-end">("immediate")
  const [publishNow, setPublishNow] = useState(true)
  const [creatingExam, setCreatingExam] = useState(false)

  // Question picker filters — ALL boards selected by default!
  const [catalogSubjects, setCatalogSubjects] = useState<Array<{ value: string; label: string }>>([])
  const [qSubject, setQSubject] = useState<string>("chemistry")

  useEffect(() => {
    let alive = true
    fetch("/api/exams/v2/catalog", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive || !d?.success || !Array.isArray(d.classes)) return
        const seen = new Set<string>()
        const merged: Array<{ value: string; label: string }> = []
        for (const cls of d.classes) {
          for (const s of cls.subjects || []) {
            if (!s?.subject || seen.has(s.subject)) continue
            seen.add(s.subject)
            merged.push({
              value: s.subject,
              label: `${cls.classLevel} · ${s.subjectName || s.subject}`,
            })
          }
        }
        if (merged.length > 0) setCatalogSubjects(merged)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const allSubjectOptions = useMemo(() => {
    if (catalogSubjects.length === 0) return EXAM_SUBJECTS
    const seen = new Set(catalogSubjects.map((s) => s.value))
    const extras = EXAM_SUBJECTS.filter((s) => !seen.has(s.value))
    return [...catalogSubjects, ...extras]
  }, [catalogSubjects])
  const [qChapter, setQChapter] = useState<string>("all")
  const [qType, setQType] = useState<string>("all")
  const [qHasImage, setQHasImage] = useState<string>("all")
  const [qHasLatex, setQHasLatex] = useState<string>("all")
  const [qYear, setQYear] = useState<string>("")
  const [selectedBoards, setSelectedBoards] = useState<ExamBoardCode[]>([...ALL_BOARD_CODES])
  const [qSearch, setQSearch] = useState("")
  const [qPage, setQPage] = useState(1)
  const [questions, setQuestions] = useState<QuestionDoc[]>([])
  const [totalQuestions, setTotalQuestions] = useState(0)
  const [loadingQuestions, setLoadingQuestions] = useState(false)
  const [selectedQMap, setSelectedQMap] = useState<Record<string, QuestionDoc>>({})
  const [randomCount, setRandomCount] = useState<number>(10)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [bulkMoveSubject, setBulkMoveSubject] = useState<string>("keep")
  const [bulkMoveChapter, setBulkMoveChapter] = useState<string>("")
  const [bulkImportRaw, setBulkImportRaw] = useState<string>("")
  const [bulkImporting, setBulkImporting] = useState(false)
  const [checkerFilter, setCheckerFilter] = useState<"all" | "issues" | "images">("issues")

  // Manual question creator state
  const [mqType, setMqType] = useState<"mcq" | "cq">("mcq")
  const [mqSubject, setMqSubject] = useState<string>("chemistry")
  const [mqChapter, setMqChapter] = useState<number>(1)
  const [mqTopic, setMqTopic] = useState("")
  const [mqBoards, setMqBoards] = useState<ExamBoardCode[]>([...ALL_BOARD_CODES])
  const [mqYear, setMqYear] = useState<string>("2025")
  const [mqStimulus, setMqStimulus] = useState("")
  const [mqText, setMqText] = useState("")
  const [mqOptA, setMqOptA] = useState("")
  const [mqOptB, setMqOptB] = useState("")
  const [mqOptC, setMqOptC] = useState("")
  const [mqOptD, setMqOptD] = useState("")
  const [mqCorrect, setMqCorrect] = useState<"a" | "b" | "c" | "d">("a")
  const [mqExplanation, setMqExplanation] = useState("")
  const [mqCqParts, setMqCqParts] = useState([
    { label: "ক", marks: 1, text: "", modelAnswer: "" },
    { label: "খ", marks: 2, text: "", modelAnswer: "" },
    { label: "গ", marks: 3, text: "", modelAnswer: "" },
    { label: "ঘ", marks: 4, text: "", modelAnswer: "" },
  ])
  const [mqImages, setMqImages] = useState<Array<{ url: string; caption: string }>>([])
  const [uploadingImg, setUploadingImg] = useState(false)
  const [savingQuestion, setSavingQuestion] = useState(false)

  const fetchExams = useCallback(async () => {
    setLoadingExams(true)
    try {
      const res = await fetch("/api/admin/exams", { cache: "no-store" })
      const d = await res.json().catch(() => ({}))
      if (d?.success && Array.isArray(d.docs)) {
        setExams(d.docs)
      }
    } finally {
      setLoadingExams(false)
    }
  }, [])

  const fetchQuestions = useCallback(async () => {
    setLoadingQuestions(true)
    try {
      const sp = new URLSearchParams({
        page: String(qPage),
        limit: "25",
      })
      if (qSubject !== "all") sp.set("subject", qSubject)
      if (qChapter !== "all") sp.set("chapter", qChapter)
      if (qType !== "all") sp.set("type", qType)
      if (qHasImage !== "all") sp.set("hasImage", qHasImage)
      if (qHasLatex !== "all") sp.set("hasLatex", qHasLatex)
      if (qYear.trim()) sp.set("year", qYear.trim())
      if (selectedBoards.length > 0 && selectedBoards.length < ALL_BOARD_CODES.length) {
        sp.set("boards", selectedBoards.join(","))
      }
      if (qSearch.trim()) sp.set("search", qSearch.trim())

      const res = await fetch(`/api/admin/exams/questions?${sp.toString()}`, { cache: "no-store" })
      const d = await res.json().catch(() => ({}))
      if (d?.success) {
        setQuestions(Array.isArray(d.docs) ? d.docs : [])
        setTotalQuestions(Number(d.totalDocs || 0))
      }
    } finally {
      setLoadingQuestions(false)
    }
  }, [qSubject, qChapter, qType, qHasImage, qHasLatex, qYear, selectedBoards, qSearch, qPage])

  useEffect(() => {
    fetchExams()
  }, [fetchExams])

  useEffect(() => {
    fetchQuestions()
  }, [fetchQuestions])

  const toggleBoard = (code: ExamBoardCode) => {
    setQPage(1)
    setSelectedBoards((prev) =>
      prev.includes(code) ? prev.filter((b) => b !== code) : [...prev, code],
    )
  }

  const toggleSelectQuestion = (q: QuestionDoc) => {
    setSelectedQMap((prev) => {
      const next = { ...prev }
      if (next[q.id]) delete next[q.id]
      else next[q.id] = q
      return next
    })
  }

  const selectedSummary = useMemo(() => {
    const list = Object.values(selectedQMap)
    let mcq = 0
    let cq = 0
    let cqMarks = 0
    for (const q of list) {
      if (q.type === "cq") {
        cq++
        const sum = (q.cqParts || []).reduce((s, p) => s + Number(p.marks || 0), 0)
        cqMarks += sum > 0 ? sum : 10
      } else {
        mcq++
      }
    }
    return {
      total: list.length,
      mcq,
      cq,
      marks: Math.round((mcq * marksPerMcq + cqMarks) * 100) / 100,
    }
  }, [selectedQMap, marksPerMcq])

  const handleCreateExam = async (useRandom = false) => {
    if (!title.trim()) {
      toast.error("পরীক্ষার শিরোনাম দিন।")
      return
    }
    const pickedIds = Object.keys(selectedQMap)
    if (!useRandom && pickedIds.length === 0) {
      toast.error("কমপক্ষে ১টি প্রশ্ন সিলেক্ট করুন অথবা Random N বাটন ব্যবহার করুন।")
      return
    }

    setCreatingExam(true)
    try {
      const payloadBody: any = {
        title: title.trim(),
        description: description.trim(),
        kind,
        subject,
        chapterNumber: qChapter !== "all" ? Number(qChapter) : undefined,
        questions: pickedIds,
        boardsFilterDefault: selectedBoards,
        durationMinutes,
        startAt: startAt ? new Date(startAt).toISOString() : undefined,
        endAt: endAt ? new Date(endAt).toISOString() : undefined,
        marksPerMcq,
        negativeMarking,
        lockMode,
        allowTypedCq,
        allowAnswerSheetUpload,
        requiresEnrollment,
        showResult,
        status: publishNow ? "published" : "draft",
      }
      if (useRandom) {
        payloadBody.randomSelect = {
          subject: qSubject,
          chapter: qChapter,
          type: qType,
          boards: selectedBoards,
          count: randomCount,
        }
      }

      const res = await fetch("/api/admin/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.success) {
        toast.error(d?.error || "পরীক্ষা তৈরি করা যায়নি।")
        return
      }
      toast.success("নতুন পরীক্ষা সফলভাবে তৈরি হয়েছে!")
      setTitle("")
      setDescription("")
      setSelectedQMap({})
      fetchExams()
      setActiveTab("exams")
    } finally {
      setCreatingExam(false)
    }
  }

  const toggleExamStatus = async (ex: AdminExamDoc) => {
    const nextStatus = ex.status === "published" ? "draft" : "published"
    const res = await fetch(`/api/admin/exams/${encodeURIComponent(ex.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    })
    if (res.ok) {
      toast.success(nextStatus === "published" ? "পরীক্ষা প্রকাশিত হয়েছে।" : "পরীক্ষা ড্রাফটে নেওয়া হয়েছে।")
      fetchExams()
    }
  }

  const deleteExam = async (id: string) => {
    if (!window.confirm("এই পরীক্ষাটি স্থায়ীভাবে মুছে ফেলবেন?")) return
    const res = await fetch(`/api/admin/exams/${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("পরীক্ষা মুছে ফেলা হয়েছে।")
      fetchExams()
    }
  }

  const handleUploadQuestionImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setUploadingImg(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      fd.append("folder", mqSubject)
      const res = await fetch("/api/admin/exams/upload-image", { method: "POST", body: fd })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.success) {
        toast.error(d?.error || "ইমেজ আপলোড ব্যর্থ।")
        return
      }
      setMqImages((prev) => [...prev, { url: d.url, caption: file.name.replace(/\.[^.]+$/, "") }])
      toast.success("ছবি Supabase exam-images বাকেটে আপলোড হয়েছে।")
    } finally {
      setUploadingImg(false)
    }
  }

  const handleSaveManualQuestion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!mqText.trim()) {
      toast.error("প্রশ্নটি লিখুন।")
      return
    }
    setSavingQuestion(true)
    try {
      const res = await fetch("/api/admin/exams/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: mqType,
          subject: mqSubject,
          chapterNumber: mqChapter,
          topic: mqTopic,
          boards: mqBoards,
          year: mqYear ? Number(mqYear) : undefined,
          stimulus: mqType === "cq" ? mqStimulus : "",
          questionText: mqText,
          options:
            mqType === "mcq"
              ? { a: mqOptA, b: mqOptB, c: mqOptC, d: mqOptD }
              : undefined,
          correctOption: mqType === "mcq" ? mqCorrect : undefined,
          explanation: mqExplanation,
          cqParts: mqType === "cq" ? mqCqParts.filter((p) => p.text.trim()) : [],
          images: mqImages,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.success) {
        toast.error(d?.error || "প্রশ্ন সেভ করা যায়নি।")
        return
      }
      toast.success("নতুন প্রশ্ন প্রশ্নব্যাংকে যুক্ত হয়েছে!")
      setMqText("")
      setMqStimulus("")
      setMqOptA("")
      setMqOptB("")
      setMqOptC("")
      setMqOptD("")
      setMqExplanation("")
      setMqImages([])
      fetchQuestions()
    } finally {
      setSavingQuestion(false)
    }
  }

  const toggleSelectAllOnPage = () => {
    const allSelected = questions.length > 0 && questions.every((q) => Boolean(selectedQMap[q.id]))
    setSelectedQMap((prev) => {
      const next = { ...prev }
      if (allSelected) {
        for (const q of questions) delete next[q.id]
      } else {
        for (const q of questions) next[q.id] = q
      }
      return next
    })
  }

  const handleBulkDeleteSelected = async () => {
    const ids = Object.keys(selectedQMap)
    if (ids.length === 0) return
    if (!window.confirm(`নির্বাচিত ${ids.length}টি প্রশ্ন স্থায়ীভাবে মুছে ফেলবেন?`)) return
    setBulkBusy(true)
    try {
      const res = await fetch("/api/admin/exams/questions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.success) {
        toast.error(d?.error || "বাল্ক ডিলিট ব্যর্থ।")
        return
      }
      toast.success(`${d.deletedCount}টি প্রশ্ন মুছে ফেলা হয়েছে।`)
      setSelectedQMap({})
      fetchQuestions()
    } finally {
      setBulkBusy(false)
    }
  }

  const handleBulkUpdateSelected = async () => {
    const ids = Object.keys(selectedQMap)
    if (ids.length === 0) return
    if (bulkMoveSubject === "keep" && !bulkMoveChapter.trim()) {
      toast.error("বাল্ক আপডেটের জন্য নতুন বিষয় বা অধ্যায় দিন।")
      return
    }
    setBulkBusy(true)
    try {
      const res = await fetch("/api/admin/exams/questions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids,
          subject: bulkMoveSubject !== "keep" ? bulkMoveSubject : undefined,
          chapterNumber: bulkMoveChapter.trim() ? Number(bulkMoveChapter) : undefined,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.success) {
        toast.error(d?.error || "বাল্ক আপডেট ব্যর্থ।")
        return
      }
      toast.success(`${d.updatedCount}টি প্রশ্ন আপডেট হয়েছে।`)
      setBulkMoveChapter("")
      setBulkMoveSubject("keep")
      fetchQuestions()
    } finally {
      setBulkBusy(false)
    }
  }

  const parsedBulkPreview = useMemo(() => {
    const raw = bulkImportRaw.trim()
    if (!raw) return [] as Array<{ item: any; issues: string[] }>
    let items: any[] = []
    if (raw.startsWith("[")) {
      try {
        const arr = JSON.parse(raw)
        if (Array.isArray(arr)) items = arr
      } catch {
        return [{ item: null, issues: ["JSON ফরম্যাট সঠিক নয়।"] }]
      }
    } else {
      // Pipe-separated quick format: Question | Opt A | Opt B | Opt C | Opt D | Correct(a/b/c/d) | Explanation
      const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      items = lines.map((line) => {
        const cols = line.split("|").map((c) => c.trim())
        return {
          type: "mcq",
          subject: mqSubject,
          chapterNumber: mqChapter,
          boards: mqBoards,
          year: mqYear ? Number(mqYear) : undefined,
          questionText: cols[0] || "",
          options: { a: cols[1] || "", b: cols[2] || "", c: cols[3] || "", d: cols[4] || "" },
          correctOption: (cols[5] || "a").toLowerCase(),
          explanation: cols[6] || "",
        }
      })
    }

    const seen = new Set<string>()
    return items.slice(0, 200).map((it) => {
      const issues: string[] = []
      const qt = String(it?.questionText || "").trim()
      if (!qt) issues.push("প্রশ্ন খালি")
      const key = qt.toLowerCase().replace(/\s+/g, " ")
      if (key && seen.has(key)) issues.push("ডুপ্লিকেট")
      if (key) seen.add(key)

      const ltx = validateLatexInText(`${qt} ${it?.stimulus || ""} ${it?.options?.a || ""} ${it?.options?.b || ""} ${it?.options?.c || ""} ${it?.options?.d || ""}`)
      if (!ltx.valid) issues.push(`LaTeX ত্রুটি: ${ltx.errors[0]}`)

      if ((it?.type || "mcq") === "mcq") {
        if (!["a", "b", "c", "d"].includes(String(it?.correctOption || "").toLowerCase())) {
          issues.push("সঠিক উত্তর (a/b/c/d) নেই")
        }
        if (!it?.options?.a || !it?.options?.b) issues.push("কমপক্ষে ক ও খ বিকল্প দিন")
      }
      return { item: { subject: mqSubject, chapterNumber: mqChapter, boards: mqBoards, ...it }, issues }
    })
  }, [bulkImportRaw, mqSubject, mqChapter, mqBoards, mqYear])

  const handleBulkImportSave = async () => {
    const validItems = parsedBulkPreview.filter((r) => r.item && r.issues.length === 0).map((r) => r.item)
    if (validItems.length === 0) {
      toast.error("সেভ করার মতো কোনো ত্রুটিমুক্ত প্রশ্ন নেই।")
      return
    }
    setBulkImporting(true)
    try {
      const res = await fetch("/api/admin/exams/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bulk: true, items: validItems }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.success) {
        toast.error(d?.error || "বাল্ক ইমপোর্ট ব্যর্থ।")
        return
      }
      toast.success(`${d.createdCount}টি প্রশ্ন বাল্ক ইমপোর্ট হয়েছে!`)
      setBulkImportRaw("")
      fetchQuestions()
    } finally {
      setBulkImporting(false)
    }
  }

  // O(N) Question Bank Health Checker (LaTeX + Duplicate + Options + Images)
  const checkedQuestions = useMemo(() => {
    const seenText = new Set<string>()
    return questions.map((q) => {
      const issues: string[] = []
      const norm = (q.questionText || "").toLowerCase().replace(/\s+/g, " ").trim()
      if (norm && seenText.has(norm)) issues.push("ডুপ্লিকেট প্রশ্ন")
      if (norm) seenText.add(norm)

      const combined = [
        q.stimulus || "",
        q.questionText || "",
        q.options?.a || "",
        q.options?.b || "",
        q.options?.c || "",
        q.options?.d || "",
      ].join(" ")
      const ltx = validateLatexInText(combined)
      if (!ltx.valid) issues.push(`LaTeX ত্রুটি: ${ltx.errors[0]}`)

      if (q.type === "mcq") {
        if (!["a", "b", "c", "d"].includes(String(q.correctOption || "").toLowerCase())) {
          issues.push("সঠিক উত্তর নির্ধারিত নয়")
        }
        const optCount = [q.options?.a, q.options?.b, q.options?.c, q.options?.d].filter((x) => x && x.trim()).length
        if (optCount < 4) issues.push(`বিকল্প কম (${optCount}/4)`)
      }

      const inlineImgMatches = (combined.match(/!\[[^\]]*\]\(([^)]+)\)/g) || []).length
      const totalImages = (q.images?.length || 0) + inlineImgMatches
      return { q, issues, totalImages }
    })
  }, [questions])

  const pendingReviewsTotal = exams.reduce((s, e) => s + (e.pendingReviewCount || 0), 0)

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">এক্সাম ম্যানেজমেন্ট</h1>
          <p className="text-sm text-muted-foreground mt-1">
            ডেইলি/অধ্যায়ভিত্তিক MCQ ও CQ পরীক্ষা তৈরি করুন, বোর্ড ফিল্টার করে প্রশ্ন বাছাই করুন এবং CQ খাতা মূল্যায়ন করুন।
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="min-h-10 gap-1.5">
            <Link href="/admin/answer-scripts">
              <FileCheck2 className="size-4" aria-hidden="true" />
              <span>/admin খাতা কাটার প্যানেল</span>
              {pendingReviewsTotal > 0 && (
                <Badge variant="destructive" className="ml-1 text-[10px]">
                  {pendingReviewsTotal}
                </Badge>
              )}
              <ExternalLink className="size-3" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="min-h-10 gap-1.5">
            <Link href="/dashboard/exams">
              <Eye className="size-4" aria-hidden="true" />
              <span>স্টুডেন্ট ভিউ</span>
            </Link>
          </Button>
        </div>
      </header>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
        <TabsList className="flex flex-wrap h-auto gap-1 w-fit">
          <TabsTrigger value="builder">নতুন পরীক্ষা ও প্রশ্ন বাছাই</TabsTrigger>
          <TabsTrigger value="exams">
            সব পরীক্ষা ({exams.length})
          </TabsTrigger>
          <TabsTrigger value="add-question">প্রশ্ন মেকার ও বাল্ক ইমপোর্ট</TabsTrigger>
          <TabsTrigger value="checker">
            প্রশ্ন চেকার ও ছবি ({checkedQuestions.filter((c) => c.issues.length > 0).length})
          </TabsTrigger>
          <TabsTrigger value="grading">
            CQ খাতা কাটা {pendingReviewsTotal > 0 ? `(${pendingReviewsTotal})` : ""}
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: EXAM BUILDER */}
        <TabsContent value="builder" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
            {/* Exam Settings Form */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <h2 className="text-base font-bold text-foreground">পরীক্ষার সেটিংস</h2>

              <div className="space-y-1.5">
                <label htmlFor="ex-title" className="block text-xs font-semibold">
                  পরীক্ষার শিরোনাম *
                </label>
                <Input
                  id="ex-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="যেমন: ডেইলি এক্সাম ০১ — রসায়ন অধ্যায় ৩"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ex-desc" className="block text-xs font-semibold">
                  সংক্ষিপ্ত নির্দেশনা
                </label>
                <Textarea
                  id="ex-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="পরীক্ষার সিলেবাস বা বিশেষ নিয়ম..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="ex-kind" className="block text-xs font-semibold">ধরন</label>
                  <Select value={kind} onValueChange={(v) => setKind(v as any)}>
                    <SelectTrigger id="ex-kind"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">ডেইলি এক্সাম</SelectItem>
                      <SelectItem value="chapter">অধ্যায়ভিত্তিক</SelectItem>
                      <SelectItem value="model">মডেল টেস্ট</SelectItem>
                      <SelectItem value="custom">কাস্টম</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ex-subj" className="block text-xs font-semibold">বিষয়</label>
                  <Select value={subject} onValueChange={(v) => v && setSubject(v)}>
                    <SelectTrigger id="ex-subj"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mixed">সমন্বিত বিষয়</SelectItem>
                      {allSubjectOptions.map((s) => (
                        <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="ex-dur" className="block text-[11px] font-semibold">সময় (মিনিট)</label>
                  <Input
                    id="ex-dur"
                    type="number"
                    min={1}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ex-mpm" className="block text-[11px] font-semibold">প্রতি MCQ</label>
                  <Input
                    id="ex-mpm"
                    type="number"
                    step={0.25}
                    min={0.25}
                    value={marksPerMcq}
                    onChange={(e) => setMarksPerMcq(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ex-neg" className="block text-[11px] font-semibold">নেগেটিভ</label>
                  <Input
                    id="ex-neg"
                    type="number"
                    step={0.25}
                    min={0}
                    value={negativeMarking}
                    onChange={(e) => setNegativeMarking(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="ex-start" className="block text-[11px] font-semibold">শুরুর সময় (ঐচ্ছিক)</label>
                  <Input
                    id="ex-start"
                    type="datetime-local"
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="ex-end" className="block text-[11px] font-semibold">শেষ সময় (ঐচ্ছিক)</label>
                  <Input
                    id="ex-end"
                    type="datetime-local"
                    value={endAt}
                    onChange={(e) => setEndAt(e.target.value)}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="ex-lock" className="block text-[11px] font-semibold">উত্তর লক মোড</label>
                  <Select value={lockMode} onValueChange={(v) => setLockMode(v as any)}>
                    <SelectTrigger id="ex-lock" className="text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="per-question">প্রশ্নপ্রতি লক (Strict)</SelectItem>
                      <SelectItem value="on-submit">সাবমিটে লক</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="ex-res" className="block text-[11px] font-semibold">ফলাফল প্রকাশ</label>
                  <Select value={showResult} onValueChange={(v) => setShowResult(v as any)}>
                    <SelectTrigger id="ex-res" className="text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="immediate">সাবমিটের সাথে সাথে</SelectItem>
                      <SelectItem value="after-end">সময় শেষ হওয়ার পর</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-border text-xs">
                <div className="flex items-center justify-between">
                  <label htmlFor="sw-upload">CQ উত্তরপত্র আপলোড চালু</label>
                  <Switch id="sw-upload" checked={allowAnswerSheetUpload} onCheckedChange={setAllowAnswerSheetUpload} />
                </div>
                <div className="flex items-center justify-between">
                  <label htmlFor="sw-typed">CQ টাইপ করে উত্তর চালু</label>
                  <Switch id="sw-typed" checked={allowTypedCq} onCheckedChange={setAllowTypedCq} />
                </div>
                <div className="flex items-center justify-between">
                  <label htmlFor="sw-enr">শুধুমাত্র পেইড শিক্ষার্থী</label>
                  <Switch id="sw-enr" checked={requiresEnrollment} onCheckedChange={setRequiresEnrollment} />
                </div>
                <div className="flex items-center justify-between">
                  <label htmlFor="sw-pub" className="font-semibold text-foreground">সরাসরি প্রকাশ (Publish)</label>
                  <Switch id="sw-pub" checked={publishNow} onCheckedChange={setPublishNow} />
                </div>
              </div>

              {/* Selected Summary + Submit */}
              <div className="rounded-xl bg-muted/40 p-3 text-xs space-y-1 tabular-nums">
                <div className="font-bold text-foreground">
                  নির্বাচিত প্রশ্ন: {selectedSummary.total}টি (MCQ: {selectedSummary.mcq}, CQ: {selectedSummary.cq})
                </div>
                <div className="text-muted-foreground">মোট সম্ভাব্য নম্বর: {selectedSummary.marks}</div>
              </div>

              <div className="space-y-2">
                <Button
                  type="button"
                  disabled={creatingExam}
                  onClick={() => handleCreateExam(false)}
                  className="w-full min-h-11 gap-1.5 font-semibold"
                >
                  {creatingExam ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                  <span>নির্বাচিত প্রশ্ন দিয়ে পরীক্ষা তৈরি করুন</span>
                </Button>

                <div className="flex items-center gap-2 pt-1">
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={randomCount}
                    onChange={(e) => setRandomCount(Number(e.target.value))}
                    aria-label="Random question count"
                    className="w-20 h-9 text-xs tabular-nums"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={creatingExam}
                    onClick={() => handleCreateExam(true)}
                    className="flex-1 h-9 text-xs gap-1.5"
                  >
                    <Shuffle className="size-3.5" aria-hidden="true" />
                    <span>ফিল্টার থেকে Random {randomCount}টি নিয়ে তৈরি</span>
                  </Button>
                </div>
              </div>
            </section>

            {/* Right: Question-wise Picker with Default All-Boards Filter */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-foreground">
                  প্রশ্ন বাছাই করুন (Question-wise) — মোট {totalQuestions}টি পাওয়া গেছে
                </h2>
                {selectedSummary.total > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedQMap({})}
                    className="h-8 text-xs text-destructive"
                  >
                    নির্বাচিত মুছুন ({selectedSummary.total})
                  </Button>
                )}
              </div>

              {/* Subject / Chapter / Type / Image / LaTeX / Year / Search */}
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <Select
                  value={qSubject}
                  onValueChange={(v) => {
                    if (!v) return
                    setQSubject(v)
                    setQPage(1)
                  }}
                >
                  <SelectTrigger aria-label="বিষয় ফিল্টার" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">সব বিষয়</SelectItem>
                    {allSubjectOptions.map((s) => (
                      <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={qChapter}
                  onValueChange={(v) => {
                    if (!v) return
                    setQChapter(v)
                    setQPage(1)
                  }}
                >
                  <SelectTrigger aria-label="অধ্যায় ফিল্টার" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">সব অধ্যায়</SelectItem>
                    {Array.from({ length: 18 }, (_, i) => i + 1).map((n) => (
                      <SelectItem key={n} value={String(n)}>অধ্যায় {n}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={qType}
                  onValueChange={(v) => {
                    if (!v) return
                    setQType(v)
                    setQPage(1)
                  }}
                >
                  <SelectTrigger aria-label="প্রশ্নের ধরন" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">MCQ + CQ</SelectItem>
                    <SelectItem value="mcq">শুধু MCQ</SelectItem>
                    <SelectItem value="cq">শুধু CQ</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={qHasImage}
                  onValueChange={(v) => {
                    if (!v) return
                    setQHasImage(v)
                    setQPage(1)
                  }}
                >
                  <SelectTrigger aria-label="ছবি ফিল্টার" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">সব (ছবিসহ/ছাড়া)</SelectItem>
                    <SelectItem value="yes">শুধু ছবিযুক্ত প্রশ্ন</SelectItem>
                    <SelectItem value="no">ছবি ছাড়া প্রশ্ন</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={qHasLatex}
                  onValueChange={(v) => {
                    if (!v) return
                    setQHasLatex(v)
                    setQPage(1)
                  }}
                >
                  <SelectTrigger aria-label="LaTeX ফিল্টার" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">সব ফরম্যাট</SelectItem>
                    <SelectItem value="yes">LaTeX সমীকরণযুক্ত</SelectItem>
                    <SelectItem value="no">LaTeX ছাড়া</SelectItem>
                  </SelectContent>
                </Select>

                <div className="relative">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-2.5" aria-hidden="true" />
                  <Input
                    value={qSearch}
                    onChange={(e) => {
                      setQSearch(e.target.value)
                      setQPage(1)
                    }}
                    placeholder="খুঁজুন..."
                    aria-label="প্রশ্ন খুঁজুন"
                    className="h-9 pl-8 text-xs"
                  />
                </div>
              </div>

              {/* Bulk Selection & Operations Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/25 px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={toggleSelectAllOnPage}
                    className="h-7 px-2.5 text-[11px] gap-1"
                  >
                    <Layers className="size-3" />
                    <span>এই পাতার সব সিলেক্ট</span>
                  </Button>
                  <Input
                    type="number"
                    value={qYear}
                    onChange={(e) => {
                      setQYear(e.target.value)
                      setQPage(1)
                    }}
                    placeholder="সাল (যেমন 2024)"
                    aria-label="বোর্ড সাল ফিল্টার"
                    className="h-7 w-28 text-[11px]"
                  />
                </div>
                {selectedSummary.total > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Select value={bulkMoveSubject} onValueChange={(v) => v && setBulkMoveSubject(v)}>
                      <SelectTrigger className="h-7 w-36 text-[11px]"><SelectValue placeholder="বিষয় পরিবর্তন" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="keep">বিষয় অপরিবর্তিত</SelectItem>
                        {allSubjectOptions.map((s) => (
                          <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      value={bulkMoveChapter}
                      onChange={(e) => setBulkMoveChapter(e.target.value)}
                      placeholder="অধ্যায় নং"
                      className="h-7 w-20 text-[11px]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={bulkBusy}
                      onClick={handleBulkUpdateSelected}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      বাল্ক আপডেট ({selectedSummary.total})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={bulkBusy}
                      onClick={handleBulkDeleteSelected}
                      className="h-7 px-2.5 text-[11px] gap-1"
                    >
                      <Trash2 className="size-3" />
                      বাল্ক ডিলিট
                    </Button>
                  </div>
                )}
              </div>

              {/* Default All-Boards Multi-select Chips */}
              <div className="space-y-1.5 rounded-xl bg-muted/30 border border-border/70 p-3">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-foreground">
                    বোর্ড ফিল্টার (ডিফল্ট: সব বোর্ড নির্বাচিত — {selectedBoards.length}/{ALL_BOARD_CODES.length})
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBoards([...ALL_BOARD_CODES])
                        setQPage(1)
                      }}
                      className="text-primary hover:underline cursor-pointer font-medium"
                    >
                      সব সিলেক্ট
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBoards([])
                        setQPage(1)
                      }}
                      className="text-muted-foreground hover:underline cursor-pointer"
                    >
                      আনসিলেক্ট
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EXAM_BOARDS.map((b) => {
                    const active = selectedBoards.includes(b.value)
                    return (
                      <button
                        key={b.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleBoard(b.value)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {b.label.split(" ")[0]}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Question Rows */}
              {loadingQuestions ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                </div>
              ) : questions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-12 text-center text-xs text-muted-foreground">
                  এই ফিল্টারে কোনো প্রশ্ন পাওয়া যায়নি। &ldquo;প্রশ্নব্যাংকে প্রশ্ন যোগ&rdquo; ট্যাব থেকে নতুন প্রশ্ন যুক্ত করুন।
                </div>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                  {questions.map((q) => {
                    const checked = Boolean(selectedQMap[q.id])
                    const optLabels: Record<"a" | "b" | "c" | "d", string> = {
                      a: "ক",
                      b: "খ",
                      c: "গ",
                      d: "ঘ",
                    }
                    const correctKey = (q.correctOption || "").toLowerCase() as "a" | "b" | "c" | "d"
                    return (
                      <li key={q.id}>
                        <button
                          type="button"
                          onClick={() => toggleSelectQuestion(q)}
                          className={`w-full text-left flex items-start gap-3 p-3.5 transition-colors cursor-pointer ${
                            checked ? "bg-primary/10" : "hover:bg-muted/40"
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="size-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                          ) : (
                            <Square className="size-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant={q.type === "cq" ? "default" : "secondary"} className="text-[10px]">
                                {q.type.toUpperCase()}
                              </Badge>
                              <span className="text-[11px] font-medium text-muted-foreground">
                                {q.subjectName || EXAM_SUBJECT_MAP[q.subject] || q.subject} · অধ্যায় {q.chapterNumber}
                              </span>
                              {q.type === "mcq" && optLabels[correctKey] && (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                                >
                                  সঠিক উত্তর: {optLabels[correctKey]}
                                </Badge>
                              )}
                              {q.rawSourceTags && (
                                <span className="text-[11px] text-primary font-medium">{q.rawSourceTags}</span>
                              )}
                            </div>

                            {/* Stimulus if present */}
                            {q.stimulus && (
                              <div className="rounded-lg bg-muted/50 border border-border/60 px-2.5 py-2 text-xs text-muted-foreground">
                                <SafeCourseContent content={q.stimulus} className="text-xs text-foreground/90" />
                              </div>
                            )}

                            {/* Main Question Text */}
                            <div className="text-xs sm:text-sm font-medium text-foreground leading-relaxed">
                              <SafeCourseContent content={q.questionText} className="text-xs sm:text-sm text-foreground" />
                            </div>

                            {/* MCQ Options (ক, খ, গ, ঘ) with Correct Answer Highlighted */}
                            {q.type === "mcq" && q.options && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-0.5">
                                {(["a", "b", "c", "d"] as const).map((k) => {
                                  const optVal = q.options?.[k]
                                  if (!optVal) return null
                                  const isCorrect = correctKey === k
                                  return (
                                    <div
                                      key={k}
                                      className={`flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                                        isCorrect
                                          ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100 font-semibold"
                                          : "border-border/70 bg-background/70 text-foreground/90"
                                      }`}
                                    >
                                      <span
                                        className={`shrink-0 font-bold ${
                                          isCorrect ? "text-emerald-700 dark:text-emerald-300" : "text-muted-foreground"
                                        }`}
                                      >
                                        ({optLabels[k]})
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <SafeCourseContent content={optVal} className="text-xs" />
                                      </div>
                                      {isCorrect && (
                                        <CheckCircle2
                                          className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </div>
                                  )
                                })}
                              </div>
                            )}

                            {/* CQ Sub-questions (ক, খ, গ, ঘ) */}
                            {q.type === "cq" && Array.isArray(q.cqParts) && q.cqParts.length > 0 && (
                              <div className="space-y-1 pt-0.5 pl-2 border-l-2 border-primary/30">
                                {q.cqParts.map((part, pIdx) => (
                                  <div key={`${part.label}-${pIdx}`} className="flex items-start gap-1.5 text-xs text-foreground/90">
                                    <span className="font-bold text-primary shrink-0">
                                      {part.label}) [{part.marks}]
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <SafeCourseContent content={part.text || ""} className="text-xs" />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Brief Explanation Preview */}
                            {q.explanation && (
                              <div className="text-[11px] text-muted-foreground bg-muted/35 rounded-md px-2.5 py-1.5 line-clamp-2">
                                <span className="font-semibold text-foreground/80">ব্যাখ্যা: </span>
                                <SafeCourseContent content={q.explanation} className="inline text-[11px] text-muted-foreground" />
                              </div>
                            )}

                            {Array.isArray(q.images) && q.images.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                                {q.images.map((im, imIdx) => (
                                  <ZoomableImage
                                    key={`${im.url}-${imIdx}`}
                                    src={im.url}
                                    alt={im.caption || "প্রশ্নের চিত্র"}
                                    caption={im.caption}
                                    maxHeightClass="max-h-20"
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}

              {/* Simple Pagination */}
              {totalQuestions > 25 && (
                <div className="flex items-center justify-between pt-2 text-xs">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={qPage <= 1}
                    onClick={() => setQPage((p) => Math.max(1, p - 1))}
                  >
                    আগের পাতা
                  </Button>
                  <span className="tabular-nums text-muted-foreground">পৃষ্ঠা {qPage}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={qPage * 25 >= totalQuestions}
                    onClick={() => setQPage((p) => p + 1)}
                  >
                    পরের পাতা
                  </Button>
                </div>
              )}
            </section>
          </div>
        </TabsContent>

        {/* TAB 2: EXAMS LIST */}
        <TabsContent value="exams" className="space-y-3">
          {loadingExams ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          ) : exams.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
              এখনো কোনো পরীক্ষা তৈরি হয়নি।
            </div>
          ) : (
            exams.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={ex.status === "published" ? "default" : "secondary"}>
                      {ex.status === "published" ? "Published" : "Draft"}
                    </Badge>
                    <Badge variant="outline">{ex.kind}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {EXAM_SUBJECT_MAP[ex.subject] || ex.subject}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-foreground">{ex.title}</h3>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground tabular-nums">
                    <span>প্রশ্ন: {ex.questionCount}টি</span>
                    <span>সময়: {ex.durationMinutes} মি.</span>
                    <span>অংশগ্রহণকারী: {ex.attemptCount} জন</span>
                    {ex.pendingReviewCount > 0 && (
                      <span className="text-rose-600 font-semibold">
                        খাতা কাটা বাকি: {ex.pendingReviewCount}টি
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => toggleExamStatus(ex)}
                    className="h-9 gap-1.5 text-xs"
                  >
                    {ex.status === "published" ? (
                      <>
                        <FileEdit className="size-3.5" /> ড্রাফট করুন
                      </>
                    ) : (
                      <>
                        <Globe className="size-3.5" /> পাবলিশ করুন
                      </>
                    )}
                  </Button>
                  <Button asChild size="sm" variant="outline" className="h-9 text-xs gap-1">
                    <Link href={`/dashboard/exams/${ex.id}`}>
                      <Eye className="size-3.5" /> প্রিভিউ
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${ex.title}`}
                    onClick={() => deleteExam(ex.id)}
                    className="size-9 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </TabsContent>

        {/* TAB 3: ADD MANUAL QUESTION */}
        <TabsContent value="add-question">
          <form
            onSubmit={handleSaveManualQuestion}
            className="max-w-3xl rounded-2xl border border-border bg-card p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-foreground">নতুন প্রশ্ন যুক্ত করুন (MCQ / CQ)</h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="mq-type" className="block text-xs font-semibold">ধরন</label>
                <Select value={mqType} onValueChange={(v) => setMqType(v as any)}>
                  <SelectTrigger id="mq-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mcq">MCQ (বহুনির্বাচনি)</SelectItem>
                    <SelectItem value="cq">CQ (সৃজনশীল)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label htmlFor="mq-subj" className="block text-xs font-semibold">বিষয়</label>
                <Select value={mqSubject} onValueChange={(v) => v && setMqSubject(v)}>
                  <SelectTrigger id="mq-subj"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {allSubjectOptions.map((s) => (
                      <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label htmlFor="mq-ch" className="block text-xs font-semibold">অধ্যায় নং</label>
                <Input
                  id="mq-ch"
                  type="number"
                  min={1}
                  max={20}
                  value={mqChapter}
                  onChange={(e) => setMqChapter(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="mq-topic" className="block text-xs font-semibold">টপিক</label>
                <Input id="mq-topic" value={mqTopic} onChange={(e) => setMqTopic(e.target.value)} placeholder="যেমন: বোর পরমাণু মডেল" />
              </div>
              <div className="space-y-1">
                <label htmlFor="mq-year" className="block text-xs font-semibold">বোর্ড সাল</label>
                <Input id="mq-year" type="number" value={mqYear} onChange={(e) => setMqYear(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold">বোর্ডসমূহ</span>
              <div className="flex flex-wrap gap-1.5">
                {EXAM_BOARDS.map((b) => {
                  const active = mqBoards.includes(b.value)
                  return (
                    <button
                      key={b.value}
                      type="button"
                      onClick={() =>
                        setMqBoards((prev) =>
                          prev.includes(b.value) ? prev.filter((x) => x !== b.value) : [...prev, b.value],
                        )
                      }
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground"
                      }`}
                    >
                      {b.label.split(" ")[0]}
                    </button>
                  )
                })}
              </div>
            </div>

            {mqType === "cq" && (
              <div className="space-y-1">
                <label htmlFor="mq-stim" className="block text-xs font-semibold">উদ্দীপক (LaTeX সমর্থিত)</label>
                <Textarea id="mq-stim" rows={3} value={mqStimulus} onChange={(e) => setMqStimulus(e.target.value)} />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="mq-text" className="block text-xs font-semibold">প্রশ্ন * (LaTeX: $...$)</label>
              <Textarea id="mq-text" rows={3} required value={mqText} onChange={(e) => setMqText(e.target.value)} />
            </div>

            {/* Image upload to Supabase exam-images bucket */}
            <div className="space-y-2 rounded-xl border border-dashed border-border p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">প্রশ্নের চিত্র (Supabase exam-images বাকেট)</span>
                <label className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background hover:bg-muted px-3 py-1.5 text-xs font-medium cursor-pointer">
                  {uploadingImg ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                  <span>ছবি আপলোড</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadQuestionImage} className="sr-only" />
                </label>
              </div>
              {mqImages.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {mqImages.map((im, i) => (
                    <div key={im.url} className="relative rounded-lg border border-border p-1.5 bg-background">
                      <img src={im.url} alt={im.caption} className="h-20 w-auto rounded object-contain" />
                      <button
                        type="button"
                        onClick={() => setMqImages((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute -top-2 -right-2 size-5 rounded-full bg-destructive text-white text-[10px] font-bold"
                        aria-label="Remove image"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {mqType === "mcq" ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Input value={mqOptA} onChange={(e) => setMqOptA(e.target.value)} placeholder="ক (A) বিকল্প" aria-label="Option A" />
                  <Input value={mqOptB} onChange={(e) => setMqOptB(e.target.value)} placeholder="খ (B) বিকল্প" aria-label="Option B" />
                  <Input value={mqOptC} onChange={(e) => setMqOptC(e.target.value)} placeholder="গ (C) বিকল্প" aria-label="Option C" />
                  <Input value={mqOptD} onChange={(e) => setMqOptD(e.target.value)} placeholder="ঘ (D) বিকল্প" aria-label="Option D" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="mq-cor" className="block text-xs font-semibold">সঠিক উত্তর</label>
                    <Select value={mqCorrect} onValueChange={(v) => setMqCorrect(v as any)}>
                      <SelectTrigger id="mq-cor"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="a">ক (A)</SelectItem>
                        <SelectItem value="b">খ (B)</SelectItem>
                        <SelectItem value="c">গ (C)</SelectItem>
                        <SelectItem value="d">ঘ (D)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="mq-exp" className="block text-xs font-semibold">সংক্ষিপ্ত ব্যাখ্যা</label>
                    <Input id="mq-exp" value={mqExplanation} onChange={(e) => setMqExplanation(e.target.value)} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {mqCqParts.map((part, idx) => (
                  <div key={part.label} className="rounded-lg border border-border p-3 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <span>({part.label})</span>
                      <Input
                        type="number"
                        min={1}
                        max={10}
                        value={part.marks}
                        onChange={(e) =>
                          setMqCqParts((prev) =>
                            prev.map((p, i) => (i === idx ? { ...p, marks: Number(e.target.value) } : p)),
                          )
                        }
                        className="w-16 h-7 text-xs"
                        aria-label={`Marks for ${part.label}`}
                      />
                      <span className="text-muted-foreground font-normal">নম্বর</span>
                    </div>
                    <Input
                      value={part.text}
                      onChange={(e) =>
                        setMqCqParts((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, text: e.target.value } : p)),
                        )
                      }
                      placeholder={`(${part.label}) অংশের প্রশ্ন...`}
                    />
                    <Textarea
                      rows={2}
                      value={part.modelAnswer}
                      onChange={(e) =>
                        setMqCqParts((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, modelAnswer: e.target.value } : p)),
                        )
                      }
                      placeholder={`(${part.label}) আদর্শ উত্তর (ঐচ্ছিক)...`}
                      className="text-xs"
                    />
                  </div>
                ))}
              </div>
            )}

            <Button type="submit" disabled={savingQuestion} className="min-h-11 px-6 gap-1.5 font-semibold">
              {savingQuestion ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
              <span>প্রশ্নব্যাংকে সেভ করুন</span>
            </Button>

            {/* Live LaTeX & Image Preview */}
            {(mqText.trim() || mqStimulus.trim()) && (
              <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-2">
                <p className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  লাইভ LaTeX ও চিত্র প্রিভিউ:
                </p>
                {mqStimulus.trim() && <SafeCourseContent content={mqStimulus} className="text-xs text-foreground" />}
                {mqText.trim() && <SafeCourseContent content={mqText} className="text-sm text-foreground font-medium" />}
                {mqType === "mcq" && (mqOptA || mqOptB || mqOptC || mqOptD) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-xs">
                    {[
                      { k: "ক", v: mqOptA, id: "a" },
                      { k: "খ", v: mqOptB, id: "b" },
                      { k: "গ", v: mqOptC, id: "c" },
                      { k: "ঘ", v: mqOptD, id: "d" },
                    ].map(
                      (o) =>
                        o.v && (
                          <div
                            key={o.id}
                            className={`rounded-lg border px-2.5 py-1.5 ${
                              mqCorrect === o.id ? "border-emerald-500 bg-emerald-500/10" : "border-border bg-background"
                            }`}
                          >
                            <span className="font-bold mr-1">({o.k})</span>
                            <SafeCourseContent content={o.v} className="inline text-xs text-foreground" />
                          </div>
                        ),
                    )}
                  </div>
                )}
              </div>
            )}
          </form>

          {/* Bulk Question Importer */}
          <section className="mt-6 max-w-4xl rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-foreground">বাল্ক প্রশ্ন ইমপোর্ট (JSON বা পাইপ ফরম্যাট)</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  প্রতি লাইনে <code>প্রশ্ন | ক | খ | গ | ঘ | সঠিক(a/b/c/d) | ব্যাখ্যা</code> অথবা JSON অ্যারে পেস্ট করুন। স্বয়ংক্রিয়ভাবে LaTeX ও ডুপ্লিকেট চেক হবে।
                </p>
              </div>
              {parsedBulkPreview.length > 0 && (
                <Badge variant="outline" className="text-xs tabular-nums">
                  মোট: {parsedBulkPreview.length} · সঠিক: {parsedBulkPreview.filter((p) => p.issues.length === 0).length}
                </Badge>
              )}
            </div>

            <Textarea
              rows={6}
              value={bulkImportRaw}
              onChange={(e) => setBulkImportRaw(e.target.value)}
              placeholder={"$F = ma$ কোন সূত্র? | ১ম সূত্র | ২য় সূত্র | ৩য় সূত্র | মহাকর্ষ | b | নিউটনের ২য় সূত্র\nপানির সংকেত কোনটি? | $H_2O$ | $CO_2$ | $O_2$ | $NaCl$ | a | পানির সংকেত H2O"}
              className="font-mono text-xs"
            />

            {parsedBulkPreview.length > 0 && (
              <div className="space-y-2 max-h-72 overflow-y-auto rounded-xl border border-border p-3 bg-muted/20">
                {parsedBulkPreview.slice(0, 25).map((row, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg border p-2.5 text-xs space-y-1 ${
                      row.issues.length > 0 ? "border-destructive/50 bg-destructive/5" : "border-emerald-500/30 bg-background"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">#{idx + 1}</span>
                      {row.issues.length > 0 ? (
                        <span className="text-destructive font-semibold">{row.issues.join(" · ")}</span>
                      ) : (
                        <span className="text-emerald-600 font-semibold inline-flex items-center gap-1">
                          <CheckCircle2 className="size-3" /> প্রস্তুত
                        </span>
                      )}
                    </div>
                    {row.item?.questionText && (
                      <SafeCourseContent content={row.item.questionText} className="text-xs text-foreground" />
                    )}
                  </div>
                ))}
              </div>
            )}

            <Button
              type="button"
              disabled={bulkImporting || parsedBulkPreview.filter((p) => p.issues.length === 0).length === 0}
              onClick={handleBulkImportSave}
              className="min-h-10 gap-1.5 font-semibold"
            >
              {bulkImporting ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
              <span>
                ত্রুটিমুক্ত {parsedBulkPreview.filter((p) => p.issues.length === 0).length}টি প্রশ্ন বাল্ক সেভ করুন
              </span>
            </Button>
          </section>
        </TabsContent>

        {/* TAB 5: QUESTION CHECKER & IMAGE INSPECTOR */}
        <TabsContent value="checker" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={checkerFilter === "issues" ? "default" : "outline"}
                onClick={() => setCheckerFilter("issues")}
                className="h-9 text-xs gap-1.5"
              >
                <AlertTriangle className="size-3.5" />
                <span>ত্রুটিযুক্ত প্রশ্ন ({checkedQuestions.filter((c) => c.issues.length > 0).length})</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={checkerFilter === "images" ? "default" : "outline"}
                onClick={() => {
                  setCheckerFilter("images")
                  setQHasImage("yes")
                }}
                className="h-9 text-xs gap-1.5"
              >
                <ImageIcon className="size-3.5" />
                <span>শুধু ছবিযুক্ত প্রশ্ন ({checkedQuestions.filter((c) => c.totalImages > 0).length})</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={checkerFilter === "all" ? "default" : "outline"}
                onClick={() => {
                  setCheckerFilter("all")
                  setQHasImage("all")
                }}
                className="h-9 text-xs"
              >
                সব প্রশ্ন ({checkedQuestions.length})
              </Button>
            </div>
            <span className="text-xs text-muted-foreground">
              ছবিতে ক্লিক করলে বড় করে (Zoom) দেখা যাবে
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {checkedQuestions
              .filter((row) =>
                checkerFilter === "issues"
                  ? row.issues.length > 0
                  : checkerFilter === "images"
                  ? row.totalImages > 0
                  : true,
              )
              .map(({ q, issues, totalImages }) => (
                <div
                  key={q.id}
                  className={`rounded-xl border p-4 space-y-2.5 bg-card ${
                    issues.length > 0 ? "border-rose-500/50" : "border-border"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={q.type === "cq" ? "default" : "secondary"} className="text-[10px]">
                        {q.type.toUpperCase()}
                      </Badge>
                      <span className="text-xs font-medium text-muted-foreground">
                        {EXAM_SUBJECT_MAP[q.subject] || q.subject} · অধ্যায় {q.chapterNumber}
                      </span>
                      {totalImages > 0 && (
                        <Badge variant="outline" className="text-[10px] gap-1">
                          <ImageIcon className="size-3" /> {totalImages} ছবি
                        </Badge>
                      )}
                    </div>
                    {issues.length > 0 ? (
                      <Badge variant="destructive" className="text-[10px]">
                        {issues.length} ত্রুটি
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-600">
                        সঠিক
                      </Badge>
                    )}
                  </div>

                  {issues.length > 0 && (
                    <div className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      {issues.join(" • ")}
                    </div>
                  )}

                  {q.stimulus && (
                    <div className="rounded-lg bg-muted/40 p-2.5 text-xs">
                      <SafeCourseContent content={q.stimulus} className="text-xs text-foreground" />
                    </div>
                  )}

                  <SafeCourseContent content={q.questionText} className="text-sm text-foreground font-medium" />

                  {Array.isArray(q.images) && q.images.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {q.images.map((im, i) => (
                        <ZoomableImage
                          key={`${im.url}-${i}`}
                          src={im.url}
                          alt={im.caption || "প্রশ্নের চিত্র"}
                          caption={im.caption}
                          maxHeightClass="max-h-36"
                        />
                      ))}
                    </div>
                  )}

                  {q.type === "mcq" && q.options && (
                    <div className="grid grid-cols-2 gap-1.5 text-xs pt-1">
                      {(["a", "b", "c", "d"] as const).map((optKey) =>
                        q.options?.[optKey] ? (
                          <div
                            key={optKey}
                            className={`rounded-md border px-2 py-1 ${
                              q.correctOption === optKey
                                ? "border-emerald-500/50 bg-emerald-500/10 font-semibold"
                                : "border-border bg-background"
                            }`}
                          >
                            <SafeCourseContent content={`${optKey.toUpperCase()}) ${q.options[optKey]}`} className="text-xs text-foreground" />
                          </div>
                        ) : null,
                      )}
                    </div>
                  )}
                </div>
              ))}
          </div>
        </TabsContent>

        {/* TAB 4: EMBEDDED SCRIPT GRADER */}
        <TabsContent value="grading">
          <AnswerScriptGrader />
        </TabsContent>
      </Tabs>
    </div>
  )
}
