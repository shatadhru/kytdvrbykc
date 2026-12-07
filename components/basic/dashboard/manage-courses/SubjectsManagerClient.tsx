"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  AddCircleBoldDuotone,
  AltArrowLeftBoldDuotone,
  BookBookmarkBoldDuotone,
  DisketteBoldDuotone,
  LinkRoundBoldDuotone,
  PenNewSquareBoldDuotone,
  RefreshBoldDuotone,
  TrashBinTrashBoldDuotone,
  VideoLibraryBoldDuotone,
} from "solar-icon-set"
import { SearchIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Toaster } from "@/components/ui/sonner"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { sanitizeSlug } from "@/lib/manageCourseValidation"
import { cn } from "@/lib/utils"
import { LessonItemEditor } from "./LessonItemEditor"
import { MediaUploadField } from "./MediaUploadField"
import type { LessonItem, MasterSubjectItem } from "./types"

function createEmptyLesson(order: number, subjectName: string, subjectSlug: string): LessonItem {
  const randomId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 24)
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return {
    id: randomId,
    lessonTitle: "",
    moduleName: "General",
    subjectName,
    subjectSlug,
    duration: "45m",
    order,
    isFreePreview: false,
    youtubeVideoIdOrUrl: "",
    classSlideUrl: "",
    classNoteUrl: "",
    quranVersePreset: "none",
  }
}

