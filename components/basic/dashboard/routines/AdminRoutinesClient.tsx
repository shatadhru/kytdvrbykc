"use client"

import React, { useState, useEffect, useMemo, useRef } from "react"
import { toast } from "sonner"
import {
  Calendar,
  Plus,
  Trash2,
  Edit3,
  Copy,
  Check,
  Search,
  Layers,
  Clock,
  Save,
  RotateCcw,
  Image as ImageIcon,
  BookOpen,
  Download,
  Share2,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { MediaUploadField } from "@/components/basic/dashboard/manage-courses/MediaUploadField"
import {
  BANGLA_DAYS,
  CLASS_TYPE_LABELS,
  getBanglaDayFromDate,
  formatBanglaDate,
  parseRoutineLines,
  type CourseRoutineDTO,
} from "@/payload/lib/routines"
import {
  RoutineFacebookSquareCard,
  RoutinePdfExportSheet,
} from "@/components/basic/routines/RoutineExportTemplates"
import {
  downloadElementAsPdf,
  downloadElementAsPng,
  resolveCorsSafeDataUrl,
} from "@/components/basic/routines/routineExporter"

interface CourseOption {
  id: string
  title: string
  slug: string
  status?: string
}

interface BrandInfo {
  name: string
  tagline: string
  logoUrl: string | null
  websiteHost?: string
  contactPhone?: string
}

interface DraftEntry {
  key: string
  date: string
  dayBangla: string
  timeSlot: string
  subjectName: string
  topic: string
  teacherName: string
  classType: "live" | "recorded" | "exam" | "revision"
}

const BANGLA_MONTH_OPTIONS = [
  "জানুয়ারি ২০২৬",
  "ফেব্রুয়ারি ২০২৬",
  "মার্চ ২০২৬",
  "এপ্রিল ২০২৬",
  "মে ২০২৬",
  "জুন ২০২৬",
  "জুলাই ২০২৬",
  "আগস্ট ২০২৬",
  "সেপ্টেম্বর ২০২৬",
  "অক্টোবর ২০২৬",
  "নভেম্বর ২০২৬",
  "ডিসেম্বর ২০২৬",
  "জানুয়ারি ২০২৭",
  "ফেব্রুয়ারি ২০২৭",
  "মার্চ ২০২৭",
  "এপ্রিল ২০২৭",
]

const SUBJECT_SUGGESTIONS = [
  "পদার্থবিজ্ঞান",
  "রসায়ন",
  "সাধারণ গণিত",
  "উচ্চতর গণিত",
  "জীববিজ্ঞান",
  "ইংরেজি",
  "বাংলা",
  "আইসিটি",
]

const TIME_SUGGESTIONS = [
  "সকাল ১০:০০ - ১১:৩০",
  "বিকাল ৪:০০ - ৫:৩০",
  "সন্ধ্যা ৭:০০ - ৮:৩০",
  "রাত ৮:৩০ - ১০:০০",
]

const makeBlankEntry = (): DraftEntry => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  date: "",
  dayBangla: "শনিবার",
  timeSlot: "রাত ৮:৩০ - ১০:০০",
  subjectName: "",
  topic: "",
  teacherName: "",
  classType: "live",
})

