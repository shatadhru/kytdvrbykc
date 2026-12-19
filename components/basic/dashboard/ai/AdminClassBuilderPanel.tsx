"use client"

import React, { useState, useEffect, useMemo } from "react"
import { toast } from "sonner"
import {
  Video,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  Layers,
  BookOpen,
  Check,
  Search,
  Loader2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  extractYouTubeVideoId,
  isSafeHttpUrl,
  parseAdminClassBlocks,
  type AdminParsedClassItem,
} from "@/payload/lib/ai/parseAdminClassInput"

interface SubjectOption {
  id: string
  name: string
  slug: string
}

interface CourseOption {
  id: string
  title: string
  slug: string
}

export function AdminClassBuilderPanel({
  onClose,
  initialItems,
}: {
  onClose: () => void
  initialItems?: AdminParsedClassItem[]
}) {
  const [rawPaste, setRawPaste] = useState("")
  const [items, setItems] = useState<AdminParsedClassItem[]>(initialItems || [])
  const [playingPreviewKey, setPlayingPreviewKey] = useState<string | null>(null)
  const [subjects, setSubjects] = useState<SubjectOption[]>([])
  const [courses, setCourses] = useState<CourseOption[]>([])
  const [loadingMeta, setLoadingMeta] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const [subjectMode, setSubjectMode] = useState<"existing" | "custom">("existing")
  const [selectedSubjectId, setSelectedSubjectId] = useState("")
  const [customSubjectName, setCustomSubjectName] = useState("")
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([])
  const [courseSearch, setCourseSearch] = useState("")

  useEffect(() => {
    if (initialItems && initialItems.length > 0) {
      setItems(initialItems)
    }
  }, [initialItems])

  useEffect(() => {
    let active = true
    fetch("/api/v1/manage/ai-classes", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d?.success) return
        setSubjects(Array.isArray(d.subjects) ? d.subjects : [])
        setCourses(Array.isArray(d.courses) ? d.courses : [])
        if (d.subjects?.[0]?.id) {
          setSelectedSubjectId(d.subjects[0].id)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingMeta(false)
      })
    return () => {
      active = false
    }
  }, [])

  const filteredCourses = useMemo(() => {
    const q = courseSearch.trim().toLowerCase()
    if (!q) return courses
    return courses.filter(
      (c) => c.title.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)
    )
  }, [courses, courseSearch])

  const handleParse = () => {
    const parsed = parseAdminClassBlocks(rawPaste)
    if (parsed.length === 0) {
      toast.error("ক্লাসের নাম এবং YouTube বা Slide URL দিন।")
      return
    }
    setItems(parsed)
    toast.success(`${parsed.length}টি ক্লাস যাচাই করে ফর্ম পূরণ করা হয়েছে!`)
  }

  const updateItem = (idx: number, patch: Partial<AdminParsedClassItem>) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it
        const next = { ...it, ...patch }
        if (typeof patch.youtubeVideoIdOrUrl === "string") {
          const yt = extractYouTubeVideoId(patch.youtubeVideoIdOrUrl)
          next.youtubeId = yt
          next.isValidYoutube = Boolean(yt)
        }
        if (typeof patch.classSlideUrl === "string") {
          next.isValidSlide = Boolean(
            patch.classSlideUrl.trim() && isSafeHttpUrl(patch.classSlideUrl)
          )
        }
        return next
      })
    )
  }

  const toggleCourse = (id: string) => {
    setSelectedCourseIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const handleSubmit = async () => {
    if (items.length === 0) {
      toast.error("প্রথমে ক্লাস লিংক পেস্ট করে যাচাই করুন।")
      return
    }
    if (subjectMode === "existing" && !selectedSubjectId && selectedCourseIds.length === 0) {
      toast.error("সাবজেক্ট বা কোর্স নির্বাচন করুন।")
      return
    }
    if (subjectMode === "custom" && !customSubjectName.trim()) {
      toast.error("কাস্টম সাবজেক্টের নাম লিখুন।")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/manage/ai-classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId: subjectMode === "existing" ? selectedSubjectId || undefined : undefined,
          customSubjectName: subjectMode === "custom" ? customSubjectName.trim() : undefined,
          courseIds: selectedCourseIds,
          classes: items.map((it) => ({
            lessonTitle: it.lessonTitle,
            moduleName: it.moduleName,
            youtubeVideoIdOrUrl: it.youtubeVideoIdOrUrl,
            classSlideUrl: it.classSlideUrl,
            duration: it.duration,
            isFreePreview: it.isFreePreview,
          })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "ক্লাস যুক্ত করা যায়নি।")
      }
      toast.success(data.message || "ক্লাসসমূহ সফলভাবে যুক্ত হয়েছে!")
      setRawPaste("")
      setItems([])
    } catch (err: any) {
      toast.error(err?.message || "সমস্যা হয়েছে।")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="rounded-2xl border-2 border-emerald-600/30 bg-card p-4 space-y-4 shadow-sm shrink-0 max-h-[65vh] overflow-y-auto">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div className="flex items-center gap-2">
          <div className="size-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center">
            <BookOpen className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground">
              অ্যাডমিন ক্লাস ও স্লাইড অটো-ফর্ম (নিরাপদ মোড)
            </h2>
            <p className="text-[11px] text-muted-foreground">
              ক্লাসের নাম, YouTube URL এবং Slide URL দিন — URL হুবহু রেখে প্রিভিউসহ ফর্ম পূরণ হবে।
            </p>
          </div>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onClose} className="cursor-pointer">
          <X className="size-4" />
        </Button>
      </div>

      {/* Paste Input */}
      <div className="space-y-2">
        <Label htmlFor="admin-ai-class-paste" className="text-xs font-semibold">
          ক্লাসের নাম + YouTube লিংক + Slide লিংক পেস্ট করুন (একাধিক ক্লাস একসাথে দেয়া যাবে)
        </Label>
        <Textarea
          id="admin-ai-class-paste"
          value={rawPaste}
          onChange={(e) => setRawPaste(e.target.value)}
          rows={3}
          placeholder={
            "লেকচার ১: গতিবিদ্যা https://youtu.be/dQw4w9WgXcQ https://drive.google.com/file/d/...\nলেকচার ২: বল https://youtu.be/... https://drive.google.com/..."
          }
          className="text-xs"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={handleParse}
            className="h-8 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
          >
            যাচাই ও ফর্ম পূরণ করুন
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setItems((prev) => [
                ...prev,
                {
                  key: `manual-${Date.now()}`,
                  lessonTitle: `নতুন ক্লাস ${prev.length + 1}`,
                  moduleName: "",
                  youtubeVideoIdOrUrl: "",
                  youtubeId: null,
                  classSlideUrl: "",
                  duration: "",
                  isFreePreview: false,
                  isValidYoutube: false,
                  isValidSlide: false,
                },
              ])
            }
            className="h-8 text-xs gap-1 cursor-pointer"
          >
            <Plus className="size-3.5" />
            ম্যানুয়াল সারি
          </Button>
        </div>
      </div>

      {/* Parsed Class Previews & Editable Fields */}
      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={item.key}
              className="rounded-xl border border-border bg-muted/20 p-3 flex flex-col sm:flex-row gap-3"
            >
              {/* YouTube Preview Thumbnail / Live Player */}
              <div className="w-full sm:w-44 shrink-0 space-y-1.5">
                {item.youtubeId ? (
                  playingPreviewKey === item.key ? (
                    <div className="w-full aspect-video rounded-lg overflow-hidden border border-emerald-500/40 bg-black">
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${item.youtubeId}?autoplay=1`}
                        title={item.lessonTitle}
                        allow="autoplay; encrypted-media"
                        allowFullScreen
                        className="w-full h-full"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPlayingPreviewKey(item.key)}
                      className="relative w-full aspect-video rounded-lg overflow-hidden border border-emerald-500/30 group cursor-pointer block"
                      title="ক্লাস ভিডিও প্রিভিউ দেখুন"
                    >
                      <img
                        src={`https://img.youtube.com/vi/${item.youtubeId}/hqdefault.jpg`}
                        alt={item.lessonTitle}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white text-[11px] font-bold">
                        ▶ প্রিভিউ দেখুন
                      </span>
                    </button>
                  )
                ) : (
                  <div className="w-full aspect-video rounded-lg border border-dashed border-border bg-muted flex items-center justify-center text-[11px] text-muted-foreground">
                    প্রিভিউ নেই
                  </div>
                )}
                <div className="flex flex-wrap gap-1">
                  <Badge
                    variant="outline"
                    className={
                      item.isValidYoutube
                        ? "text-[10px] border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                        : "text-[10px] border-amber-500/35 text-amber-700"
                    }
                  >
                    {item.isValidYoutube ? (
                      <CheckCircle2 className="size-2.5 mr-1" />
                    ) : (
                      <AlertCircle className="size-2.5 mr-1" />
                    )}
                    YT {item.youtubeId || "নেই"}
                  </Badge>
                  {item.isValidSlide && (
                    <Badge
                      variant="outline"
                      className="text-[10px] border-sky-500/35 text-sky-700 dark:text-sky-300"
                    >
                      <CheckCircle2 className="size-2.5 mr-1" />
                      Slide OK
                    </Badge>
                  )}
                </div>
              </div>

              {/* Editable Form Fields */}
              <div className="flex-1 grid gap-2 sm:grid-cols-12">
                <div className="sm:col-span-5 space-y-1">
                  <Label className="text-[11px]">ক্লাসের নাম (সম্পাদনাযোগ্য)</Label>
                  <Input
                    value={item.lessonTitle}
                    onChange={(e) => updateItem(idx, { lessonTitle: e.target.value })}
                    className="h-8 text-xs font-semibold"
                  />
                </div>
                <div className="sm:col-span-4 space-y-1">
                  <Label className="text-[11px]">অধ্যায় / চ্যাপ্টার (Chapter)</Label>
                  <Input
                    value={item.moduleName}
                    onChange={(e) => updateItem(idx, { moduleName: e.target.value })}
                    placeholder="যেমন: অধ্যায় ৪"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="sm:col-span-3 flex items-end justify-between gap-2">
                  <div className="flex items-center gap-1.5 h-8">
                    <Switch
                      checked={item.isFreePreview}
                      onCheckedChange={(v) => updateItem(idx, { isFreePreview: v })}
                    />
                    <span className="text-[11px]">ফ্রি</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-destructive cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>

                <div className="sm:col-span-6 space-y-1">
                  <Label className="text-[11px] flex items-center gap-1">
                    <Video className="size-3 text-rose-600" />
                    YouTube URL (হুবহু সংরক্ষিত)
                  </Label>
                  <Input
                    value={item.youtubeVideoIdOrUrl}
                    onChange={(e) => updateItem(idx, { youtubeVideoIdOrUrl: e.target.value })}
                    placeholder="https://youtu.be/..."
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div className="sm:col-span-6 space-y-1">
                  <Label className="text-[11px] flex items-center gap-1">
                    <FileSpreadsheet className="size-3 text-sky-600" />
                    Slide URL (হুবহু সংরক্ষিত)
                  </Label>
                  <Input
                    value={item.classSlideUrl}
                    onChange={(e) => updateItem(idx, { classSlideUrl: e.target.value })}
                    placeholder="https://drive.google.com/..."
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          ))}

          {/* Subject + Bulk Course Selection */}
          <div className="rounded-xl border border-emerald-600/25 bg-emerald-500/[0.03] p-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">সাবজেক্ট নির্বাচন (Subject-Based / Custom)</Label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSubjectMode("existing")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      subjectMode === "existing"
                        ? "bg-emerald-700 text-white"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    বিদ্যমান সাবজেক্ট
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubjectMode("custom")}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      subjectMode === "custom"
                        ? "bg-emerald-700 text-white"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    কাস্টম যোগ
                  </button>
                </div>

                {subjectMode === "existing" ? (
                  <select
                    value={selectedSubjectId}
                    onChange={(e) => setSelectedSubjectId(e.target.value)}
                    disabled={loadingMeta}
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="">-- সাবজেক্ট বাছুন --</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    value={customSubjectName}
                    onChange={(e) => setCustomSubjectName(e.target.value)}
                    placeholder="কাস্টম সাবজেক্টের নাম লিখুন..."
                    className="h-8 text-xs"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-bold flex items-center gap-1">
                    <Layers className="size-3.5 text-emerald-700" />
                    বাল্ক কোর্স সিলেক্ট ({selectedCourseIds.length}টি)
                  </Label>
                  <div className="relative">
                    <Search className="size-3 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2" />
                    <Input
                      value={courseSearch}
                      onChange={(e) => setCourseSearch(e.target.value)}
                      placeholder="খুঁজুন..."
                      className="h-7 pl-6 w-36 text-[11px]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-1 max-h-28 overflow-y-auto pr-1">
                  {filteredCourses.map((c) => {
                    const checked = selectedCourseIds.includes(c.id)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleCourse(c.id)}
                        className={`flex items-center gap-2 rounded-md border px-2 py-1 text-left text-[11px] cursor-pointer ${
                          checked
                            ? "border-emerald-700 bg-emerald-600/12 font-semibold"
                            : "border-border bg-background text-muted-foreground"
                        }`}
                      >
                        <span
                          className={`size-3.5 rounded flex items-center justify-center border shrink-0 ${
                            checked ? "bg-emerald-700 border-emerald-700 text-white" : "border-border"
                          }`}
                        >
                          {checked && <Check className="size-2.5" />}
                        </span>
                        <span className="truncate">{c.title}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="h-9 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs gap-1.5 cursor-pointer"
              >
                {submitting ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                <span>{submitting ? "যুক্ত হচ্ছে..." : "ক্লাস ও স্লাইড যুক্ত করুন"}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