export function SubjectsManagerClient() {
  const [subjects, setSubjects] = useState<MasterSubjectItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")

  // Focused Editor state (null = list view, 'new' = create mode, object = edit mode)
  const [editingSubject, setEditingSubject] = useState<MasterSubjectItem | "new" | null>(null)
  const [name, setName] = useState("")
  const [slug, setSlug] = useState("")
  const [slugTouched, setSlugTouched] = useState(false)
  const [code, setCode] = useState("")
  const [order, setOrder] = useState("0")
  const [description, setDescription] = useState("")
  const [iconId, setIconId] = useState<string | null>(null)
  const [iconUrl, setIconUrl] = useState("")
  const [lessons, setLessons] = useState<LessonItem[]>([])
  const [isSaving, setIsSaving] = useState(false)

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<MasterSubjectItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Add Class Popover/Dialog Modal with Preview & Auto Duration
  const [addClassOpen, setAddClassOpen] = useState(false)
  const [draftLesson, setDraftLesson] = useState<LessonItem | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250)
    return () => clearTimeout(t)
  }, [searchInput])

  const fetchSubjects = useCallback(async () => {
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams({ limit: "100" })
      if (debouncedSearch) params.set("search", debouncedSearch)
      const res = await fetch(`/api/v1/manage/subjects?${params.toString()}`, {
        cache: "no-store",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "সাবজেক্ট তালিকা লোড করা যায়নি।")
      }
      setSubjects(Array.isArray(data.subjects) ? data.subjects : [])
    } catch (err: any) {
      setErrorMsg(err?.message || "সাবজেক্ট লোড করতে সমস্যা হয়েছে।")
    } finally {
      setIsLoading(false)
    }
  }, [debouncedSearch])

  useEffect(() => {
    fetchSubjects()
  }, [fetchSubjects])

  const openCreate = () => {
    setEditingSubject("new")
    setName("")
    setSlug("")
    setSlugTouched(false)
    setCode("")
    setOrder(String(subjects.length + 1))
    setDescription("")
    setIconId(null)
    setIconUrl("")
    setLessons([])
  }

  const openEdit = (sub: MasterSubjectItem) => {
    setEditingSubject(sub)
    setName(sub.name || "")
    setSlug(sub.slug || "")
    setSlugTouched(true)
    setCode(sub.code || "")
    setOrder(String(sub.order ?? 0))
    setDescription(sub.description || "")
    setIconId(sub.iconId || null)
    setIconUrl(sub.iconUrl || "")
    setLessons(
      Array.isArray(sub.lessons)
        ? [...sub.lessons].sort((a, b) => (a.order || 0) - (b.order || 0))
        : [],
    )
  }

  const handleNameChange = (val: string) => {
    setName(val)
    if (editingSubject === "new" && !slugTouched) {
      setSlug(sanitizeSlug(val))
    }
  }

  const handleAddLesson = () => {
    const cleanName = name.trim() || "General"
    const cleanSlug = sanitizeSlug(slug || cleanName) || "general"
    setDraftLesson(createEmptyLesson(lessons.length + 1, cleanName, cleanSlug))
    setAddClassOpen(true)
  }

  const handleConfirmAddLesson = () => {
    if (!draftLesson) return
    if (!draftLesson.lessonTitle.trim()) {
      toast.error("ক্লাসের শিরোনাম দিন।")
      return
    }
    setLessons((prev) => [...prev, { ...draftLesson, order: prev.length + 1 }])
    setAddClassOpen(false)
    setDraftLesson(null)
  }

  const handleMoveLesson = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= lessons.length) return
    const next = [...lessons]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    setLessons(next.map((l, idx) => ({ ...l, order: idx + 1 })))
  }

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = name.trim()
    const cleanSlug = sanitizeSlug(slug || cleanName)
    if (!cleanName) {
      toast.error("বিষয়ের নাম দিন।")
      return
    }
    if (!cleanSlug) {
      toast.error("সঠিক স্লাগ (Slug) দিন।")
      return
    }

    setIsSaving(true)
    try {
      const isNew = editingSubject === "new"
      const endpoint = isNew
        ? "/api/v1/manage/subjects"
        : `/api/v1/manage/subjects/${encodeURIComponent((editingSubject as MasterSubjectItem).id)}`

      const res = await fetch(endpoint, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          slug: cleanSlug,
          code: code.trim(),
          order: Number(order || 0),
          description: description.trim(),
          iconId,
          lessons: lessons.map((l, idx) => ({
            ...l,
            subjectName: cleanName,
            subjectSlug: cleanSlug,
            order: l.order || idx + 1,
          })),
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "সাবজেক্ট সংরক্ষণ করা যায়নি।")
      }

      if (isNew) {
        toast.success("নতুন মাস্টার সাবজেক্ট তৈরি হয়েছে।")
      } else {
        const synced = typeof data.syncedCoursesCount === "number" ? data.syncedCoursesCount : 0
        toast.success(`সাবজেক্ট আপডেট হয়েছে এবং ${synced} টি কোর্সে অটো-সিঙ্ক হয়েছে।`)
      }

      setEditingSubject(null)
      fetchSubjects()
    } catch (err: any) {
      toast.error(err?.message || "সংরক্ষণ করতে সমস্যা হয়েছে।")
    } finally {
      setIsSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)
    try {
      const res = await fetch(`/api/v1/manage/subjects/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "সাবজেক্ট মুছে ফেলা যায়নি।")
      }
      toast.success(`"${deleteTarget.name}" মুছে ফেলা হয়েছে।`)
      setDeleteTarget(null)
      fetchSubjects()
    } catch (err: any) {
      toast.error(err?.message || "মুছে ফেলতে সমস্যা হয়েছে।")
    } finally {
      setIsDeleting(false)
    }
  }

  // Focused Editor View
  if (editingSubject !== null) {
    const isNew = editingSubject === "new"
    const linkedCourses = !isNew ? editingSubject.linkedCourses || [] : []

    return (
      <form
        onSubmit={handleSaveSubject}
        className="max-w-5xl mx-auto w-full flex flex-col gap-4 pb-12"
      >
        <Toaster richColors position="bottom-right" />

        {/* Sticky Top Bar */}
        <div className="sticky top-0 z-20 -mx-2 px-2 sm:mx-0 sm:px-0 pt-1 pb-2 bg-background/95 backdrop-blur-sm">
          <div className="rounded-xl sm:rounded-2xl border border-sky-500/25 bg-gradient-to-r from-sky-500/10 via-card to-emerald-500/10 p-3 sm:p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditingSubject(null)}
                  className="min-h-11 sm:min-h-9 shrink-0 gap-1.5 bg-background/80"
                >
                  <AltArrowLeftBoldDuotone size={16} />
                  <span>সাবজেক্ট তালিকা</span>
                </Button>

                <div className="min-w-0">
                  <h1 className="text-sm sm:text-lg font-bold text-foreground truncate">
                    {isNew ? "নতুন মাস্টার সাবজেক্ট" : name || "সাবজেক্ট এডিট"}
                  </h1>
                  <p className="text-[11px] sm:text-xs text-muted-foreground tabular-nums">
                    {lessons.length} টি মাস্টার ক্লাস
                    {!isNew && ` • ${linkedCourses.length} টি কোর্সে যুক্ত`}
                  </p>
                </div>
              </div>

              <Button
                type="submit"
                disabled={isSaving}
                className="w-full sm:w-auto min-h-11 sm:min-h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 border-b-2 border-emerald-800"
              >
                <DisketteBoldDuotone size={16} color="#fff" />
                <span>
                  {isSaving
                    ? "সংরক্ষণ হচ্ছে..."
                    : isNew
                      ? "সাবজেক্ট তৈরি করুন"
                      : "সেভ ও কোর্সে সিঙ্ক করুন"}
                </span>
              </Button>
            </div>
          </div>
        </div>

        {/* Subject Core Info */}
        <div className="rounded-xl border border-border/80 bg-card p-3.5 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sub-name" className="text-xs font-semibold">
                বিষয়ের নাম (Subject Name) *
              </Label>
              <Input
                id="sub-name"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="যেমন: পদার্থবিজ্ঞান (Physics)"
                required
                className="min-h-11 sm:min-h-9 text-base sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="sub-slug" className="text-xs font-semibold">
                  স্লাগ (Slug) *
                </Label>
                <Input
                  id="sub-slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true)
                    setSlug(e.target.value)
                  }}
                  placeholder="physics"
                  required
                  className="min-h-11 sm:min-h-9 text-base sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sub-order" className="text-xs font-semibold">
                  ক্রম
                </Label>
                <Input
                  id="sub-order"
                  type="number"
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                  className="min-h-11 sm:min-h-9 text-base sm:text-sm tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sub-code" className="text-xs font-semibold">
                সাবজেক্ট কোড (ঐচ্ছিক)
              </Label>
              <Input
                id="sub-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PHY101"
                className="min-h-11 sm:min-h-9 text-base sm:text-sm"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="sub-desc" className="text-xs font-semibold">
                সংক্ষিপ্ত পরিচিতি (Overview)
              </Label>
              <Textarea
                id="sub-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="এই বিষয়ের পাঠ্যক্রম সম্পর্কে সংক্ষিপ্ত বর্ণনা..."
                className="text-base sm:text-sm"
              />
            </div>
          </div>

          <MediaUploadField
            label="সাবজেক্ট আইকন / ব্যাজ (Cloudinary)"
            accept="image/*"
            mode="image"
            mediaId={iconId}
            url={iconUrl}
            altHint={name || "Subject icon"}
            placeholder="https://..."
            onUploaded={({ id, url }) => {
              setIconId(id)
              setIconUrl(url)
            }}
            onUrlChange={(url) => setIconUrl(url)}
            onClear={() => {
              setIconId(null)
              setIconUrl("")
            }}
          />

          {!isNew && linkedCourses.length > 0 && (
            <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 space-y-2">
              <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <LinkRoundBoldDuotone size={15} color="#0ea5e9" />
                <span>যুক্ত কোর্সসমূহ ({linkedCourses.length} টি):</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {linkedCourses.map((c) => (
                  <Link
                    key={c.id}
                    href={`/dashboard/manage-courses/${c.id}`}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors hover:opacity-80",
                      c.overrideSubjectLessons
                        ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                        : "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300",
                    )}
                  >
                    <span>{c.title}</span>
                    <span>({c.overrideSubjectLessons ? "ওভাররাইড" : "অটো-সিঙ্ক"})</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Master Lessons List */}
        <div className="rounded-xl border border-border/80 bg-card p-3.5 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                মাস্টার ক্লাস তালিকা ({lessons.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                এখানে ক্লাস যোগ, এডিট বা ক্রম পরিবর্তন করলে যুক্ত সব কোর্সে তা স্বয়ংক্রিয়ভাবে আপডেট হবে।
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleAddLesson}
              className="min-h-10 sm:min-h-9 bg-sky-600 hover:bg-sky-700 text-white font-semibold gap-1.5"
            >
              <AddCircleBoldDuotone size={15} color="#fff" />
              <span>নতুন ক্লাস</span>
            </Button>
          </div>

          {lessons.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              এখনো কোনো মাস্টার ক্লাস নেই। &ldquo;নতুন ক্লাস&rdquo; বাটনে ক্লিক করে ক্লাস যোগ করুন।
            </div>
          ) : (
            <div className="space-y-2.5">
              {lessons.map((lesson, idx) => (
                <LessonItemEditor
                  key={lesson.id || `ml-${idx}`}
                  lesson={lesson}
                  index={idx}
                  totalCount={lessons.length}
                  onChange={(updated) =>
                    setLessons((prev) => prev.map((l, i) => (i === idx ? updated : l)))
                  }
                  onMove={(dir) => handleMoveLesson(idx, dir)}
                  onDelete={() =>
                    setLessons((prev) =>
                      prev
                        .filter((_, i) => i !== idx)
                        .map((l, i) => ({ ...l, order: i + 1 })),
                    )
                  }
                />
              ))}
            </div>
          )}
        </div>

        {/* Add Class Modal with Live Preview & Auto Duration */}
        <Dialog open={addClassOpen} onOpenChange={setAddClassOpen}>
          <DialogContent className="w-[calc(100%-1.5rem)] max-w-xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6">
            <DialogHeader>
              <DialogTitle className="text-base sm:text-lg font-bold">নতুন ক্লাস যোগ করুন</DialogTitle>
              <DialogDescription className="text-xs">
                ভিডিও লিংক দিলে সময়কাল (Duration) অটো সেট হবে এবং নিচে লাইভ প্রিভিউ দেখাবে।
              </DialogDescription>
            </DialogHeader>
            {draftLesson && (
              <div className="space-y-3 py-1">
                <LessonItemEditor
                  lesson={draftLesson}
                  index={lessons.length}
                  totalCount={lessons.length + 1}
                  onChange={setDraftLesson}
                  onMove={() => {}}
                  onDelete={() => {
                    setAddClassOpen(false)
                    setDraftLesson(null)
                  }}
                />
              </div>
            )}
            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAddClassOpen(false)
                  setDraftLesson(null)
                }}
                className="min-h-11 sm:min-h-9"
              >
                বাতিল
              </Button>
              <Button
                type="button"
                onClick={handleConfirmAddLesson}
                className="min-h-11 sm:min-h-9 bg-sky-600 hover:bg-sky-700 text-white font-semibold"
              >
                ক্লাস যোগ করুন
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </form>
    )
  }

  // List View
  return (
    <div className="flex flex-col gap-4 sm:gap-5 max-w-6xl mx-auto w-full pb-8">
      <Toaster richColors position="bottom-right" />

      {/* Header Banner */}
      <div className="rounded-xl sm:rounded-2xl border border-sky-500/25 bg-gradient-to-r from-sky-500/10 via-card to-emerald-500/10 p-3.5 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <Button
              asChild
              variant="outline"
              size="icon"
              className="min-h-11 min-w-11 sm:min-h-10 sm:min-w-10 shrink-0 bg-background/80"
              title="কোর্স ম্যানেজমেন্টে ফিরুন"
              aria-label="Back to courses"
            >
              <Link href="/dashboard/manage-courses">
                <AltArrowLeftBoldDuotone size={18} />
              </Link>
            </Button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-xl font-bold tracking-tight text-foreground">
                  মাস্টার সাবজেক্টসমূহ (Subjects)
                </h1>
                <Badge
                  variant="outline"
                  className="text-[11px] font-bold border-sky-500/40 text-sky-600 dark:text-sky-400 tabular-nums"
                >
                  {subjects.length} টি বিষয়
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                এখান থেকে বিষয় ও ক্লাস আপডেট করলে যুক্ত সব কোর্সে স্বয়ংক্রিয়ভাবে পরিবর্তন সিঙ্ক হবে।
              </p>
            </div>
          </div>

          <Button
            type="button"
            onClick={openCreate}
            className="min-h-11 sm:min-h-9 bg-sky-600 hover:bg-sky-700 text-white font-bold gap-1.5 border-b-2 border-sky-800"
          >
            <AddCircleBoldDuotone size={16} color="#fff" />
            <span>নতুন সাবজেক্ট</span>
          </Button>
        </div>
      </div>

      {/* Search & Refresh */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="বিষয়ের নাম, কোড বা স্লাগ দিয়ে খুঁজুন..."
            className="pl-9 min-h-11 sm:min-h-9 text-base sm:text-sm"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={fetchSubjects}
          disabled={isLoading}
          aria-label="Refresh subjects"
          className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 shrink-0"
        >
          <RefreshBoldDuotone size={16} className={cn(isLoading && "animate-spin")} />
        </Button>
      </div>

      {isLoading && (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      )}

      {!isLoading && errorMsg && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-destructive">{errorMsg}</p>
          <Button size="sm" variant="outline" onClick={fetchSubjects}>
            আবার চেষ্টা করুন
          </Button>
        </div>
      )}

      {!isLoading && !errorMsg && subjects.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center space-y-3 bg-card">
          <div className="mx-auto size-12 rounded-2xl bg-sky-500/15 flex items-center justify-center">
            <BookBookmarkBoldDuotone size={24} color="#0ea5e9" />
          </div>
          <p className="text-base font-bold text-foreground">কোনো মাস্টার সাবজেক্ট পাওয়া যায়নি</p>
          <Button
            type="button"
            onClick={openCreate}
            className="bg-sky-600 hover:bg-sky-700 text-white font-semibold"
          >
            প্রথম সাবজেক্ট তৈরি করুন
          </Button>
        </div>
      )}

      {!isLoading && !errorMsg && subjects.length > 0 && (
        <div className="space-y-2.5">
          {subjects.map((sub) => (
            <div
              key={sub.id}
              className="rounded-xl border border-border/80 bg-card p-3 sm:p-4 transition-colors hover:border-sky-500/40"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="size-12 shrink-0 overflow-hidden rounded-xl border border-border/60 bg-sky-500/10 flex items-center justify-center">
                    {sub.iconUrl ? (
                      <img src={sub.iconUrl} alt={sub.name} className="h-full w-full object-cover" />
                    ) : (
                      <BookBookmarkBoldDuotone size={22} color="#0ea5e9" />
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-sm sm:text-base font-bold text-foreground truncate">
                        {sub.name}
                      </h2>
                      {sub.code && (
                        <Badge variant="outline" className="text-[10px] h-5 px-1.5 font-mono">
                          {sub.code}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                      <span className="font-mono text-[11px]">/{sub.slug}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                        <VideoLibraryBoldDuotone size={13} />
                        {sub.totalLessons} টি ক্লাস
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        <LinkRoundBoldDuotone size={13} />
                        {sub.linkedCoursesCount} টি কোর্সে যুক্ত
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/50">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openEdit(sub)}
                    className="flex-1 sm:flex-initial min-h-10 sm:min-h-9 gap-1.5 text-xs"
                  >
                    <PenNewSquareBoldDuotone size={15} color="#0ea5e9" />
                    <span>এডিট ও ক্লাস</span>
                  </Button>

                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => setDeleteTarget(sub)}
                    title="সাবজেক্ট মুছুন"
                    aria-label="Delete subject"
                    className="min-h-10 min-w-10 sm:min-h-9 sm:min-w-9 text-destructive hover:bg-destructive/10"
                  >
                    <TrashBinTrashBoldDuotone size={16} />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete Subject Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>সাবজেক্ট মুছে ফেলবেন?</DialogTitle>
            <DialogDescription>
              আপনি কি নিশ্চিত যে &ldquo;{deleteTarget?.name}&rdquo; সাবজেক্টটি মুছে ফেলতে চান?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              বাতিল
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
            >
              {isDeleting ? "মুছে ফেলা হচ্ছে..." : "হ্যাঁ, মুছে ফেলুন"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