export function AdminRoutinesClient() {
  const [routines, setRoutines] = useState<CourseRoutineDTO[]>([])
  const [courses, setCourses] = useState<CourseOption[]>([])
  const [brand, setBrand] = useState<BrandInfo>({
    name: "ইউনিক টিচিং মেথড",
    tagline: "Unique Teaching Method",
    logoUrl: null,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [routineType, setRoutineType] = useState<"monthly" | "permanent">("monthly")
  const [monthLabel, setMonthLabel] = useState("ডিসেম্বর ২০২৬")
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([])
  const [courseSearch, setCourseSearch] = useState("")
  const [isActive, setIsActive] = useState(true)
  const [notes, setNotes] = useState("")
  const [imageId, setImageId] = useState<string | null>(null)
  const [imageUrl, setImageUrl] = useState("")
  const [entries, setEntries] = useState<DraftEntry[]>([makeBlankEntry()])
  const [quickPasteText, setQuickPasteText] = useState("")
  const [quickPasteTime, setQuickPasteTime] = useState("রাত ৮:৩০")

  // Admin Export state (PDF + 1:1 Facebook Image per selected course)
  const [exportLogoDataUrl, setExportLogoDataUrl] = useState<string | null>(null)
  const [exportTargetRoutine, setExportTargetRoutine] = useState<CourseRoutineDTO | null>(null)
  const [exportCourseTitle, setExportCourseTitle] = useState<string>("")
  const [selectedExportCourseByRoutine, setSelectedExportCourseByRoutine] = useState<Record<string, string>>({})
  const [exportingKey, setExportingKey] = useState<string | null>(null)
  const adminPdfRef = useRef<HTMLDivElement>(null)
  const adminFbImgRef = useRef<HTMLDivElement>(null)

  const fetchData = async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/v1/manage/routines", { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "রুটিন ডেটা লোড করা যায়নি।")
      }
      setRoutines(Array.isArray(data.routines) ? data.routines : [])
      setCourses(Array.isArray(data.courses) ? data.courses : [])
      if (data.brand) {
        setBrand(data.brand)
      }
    } catch (err: any) {
      toast.error(err?.message || "লোড করতে সমস্যা হয়েছে।")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchData()
  }, [])

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase()
    if (!q) return courses
    return courses.filter(
      (c) => c.title.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)
    )
  }, [courses, courseSearch])

  const selectedCourseSet = useMemo(() => new Set(selectedCourseIds), [selectedCourseIds])

  const toggleCourse = (id: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const selectAllFiltered = () => {
    const merged = new Set(selectedCourseIds)
    for (const c of filteredCourses) merged.add(c.id)
    setSelectedCourseIds(Array.from(merged))
  }

  const clearCourses = () => setSelectedCourseIds([])

  const resetForm = () => {
    setEditingId(null)
    setTitle("")
    setRoutineType("monthly")
    setMonthLabel("ডিসেম্বর ২০২৬")
    setSelectedCourseIds([])
    setIsActive(true)
    setNotes("")
    setImageId(null)
    setImageUrl("")
    setEntries([makeBlankEntry()])
  }

  const startEdit = (r: CourseRoutineDTO) => {
    setEditingId(r.id)
    setTitle(r.title)
    setRoutineType(r.routineType)
    setMonthLabel(r.monthLabel || "ডিসেম্বর ২০২৬")
    setSelectedCourseIds(r.courses.map((c) => c.id))
    setIsActive(r.isActive)
    setNotes(r.notes || "")
    setImageId(r.imageId)
    setImageUrl(r.imageUrl || "")
    setEntries(
      r.entries.length > 0
        ? r.entries.map((e, idx) => ({
            key: `${e.id || idx}-${Date.now()}`,
            date: e.date || "",
            dayBangla: e.dayBangla || "শনিবার",
            timeSlot: e.timeSlot || "",
            subjectName: e.subjectName || "",
            topic: e.topic || "",
            teacherName: e.teacherName || "",
            classType: e.classType || "live",
          }))
        : [makeBlankEntry()]
    )
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const updateEntry = (idx: number, patch: Partial<DraftEntry>) => {
    setEntries((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row
        const next = { ...row, ...patch }
        if (typeof patch.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(patch.date)) {
          next.dayBangla = getBanglaDayFromDate(patch.date)
        }
        return next
      })
    )
  }

  const addEntry = () => setEntries((prev) => [...prev, makeBlankEntry()])

  const duplicateEntry = (idx: number) => {
    setEntries((prev) => {
      const target = prev[idx]
      if (!target) return prev
      const copy: DraftEntry = {
        ...target,
        key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      }
      const next = [...prev]
      next.splice(idx + 1, 0, copy)
      return next
    })
  }

  const removeEntry = (idx: number) => {
    setEntries((prev) => (prev.length <= 1 ? [makeBlankEntry()] : prev.filter((_, i) => i !== idx)))
  }

  const handleQuickPasteApply = () => {
    const parsed = parseRoutineLines(quickPasteText, quickPasteTime.trim() || "রাত ৮:৩০")
    if (parsed.length === 0) {
      toast.error("সঠিক ফরম্যাটে লাইন লিখুন (যেমন: 9-12-2026 রসায়ন ১০ম অধ্যায়।)")
      return
    }
    setEntries(
      parsed.map((p, i) => ({
        ...p,
        key: `qp-${Date.now()}-${i}`,
      }))
    )
    setQuickPasteText("")
    toast.success(`${parsed.length}টি ক্লাস সারি স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে!`)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error("রুটিনের শিরোনাম লিখুন।")
      return
    }
    if (selectedCourseIds.length === 0) {
      toast.error("কমপক্ষে ১টি কোর্স নির্বাচন করুন (বাল্ক সিলেকশন সাপোর্টেড)।")
      return
    }

    const validEntries = entries.filter(
      (row) => row.subjectName.trim() && row.timeSlot.trim()
    )
    if (validEntries.length === 0 && !imageUrl.trim() && !imageId) {
      toast.error("ক্লাস শিডিউল যোগ করুন অথবা রুটিন ছবি আপলোড করুন।")
      return
    }

    setSaving(true)
    try {
      const payloadBody = {
        ...(editingId ? { id: editingId } : {}),
        title: title.trim(),
        routineType,
        monthLabel: routineType === "monthly" ? monthLabel.trim() || "চলতি মাস" : "স্থায়ী রুটিন",
        courseIds: selectedCourseIds,
        isActive,
        notes: notes.trim(),
        imageId,
        imageUrl: imageUrl.trim(),
        entries: validEntries.map((row) => ({
          date: row.date,
          dayBangla: row.dayBangla,
          timeSlot: row.timeSlot.trim(),
          subjectName: row.subjectName.trim(),
          topic: row.topic.trim(),
          teacherName: row.teacherName.trim(),
          classType: row.classType,
        })),
      }

      const res = await fetch("/api/v1/manage/routines", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "রুটিন সংরক্ষণ করা যায়নি।")
      }

      toast.success(data.message || "রুটিন সংরক্ষিত হয়েছে!")
      resetForm()
      await fetchData()
    } catch (err: any) {
      toast.error(err?.message || "সংরক্ষণে ত্রুটি হয়েছে।")
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (r: CourseRoutineDTO) => {
    try {
      const res = await fetch("/api/v1/manage/routines", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: r.id, isActive: !r.isActive }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) throw new Error(data.error || "আপডেট ব্যর্থ")
      toast.success(!r.isActive ? "রুটিন সক্রিয় করা হয়েছে" : "রুটিন নিষ্ক্রিয় করা হয়েছে")
      await fetchData()
    } catch (err: any) {
      toast.error(err?.message || "আপডেট করা যায়নি।")
    }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm("আপনি কি নিশ্চিতভাবে এই রুটিনটি মুছে ফেলতে চান?")) return
    try {
      const res = await fetch(`/api/v1/manage/routines?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) throw new Error(data.error || "ডিলিট করা যায়নি")
      toast.success("রুটিন মুছে ফেলা হয়েছে।")
      if (editingId === id) resetForm()
      await fetchData()
    } catch (err: any) {
      toast.error(err?.message || "ডিলিট ব্যর্থ হয়েছে।")
    }
  }

  const handleAdminExport = async (r: CourseRoutineDTO, format: "pdf" | "fb-png") => {
    const key = `${r.id}:${format}`
    setExportingKey(key)
    try {
      const chosenCourse =
        selectedExportCourseByRoutine[r.id] ||
        r.courses[0]?.title ||
        r.title
      const safeLogo = await resolveCorsSafeDataUrl(brand.logoUrl)
      setExportLogoDataUrl(safeLogo)
      setExportTargetRoutine(r)
      setExportCourseTitle(chosenCourse)
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )

      if (format === "pdf") {
        if (!adminPdfRef.current) throw new Error("PDF টেমপ্লেট পাওয়া যায়নি।")
        await downloadElementAsPdf(adminPdfRef.current, `${chosenCourse}-${r.title}-PDF`)
        toast.success("অফিশিয়াল রুটিন PDF ডাউনলোড হয়েছে!")
      } else {
        if (!adminFbImgRef.current) throw new Error("1:1 ইমেজ টেমপ্লেট পাওয়া যায়নি।")
        await downloadElementAsPng(adminFbImgRef.current, `${chosenCourse}-Facebook-1x1`)
        toast.success(`"${chosenCourse}" এর 1:1 Facebook ছবি ডাউনলোড হয়েছে!`)
      }
    } catch (err: any) {
      console.error("Admin routine export failed:", err)
      toast.error("ডাউনলোড করতে সমস্যা হয়েছে, আবার চেষ্টা করুন।")
    } finally {
      setExportingKey(null)
    }
  }

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6 p-3 sm:p-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shadow-xs ring-2 ring-rose-500/40">
              <Calendar className="size-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-foreground">
                ক্লাস রুটিন ম্যানেজমেন্ট (বাল্ক ও কোর্স-ভিত্তিক)
              </h1>
              <p className="text-xs text-muted-foreground">
                এক বা একাধিক কোর্স একসাথে সিলেক্ট করে মান্থলি (সরাসরি মাসের নাম) অথবা স্থায়ী বাংলা রুটিন, PDF এবং Facebook 1:1 পোস্ট ইমেজ তৈরি করুন।
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-xs border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold">
              মোট রুটিন: {routines.length}টি
            </Badge>
            {editingId && (
              <Button type="button" variant="outline" size="sm" onClick={resetForm} className="gap-1.5 cursor-pointer">
                <RotateCcw className="size-3.5" />
                নতুন তৈরি করুন
              </Button>
            )}
          </div>
        </div>

        {/* Builder Card */}
        <Card className="border-2 border-emerald-600/20 shadow-xs">
          <CardHeader className="border-b border-border/60 pb-4">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              {editingId ? <Edit3 className="size-4 text-rose-600" /> : <Plus className="size-4 text-emerald-700" />}
              <span>{editingId ? "রুটিন সম্পাদনা করুন" : "নতুন ক্লাস রুটিন তৈরি করুন"}</span>
            </CardTitle>
            <CardDescription className="text-xs">
              তারিখ দিলে বার স্বয়ংক্রিয়ভাবে বাংলায় নির্ধারিত হবে। চাইলে রুটিন ছবিও আপলোড করতে পারেন।
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5">
            <form onSubmit={handleSave} className="space-y-6">
              {/* Title, Type, Direct Month Name, Active */}
              <div className="grid gap-4 sm:grid-cols-12">
                <div className="sm:col-span-5 space-y-1.5">
                  <Label htmlFor="routine-title" className="text-xs font-semibold">
                    রুটিনের শিরোনাম *
                  </Label>
                  <Input
                    id="routine-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="যেমন: এসএসসি ২৭ বিজ্ঞান ও গণিত ক্লাস রুটিন"
                    className="h-9 text-xs"
                    required
                  />
                </div>

                <div className="sm:col-span-3 space-y-1.5">
                  <Label className="text-xs font-semibold">রুটিনের ধরন *</Label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border p-1 bg-muted/30">
                    <button
                      type="button"
                      onClick={() => setRoutineType("monthly")}
                      className={`rounded-md py-1.5 text-xs font-bold transition cursor-pointer ${
                        routineType === "monthly"
                          ? "bg-emerald-700 text-white shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      মান্থলি (Monthly)
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoutineType("permanent")}
                      className={`rounded-md py-1.5 text-xs font-bold transition cursor-pointer ${
                        routineType === "permanent"
                          ? "bg-rose-600 text-white shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      স্থায়ী (Permanent)
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="routine-month" className="text-xs font-semibold">
                    {routineType === "monthly" ? "মাসের নাম (সরাসরি)" : "কার্যকারিতা"}
                  </Label>
                  <Input
                    id="routine-month"
                    list="bangla-months-list"
                    value={routineType === "permanent" ? "স্থায়ী রুটিন" : monthLabel}
                    onChange={(e) => setMonthLabel(e.target.value)}
                    disabled={routineType === "permanent"}
                    placeholder="যেমন: ডিসেম্বর ২০২৬"
                    className="h-9 text-xs"
                  />
                  <datalist id="bangla-months-list">
                    {BANGLA_MONTH_OPTIONS.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2 flex flex-col justify-end pb-1">
                  <div className="flex items-center justify-between rounded-lg border border-border px-3 h-9 bg-muted/20">
                    <Label htmlFor="routine-active" className="text-xs font-semibold cursor-pointer">
                      সক্রিয়
                    </Label>
                    <Switch
                      id="routine-active"
                      checked={isActive}
                      onCheckedChange={setIsActive}
                    />
                  </div>
                </div>
              </div>

              {/* Bulk Course Selector */}
              <div className="space-y-2.5 rounded-xl border border-emerald-600/25 bg-emerald-500/[0.03] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="size-4 text-emerald-700" />
                    <Label className="text-xs sm:text-sm font-bold">
                      কোর্স নির্বাচন করুন (একসাথে একাধিক কোর্স / বাল্ক সিলেক্ট) *
                    </Label>
                    <Badge className="bg-rose-600 text-white text-[10px] font-bold">
                      {selectedCourseIds.length}টি নির্বাচিত
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <Input
                        value={courseSearch}
                        onChange={(e) => setCourseSearch(e.target.value)}
                        placeholder="কোর্স খুঁজুন..."
                        className="h-8 pl-8 w-44 sm:w-56 text-xs"
                      />
                    </div>
                    <Button type="button" variant="outline" size="xs" onClick={selectAllFiltered} className="h-8 text-xs cursor-pointer">
                      সব সিলেক্ট
                    </Button>
                    <Button type="button" variant="ghost" size="xs" onClick={clearCourses} className="h-8 text-xs cursor-pointer">
                      মুছুন
                    </Button>
                  </div>
                </div>

                {loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Skeleton className="h-9 w-full rounded-lg" />
                    <Skeleton className="h-9 w-full rounded-lg" />
                    <Skeleton className="h-9 w-full rounded-lg" />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
                    {filteredCourses.map((course) => {
                      const checked = selectedCourseSet.has(course.id)
                      return (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => toggleCourse(course.id)}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition cursor-pointer ${
                            checked
                              ? "border-emerald-700 bg-emerald-600/12 text-foreground font-semibold"
                              : "border-border bg-card hover:bg-muted/50 text-muted-foreground"
                          }`}
                        >
                          <span
                            className={`size-4 rounded flex items-center justify-center shrink-0 border ${
                              checked
                                ? "bg-emerald-700 border-emerald-700 text-white"
                                : "border-border bg-background"
                            }`}
                          >
                            {checked && <Check className="size-3" />}
                          </span>
                          <span className="truncate">{course.title}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Schedule Entries Builder */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                      <Clock className="size-4 text-emerald-700" />
                      <span>ক্লাস সূচি (তারিখ, সময়, বার ও বিষয় — সম্পূর্ণ বাংলায়)</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      বিষয়ের নাম সরাসরি লিখুন অথবা কুইক সাজেশন থেকে বাছুন।
                    </p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={addEntry} className="gap-1.5 h-8 text-xs cursor-pointer border-emerald-600/40 text-emerald-700 dark:text-emerald-300">
                    <Plus className="size-3.5" />
                    নতুন সারি যোগ করুন
                  </Button>
                </div>

                {/* Quick Paste Bulk Line Parser */}
                <div className="rounded-xl border border-dashed border-emerald-600/35 bg-emerald-500/[0.03] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="quick-paste" className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      দ্রুত টেক্সট পেস্ট করে রুটিন তৈরি (যেমন: 9-12-2026 রসায়ন ১০ম অধ্যায়।)
                    </Label>
                    <div className="flex items-center gap-2">
                      <Input
                        value={quickPasteTime}
                        onChange={(e) => setQuickPasteTime(e.target.value)}
                        placeholder="ডিফল্ট সময় (রাত ৮:৩০)"
                        className="h-7 w-36 text-xs"
                      />
                      <Button
                        type="button"
                        size="xs"
                        onClick={handleQuickPasteApply}
                        className="h-7 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                      >
                        অটো-পার্স করুন
                      </Button>
                    </div>
                  </div>
                  <Textarea
                    id="quick-paste"
                    value={quickPasteText}
                    onChange={(e) => setQuickPasteText(e.target.value)}
                    placeholder={"9-12-2026 রসায়ন ১০ম অধ্যায়।\n12-12-2026 রসায়ন ১১ অধ্যায়।"}
                    rows={3}
                    className="text-xs"
                  />
                </div>

                <div className="space-y-3">
                  {entries.map((entry, idx) => (
                    <div
                      key={entry.key}
                      className="rounded-xl border border-border bg-muted/20 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                          ক্লাস #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => duplicateEntry(idx)}
                            title="কপি করুন"
                            className="h-7 px-2 text-xs cursor-pointer"
                          >
                            <Copy className="size-3.5 mr-1" />
                            কপি
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => removeEntry(idx)}
                            title="মুছুন"
                            className="h-7 px-2 text-xs text-destructive hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-12">
                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-[11px]">তারিখ (ঐচ্ছিক)</Label>
                          <Input
                            type="date"
                            value={entry.date}
                            onChange={(e) => updateEntry(idx, { date: e.target.value })}
                            className="h-8 text-xs"
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-[11px]">বার *</Label>
                          <select
                            value={entry.dayBangla}
                            onChange={(e) => updateEntry(idx, { dayBangla: e.target.value })}
                            className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                          >
                            {BANGLA_DAYS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3 space-y-1">
                          <Label className="text-[11px]">সময় *</Label>
                          <Input
                            value={entry.timeSlot}
                            onChange={(e) => updateEntry(idx, { timeSlot: e.target.value })}
                            placeholder="যেমন: রাত ৮:৩০ - ১০:০০"
                            list={`time-list-${idx}`}
                            className="h-8 text-xs"
                          />
                          <datalist id={`time-list-${idx}`}>
                            {TIME_SUGGESTIONS.map((t) => (
                              <option key={t} value={t} />
                            ))}
                          </datalist>
                        </div>

                        <div className="sm:col-span-3 space-y-1">
                          <Label className="text-[11px]">সাবজেক্ট টাইটেল *</Label>
                          <Input
                            value={entry.subjectName}
                            onChange={(e) => updateEntry(idx, { subjectName: e.target.value })}
                            placeholder="যেমন: পদার্থবিজ্ঞান"
                            list={`subj-list-${idx}`}
                            className="h-8 text-xs"
                          />
                          <datalist id={`subj-list-${idx}`}>
                            {SUBJECT_SUGGESTIONS.map((s) => (
                              <option key={s} value={s} />
                            ))}
                          </datalist>
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <Label className="text-[11px]">ধরন</Label>
                          <select
                            value={entry.classType}
                            onChange={(e) =>
                              updateEntry(idx, {
                                classType: e.target.value as DraftEntry["classType"],
                              })
                            }
                            className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                          >
                            {Object.entries(CLASS_TYPE_LABELS).map(([val, lbl]) => (
                              <option key={val} value={val}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-8 space-y-1">
                          <Label className="text-[11px]">অধ্যায় / টপিক</Label>
                          <Input
                            value={entry.topic}
                            onChange={(e) => updateEntry(idx, { topic: e.target.value })}
                            placeholder="যেমন: অধ্যায় ৪: কাজ, ক্ষমতা ও শক্তি (লেকচার ২)"
                            className="h-8 text-xs"
                          />
                        </div>

                        <div className="sm:col-span-4 space-y-1">
                          <Label className="text-[11px]">শিক্ষকের নাম</Label>
                          <Input
                            value={entry.teacherName}
                            onChange={(e) => updateEntry(idx, { teacherName: e.target.value })}
                            placeholder="যেমন: দেলোয়ার স্যার"
                            className="h-8 text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional Image Upload + Notes */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-border p-3.5 bg-card">
                  <MediaUploadField
                    label="রুটিন ইমেজ / পোস্টার আপলোড (ঐচ্ছিক)"
                    accept="image/*"
                    mode="image"
                    mediaId={imageId}
                    url={imageUrl}
                    altHint={title || "Course Routine"}
                    onUploaded={(res) => {
                      setImageId(res.id)
                      setImageUrl(res.url)
                    }}
                    onUrlChange={(val) => setImageUrl(val)}
                    onClear={() => {
                      setImageId(null)
                      setImageUrl("")
                    }}
                  />
                </div>

                <div className="space-y-1.5 rounded-xl border border-border p-3.5 bg-card">
                  <Label htmlFor="routine-notes" className="text-xs font-semibold">
                    বিশেষ নির্দেশনা / নোট (ঐচ্ছিক)
                  </Label>
                  <Textarea
                    id="routine-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="যেমন: প্রতি শুক্রবার সাপ্তাহিক মডেল টেস্ট অনুষ্ঠিত হবে। ক্লাস শুরুর ১০ মিনিট আগে ড্যাশবোর্ডে প্রবেশ করুন।"
                    rows={4}
                    className="text-xs resize-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border/60">
                {editingId && (
                  <Button type="button" variant="outline" onClick={resetForm} className="cursor-pointer">
                    বাতিল
                  </Button>
                )}
                <Button
                  type="submit"
                  disabled={saving}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold gap-1.5 cursor-pointer"
                >
                  <Save className="size-4" />
                  <span>{saving ? "সংরক্ষণ হচ্ছে..." : editingId ? "রুটিন আপডেট করুন" : "রুটিন প্রকাশ করুন"}</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Saved Routines List with PDF & 1:1 Facebook Image Download Buttons */}
        <Card className="border-border/80 shadow-xs">
          <CardHeader className="border-b border-border/60 pb-3">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <BookOpen className="size-4 text-emerald-700" />
              <span>প্রকাশিত রুটিন তালিকা ও এক্সপোর্ট (PDF + FB 1:1 ছবি)</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {loading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : routines.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                এখনও কোনো রুটিন তৈরি করা হয়নি। উপরের ফর্ম থেকে প্রথম রুটিন তৈরি করুন।
              </div>
            ) : (
              <div className="space-y-3">
                {routines.map((r) => {
                  const periodBadge =
                    r.routineType === "permanent"
                      ? "স্থায়ী রুটিন"
                      : r.monthLabel?.trim() || "চলতি মাস"
                  const isPdfBusy = exportingKey === `${r.id}:pdf`
                  const isFbBusy = exportingKey === `${r.id}:fb-png`

                  return (
                    <div
                      key={r.id}
                      className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-emerald-600/20 p-3.5 bg-muted/15"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-foreground">{r.title}</span>
                          <Badge
                            className={
                              r.routineType === "monthly"
                                ? "text-[10px] bg-emerald-700 text-white font-bold"
                                : "text-[10px] bg-rose-600 text-white font-bold"
                            }
                          >
                            {periodBadge}
                          </Badge>
                          {r.imageUrl && (
                            <Badge variant="outline" className="text-[10px] gap-1">
                              <ImageIcon className="size-3" />
                              ছবি যুক্ত
                            </Badge>
                          )}
                          {!r.isActive && (
                            <Badge variant="destructive" className="text-[10px]">
                              নিষ্ক্রিয়
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                          <span>ক্লাস: {r.entries.length}টি</span>
                          <span>•</span>
                          <span>কোর্স ({r.courses.length}): {r.courses.map((c) => c.title).join(", ")}</span>
                        </div>

                        {r.entries.length > 0 && (
                          <div className="text-[11px] text-muted-foreground">
                            প্রথম সারি: {r.entries[0].date ? `${formatBanglaDate(r.entries[0].date)} (` : ""}
                            {r.entries[0].dayBangla}
                            {r.entries[0].date ? ")" : ""} • {r.entries[0].timeSlot} • {r.entries[0].subjectName}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {courses.length > 0 && (
                          <select
                            aria-label="১:১ ছবির জন্য কোর্স বাছুন"
                            value={selectedExportCourseByRoutine[r.id] || r.courses[0]?.title || courses[0]?.title || ""}
                            onChange={(e) =>
                              setSelectedExportCourseByRoutine((prev) => ({
                                ...prev,
                                [r.id]: e.target.value,
                              }))
                            }
                            className="h-8 max-w-[180px] rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground"
                            title="কোন কোর্সের নামে 1:1 ছবি তৈরি হবে তা নির্বাচন করুন"
                          >
                            {r.courses.map((c) => (
                              <option key={`rc-${c.id}`} value={c.title}>
                                {c.title}
                              </option>
                            ))}
                            {courses
                              .filter((ac) => !r.courses.some((rc) => rc.id === ac.id))
                              .map((ac) => (
                                <option key={`ac-${ac.id}`} value={ac.title}>
                                  {ac.title}
                                </option>
                              ))}
                          </select>
                        )}

                        <Button
                          type="button"
                          size="sm"
                          disabled={exportingKey !== null}
                          onClick={() => handleAdminExport(r, "pdf")}
                          className="h-8 px-2.5 text-xs gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                        >
                          {isPdfBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
                          <span>PDF ডাউনলোড</span>
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          disabled={exportingKey !== null}
                          onClick={() => handleAdminExport(r, "fb-png")}
                          className="h-8 px-2.5 text-xs gap-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
                        >
                          {isFbBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Share2 className="size-3.5" />}
                          <span>FB 1:1 ছবি</span>
                        </Button>

                        <Switch checked={r.isActive} onCheckedChange={() => handleToggleActive(r)} />

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => startEdit(r)}
                          className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                        >
                          <Edit3 className="size-3.5" />
                          এডিট
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleDelete(r.id)}
                          className="h-8 px-2.5 text-xs text-destructive border-destructive/30 hover:bg-destructive/10 cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Off-screen Admin Export Mounts (inside viewport at opacity: 0 so browser rasterizes fonts/SVG cleanly) */}
      {exportTargetRoutine && (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            opacity: 0,
            pointerEvents: "none",
            zIndex: -9999,
          }}
        >
          <div ref={adminPdfRef}>
            <RoutinePdfExportSheet
              brand={{
                name: brand.name,
                tagline: brand.tagline,
                logoDataUrl: exportLogoDataUrl,
              }}
              routines={[exportTargetRoutine]}
            />
          </div>
          <div ref={adminFbImgRef} style={{ marginTop: "40px" }}>
            <RoutineFacebookSquareCard
              brand={{
                name: brand.name,
                tagline: brand.tagline,
                logoDataUrl: exportLogoDataUrl,
                websiteHost: brand.websiteHost,
                contactPhone: brand.contactPhone,
              }}
              routine={exportTargetRoutine}
              courseTitle={exportCourseTitle}
            />
          </div>
        </div>
      )}
    </>
  )
}
