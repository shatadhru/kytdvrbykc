"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  AddCircleBoldDuotone,
  AltArrowDownBoldDuotone,
  AltArrowLeftBoldDuotone,
  AltArrowUpBoldDuotone,
  BookBookmarkBoldDuotone,
  CheckCircleBoldDuotone,
  DisketteBoldDuotone,
  EyeBoldDuotone,
  LinkRoundBoldDuotone,
  RefreshBoldDuotone,
  TrashBinTrashBoldDuotone,
  UsersGroupTwoRoundedBoldDuotone,
  VideoLibraryBoldDuotone,
} from "solar-icon-set"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Toaster } from "@/components/ui/sonner"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { sanitizeSlug } from "@/lib/manageCourseValidation"
import { cn } from "@/lib/utils"
import { LessonItemEditor } from "./LessonItemEditor"
import { MediaUploadField } from "./MediaUploadField"
import { VideoPreviewPlayer } from "./VideoPreviewPlayer"
import { SafeCourseContent } from "@/components/basic/courses/SafeCourseContent"
import type {
  CategoryOption,
  CourseSubjectItem,
  FacultyOption,
  LessonItem,
  MasterSubjectItem,
} from "./types"

interface CourseEditorClientProps {
  courseId: string
}

function extractPlainDescription(desc: unknown): string {
  if (typeof desc === "string") return desc
  if (!desc || typeof desc !== "object") return ""
  const root = (desc as any).root
  if (!root || !Array.isArray(root.children)) return ""
  const lines: string[] = []
  for (const block of root.children) {
    if (Array.isArray(block?.children)) {
      const text = block.children.map((c: any) => c?.text || "").join("")
      if (text) lines.push(text)
    }
  }
  return lines.join("\n")
}

function createClientId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 24)
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function createEmptyLesson(order: number, subjectName: string, subjectSlug: string): LessonItem {
  return {
    id: createClientId(),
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

export function CourseEditorClient({ courseId }: CourseEditorClientProps) {
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isDirty, setIsDirty] = useState(false)

  // Course core fields
  const [title, setTitle] = useState("")
  const [slug, setSlug] = useState("")
  const [price, setPrice] = useState("0")
  const [originalPrice, setOriginalPrice] = useState("")
  const [facebookGroupUrl, setFacebookGroupUrl] = useState("")
  const [waitroomNotice, setWaitroomNotice] = useState("")
  const [archiveCourseIds, setArchiveCourseIds] = useState<string[]>([])
  const [allCourseOptions, setAllCourseOptions] = useState<Array<{ id: string; title: string }>>([])
  const [status, setStatus] = useState<"published" | "draft">("published")
  const [description, setDescription] = useState("")
  const [descriptionDirty, setDescriptionDirty] = useState(false)
  const [overviewContent, setOverviewContent] = useState("")
  const [materialLinks, setMaterialLinks] = useState<
    Array<{ id?: string; label: string; url: string; requiresEnrollment: boolean }>
  >([])
  const [showOverviewPreview, setShowOverviewPreview] = useState(false)
  const [thumbnailId, setThumbnailId] = useState<string | null>(null)
  const [thumbnailUrl, setThumbnailUrl] = useState("")
  const [introductoryVideo, setIntroductoryVideo] = useState("")
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([])
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([])
  const [selectedCoordinatorIds, setSelectedCoordinatorIds] = useState<string[]>([])
  const [subjects, setSubjects] = useState<CourseSubjectItem[]>([])

  // Reference options
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [teachers, setTeachers] = useState<FacultyOption[]>([])
  const [coordinators, setCoordinators] = useState<FacultyOption[]>([])
  const [masterSubjects, setMasterSubjects] = useState<MasterSubjectItem[]>([])

  // UI state for subjects
  const [selectedMasterToAdd, setSelectedMasterToAdd] = useState<string>("")
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({})
  const [confirmDeleteSubIdx, setConfirmDeleteSubIdx] = useState<number | null>(null)

  const markDirty = () => setIsDirty(true)

  const loadAllData = useCallback(async () => {
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const [courseRes, catRes, facRes, subRes, allCoursesRes] = await Promise.all([
        fetch(`/api/v1/manage/courses/${encodeURIComponent(courseId)}`, { cache: "no-store" }),
        fetch("/api/v1/manage/categories", { cache: "no-store" }),
        fetch("/api/v1/manage/faculty", { cache: "no-store" }),
        fetch("/api/v1/manage/subjects?limit=100", { cache: "no-store" }),
        fetch("/api/v1/manage/courses?limit=50", { cache: "no-store" }),
      ])

      const courseData = await courseRes.json().catch(() => ({}))
      if (!courseRes.ok || !courseData.success || !courseData.course) {
        throw new Error(courseData.error || "কোর্সের তথ্য লোড করা যায়নি।")
      }

      const c = courseData.course
      setTitle(String(c.title || ""))
      setSlug(String(c.slug || ""))
      setPrice(String(c.priceInBDT ?? c.price ?? 0))
      setOriginalPrice(c.originalPriceInBDT ? String(c.originalPriceInBDT) : "")
      setFacebookGroupUrl(String(c.facebookGroupUrl || ""))
      setWaitroomNotice(String(c.waitroomNotice || ""))
      setArchiveCourseIds(
        Array.isArray(c.archiveCourses)
          ? c.archiveCourses.map((x: any) => (typeof x === "object" ? String(x.id) : String(x)))
          : [],
      )
      setStatus(c._status === "draft" ? "draft" : "published")
      setDescription(extractPlainDescription(c.description))
      setDescriptionDirty(false)

      const thumbObj = typeof c.thumbnail === "object" && c.thumbnail ? c.thumbnail : null
      setThumbnailId(thumbObj ? String(thumbObj.id) : typeof c.thumbnail === "string" ? c.thumbnail : null)
      setThumbnailUrl(
        c.thumbnailUrl || thumbObj?.cloudinary?.secure_url || thumbObj?.externalUrl || thumbObj?.url || "",
      )
      setIntroductoryVideo(String(c.introductoryVideo || ""))

      setSelectedCategoryIds(
        Array.isArray(c.categories)
          ? c.categories.map((x: any) => (typeof x === "object" ? String(x.id) : String(x)))
          : [],
      )
      setSelectedTeacherIds(
        Array.isArray(c.teachers)
          ? c.teachers.map((x: any) => (typeof x === "object" ? String(x.id) : String(x)))
          : [],
      )
      setSelectedCoordinatorIds(
        Array.isArray(c.coordinators)
          ? c.coordinators.map((x: any) => (typeof x === "object" ? String(x.id) : String(x)))
          : [],
      )

      const rawSubjects: CourseSubjectItem[] = Array.isArray(c.subjects)
        ? c.subjects.map((sub: any) => ({
            id: sub.id ? String(sub.id) : createClientId(),
            subjectRef:
              typeof sub.subjectRef === "object" && sub.subjectRef
                ? String(sub.subjectRef.id)
                : sub.subjectRef
                  ? String(sub.subjectRef)
                  : null,
            overrideSubjectLessons: Boolean(sub.overrideSubjectLessons),
            subjectName: String(sub.subjectName || "General"),
            subjectSlug: String(sub.subjectSlug || sanitizeSlug(sub.subjectName || "general") || "general"),
            description: String(sub.description || ""),
            lessons: Array.isArray(sub.lessons)
              ? [...sub.lessons]
                  .sort((a: any, b: any) => (a.order || 0) - (b.order || 0))
                  .map((l: any) => ({ ...l, id: l.id ? String(l.id) : createClientId() }))
              : [],
          }))
        : []

      setSubjects(rawSubjects)
      setExpandedSubjects(rawSubjects[0]?.id ? { [rawSubjects[0].id]: true } : {})
      setOverviewContent(typeof c.overviewContent === "string" ? c.overviewContent : "")
      setMaterialLinks(
        Array.isArray(c.materialLinks)
          ? c.materialLinks.map((m: any) => ({
              id: m.id ? String(m.id) : createClientId(),
              label: String(m.label || ""),
              url: String(m.url || ""),
              requiresEnrollment: m.requiresEnrollment !== false,
            }))
          : [],
      )
      setIsDirty(false)

      const catData = await catRes.json().catch(() => ({}))
      if (catRes.ok && catData.success) setCategories(catData.categories || [])
      const allCoursesData = await allCoursesRes.json().catch(() => ({}))
      if (allCoursesRes.ok && allCoursesData.success && Array.isArray(allCoursesData.courses)) {
        setAllCourseOptions(
          allCoursesData.courses
            .filter((x: any) => String(x.id) !== String(c.id))
            .map((x: any) => ({ id: String(x.id), title: String(x.title || "") })),
        )
      }

      const facData = await facRes.json().catch(() => ({}))
      if (facRes.ok && facData.success) {
        setTeachers(facData.teachers || [])
        setCoordinators(facData.coordinators || [])
      }

      const subData = await subRes.json().catch(() => ({}))
      if (subRes.ok && subData.success) setMasterSubjects(subData.subjects || [])
    } catch (err: any) {
      setErrorMsg(err?.message || "কোর্স লোড করতে সমস্যা হয়েছে।")
    } finally {
      setIsLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    loadAllData()
  }, [loadAllData])

  const totalLessonsCount = useMemo(
    () => subjects.reduce((sum, s) => sum + (s.lessons?.length || 0), 0),
    [subjects],
  )

  const toggleIdInList = (
    id: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
    markDirty()
  }

  // Subject operations
  const handleAddMasterSubject = () => {
    if (!selectedMasterToAdd) {
      toast.error("তালিকা থেকে একটি মাস্টার সাবজেক্ট নির্বাচন করুন।")
      return
    }
    const master = masterSubjects.find((m) => m.id === selectedMasterToAdd)
    if (!master) return

    const alreadyAdded = subjects.some((s) => String(s.subjectRef) === String(master.id))
    if (alreadyAdded) {
      toast.error(`"${master.name}" ইতিমধ্যেই এই কোর্সে যুক্ত আছে।`)
      return
    }

    const clonedLessons: LessonItem[] = (master.lessons || []).map((l, idx) => ({
      ...l,
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().replace(/-/g, "").slice(0, 24)
          : `${Date.now()}-${idx}`,
      subjectName: master.name,
      subjectSlug: master.slug,
      order: l.order || idx + 1,
    }))

    const newSubId = createClientId()
    setSubjects((prev) => [
      ...prev,
      {
        id: newSubId,
        subjectRef: master.id,
        overrideSubjectLessons: false,
        subjectName: master.name,
        subjectSlug: master.slug,
        description: master.description || "",
        lessons: clonedLessons,
      },
    ])
    setExpandedSubjects((prev) => ({ ...prev, [newSubId]: true }))
    setSelectedMasterToAdd("")
    markDirty()
    toast.success(`"${master.name}" (${clonedLessons.length} টি ক্লাস) যুক্ত হয়েছে। সেভ করুন।`)
  }

  const handleAddCustomSubject = () => {
    const nextIdx = subjects.length
    const newSubId = createClientId()
    const defaultName = `নতুন বিষয় ${nextIdx + 1}`
    setSubjects((prev) => [
      ...prev,
      {
        id: newSubId,
        subjectRef: null,
        overrideSubjectLessons: true,
        subjectName: defaultName,
        subjectSlug: `subject-${nextIdx + 1}`,
        description: "",
        lessons: [],
      },
    ])
    setExpandedSubjects((prev) => ({ ...prev, [newSubId]: true }))
    markDirty()
  }

  const moveSubject = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= subjects.length) return
    setSubjects((prev) => {
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return next
    })
    markDirty()
  }

  const deleteSubject = (index: number) => {
    setSubjects((prev) => prev.filter((_, i) => i !== index))
    setConfirmDeleteSubIdx(null)
    markDirty()
    toast.success("বিষয়টি তালিকা থেকে সরানো হয়েছে।")
  }

  const updateSubjectField = (index: number, patch: Partial<CourseSubjectItem>) => {
    setSubjects((prev) => prev.map((sub, i) => (i === index ? { ...sub, ...patch } : sub)))
    markDirty()
  }

  const resyncFromMaster = (index: number) => {
    const sub = subjects[index]
    if (!sub?.subjectRef) return
    const refId = typeof sub.subjectRef === "object" ? sub.subjectRef.id : sub.subjectRef
    const master = masterSubjects.find((m) => m.id === String(refId))
    if (!master) {
      toast.error("মাস্টার সাবজেক্টটি খুঁজে পাওয়া যায়নি।")
      return
    }
    const clonedLessons: LessonItem[] = (master.lessons || []).map((l, idx) => ({
      ...l,
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID().replace(/-/g, "").slice(0, 24)
          : `${Date.now()}-${idx}`,
      subjectName: master.name,
      subjectSlug: master.slug,
      order: l.order || idx + 1,
    }))
    updateSubjectField(index, {
      subjectName: master.name,
      subjectSlug: master.slug,
      description: master.description || "",
      overrideSubjectLessons: false,
      lessons: clonedLessons,
    })
    toast.success(`"${master.name}" থেকে ${clonedLessons.length} টি ক্লাস রি-সিঙ্ক হয়েছে।`)
  }

  // Lesson operations within a subject
  const addLessonToSubject = (subIndex: number) => {
    const sub = subjects[subIndex]
    if (!sub) return
    const newLesson = createEmptyLesson(
      sub.lessons.length + 1,
      sub.subjectName,
      sub.subjectSlug,
    )
    updateSubjectField(subIndex, {
      lessons: [...sub.lessons, newLesson],
    })
  }

  const updateLessonInSubject = (subIndex: number, lessonIndex: number, updated: LessonItem) => {
    const sub = subjects[subIndex]
    if (!sub) return
    const nextLessons = sub.lessons.map((l, i) => (i === lessonIndex ? updated : l))
    updateSubjectField(subIndex, { lessons: nextLessons })
  }

  const moveLessonInSubject = (subIndex: number, lessonIndex: number, direction: -1 | 1) => {
    const sub = subjects[subIndex]
    if (!sub) return
    const target = lessonIndex + direction
    if (target < 0 || target >= sub.lessons.length) return
    const reordered = [...sub.lessons]
    const [moved] = reordered.splice(lessonIndex, 1)
    reordered.splice(target, 0, moved)
    const normalized = reordered.map((l, idx) => ({ ...l, order: idx + 1 }))
    updateSubjectField(subIndex, { lessons: normalized })
  }

  const deleteLessonInSubject = (subIndex: number, lessonIndex: number) => {
    const sub = subjects[subIndex]
    if (!sub) return
    const remaining = sub.lessons
      .filter((_, i) => i !== lessonIndex)
      .map((l, idx) => ({ ...l, order: idx + 1 }))
    updateSubjectField(subIndex, { lessons: remaining })
  }

  // Save all changes
  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const cleanTitle = title.trim()
    const cleanSlug = sanitizeSlug(slug || cleanTitle)
    const numericPrice = Number(price || 0)

    if (!cleanTitle) {
      toast.error("কোর্সের শিরোনাম (Title) দিতে হবে।")
      return
    }
    if (!cleanSlug) {
      toast.error("সঠিক স্লাগ (Slug) দিন।")
      return
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      toast.error("মূল্য ০ বা তার বেশি হতে হবে।")
      return
    }

    setIsSaving(true)
    try {
      const payloadBody: Record<string, unknown> = {
        title: cleanTitle,
        slug: cleanSlug,
        priceInBDT: numericPrice,
        status,
        ...(descriptionDirty ? { description: description.trim() } : {}),
        thumbnailUrl: thumbnailUrl.trim(),
        ...(thumbnailId ? { thumbnailId } : {}),
        introductoryVideo: introductoryVideo.trim(),
        categories: selectedCategoryIds,
        teachers: selectedTeacherIds,
        coordinators: selectedCoordinatorIds,
        originalPriceInBDT: originalPrice ? Number(originalPrice) : null,
        facebookGroupUrl: facebookGroupUrl.trim(),
        waitroomNotice,
        archiveCourses: archiveCourseIds,
        overviewContent,
        materialLinks: materialLinks
          .filter((m) => m.label.trim() && m.url.trim())
          .map((m) => ({
            label: m.label.trim(),
            url: m.url.trim(),
            requiresEnrollment: m.requiresEnrollment,
          })),
        subjects: subjects.map((sub) => ({
          ...(sub.id ? { id: sub.id } : {}),
          ...(sub.subjectRef
            ? {
                subjectRef:
                  typeof sub.subjectRef === "object" ? sub.subjectRef.id : sub.subjectRef,
              }
            : {}),
          overrideSubjectLessons: Boolean(sub.overrideSubjectLessons),
          subjectName: sub.subjectName.trim() || "General",
          subjectSlug: sanitizeSlug(sub.subjectSlug || sub.subjectName || "general") || "general",
          description: sub.description?.trim() || "",
          lessons: sub.lessons.map((l, idx) => ({
            ...l,
            order: l.order || idx + 1,
          })),
        })),
      }

      const res = await fetch(`/api/v1/manage/courses/${encodeURIComponent(courseId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "কোর্স সংরক্ষণ করা যায়নি।")
      }

      setIsDirty(false)
      setDescriptionDirty(false)
      toast.success("কোর্সের সব তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।")
    } catch (err: any) {
      toast.error(err?.message || "সংরক্ষণ করতে সমস্যা হয়েছে।")
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto w-full space-y-4 pb-10">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-10 w-72 rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  if (errorMsg) {
    return (
      <div className="max-w-3xl mx-auto w-full space-y-4 py-8">
        <Button asChild variant="outline" size="sm" className="min-h-10 gap-1.5">
          <Link href="/dashboard/manage-courses">
            <AltArrowLeftBoldDuotone size={16} />
            <span>কোর্স তালিকায় ফিরুন</span>
          </Link>
        </Button>
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-destructive">{errorMsg}</p>
          <Button size="sm" variant="outline" onClick={loadAllData}>
            আবার চেষ্টা করুন
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSave} className="max-w-5xl mx-auto w-full flex flex-col gap-4 pb-12">
      <Toaster richColors position="bottom-right" />

      {/* Top Sticky Action Bar with Back Button matching /dashboard UI */}
      <div className="sticky top-0 z-20 -mx-2 px-2 sm:mx-0 sm:px-0 pt-1 pb-2 bg-background/95 backdrop-blur-sm">
        <div className="rounded-xl sm:rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/10 via-card to-sky-500/10 p-3 sm:p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <Button
                asChild
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 sm:min-h-9 shrink-0 gap-1.5 bg-background/80"
              >
                <Link href="/dashboard/manage-courses">
                  <AltArrowLeftBoldDuotone size={16} />
                  <span>ফিরে যান</span>
                </Link>
              </Button>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-sm sm:text-lg font-bold text-foreground truncate max-w-[200px] sm:max-w-md">
                    {title || "কোর্স এডিটর"}
                  </h1>
                  <Badge
                    className={cn(
                      "text-[10px] h-5 px-2",
                      status === "published"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
                    )}
                  >
                    {status === "published" ? "Published" : "Draft"}
                  </Badge>
                  {isDirty && (
                    <Badge variant="outline" className="text-[10px] h-5 px-2 border-amber-500/50 text-amber-600">
                      অসংরক্ষিত পরিবর্তন
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground tabular-nums">
                  {subjects.length} টি বিষয় • {totalLessonsCount} টি ক্লাস
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {slug && (
                <Button
                  asChild
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-9 gap-1.5"
                >
                  <Link href={`/courses/${slug}`} target="_blank">
                    <EyeBoldDuotone size={15} />
                    <span className="hidden sm:inline">প্রিভিউ</span>
                  </Link>
                </Button>
              )}

              <Button
                type="submit"
                disabled={isSaving}
                className="flex-1 sm:flex-initial min-h-11 sm:min-h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 border-b-2 border-emerald-800"
              >
                <DisketteBoldDuotone size={16} color="#fff" />
                <span>{isSaving ? "সংরক্ষণ হচ্ছে..." : "সেভ করুন"}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Segmented Control Tabs */}
      <Tabs defaultValue="subjects" className="w-full space-y-4">
        <TabsList className="grid w-full grid-cols-3 h-auto p-1 bg-muted/60 rounded-xl">
          <TabsTrigger value="subjects" className="min-h-10 text-xs sm:text-sm font-semibold gap-1.5">
            <VideoLibraryBoldDuotone size={16} />
            <span>বিষয় ও ক্লাস ({subjects.length})</span>
          </TabsTrigger>
          <TabsTrigger value="overview" className="min-h-10 text-xs sm:text-sm font-semibold gap-1.5">
            <BookBookmarkBoldDuotone size={16} />
            <span>তথ্য ও মিডিয়া</span>
          </TabsTrigger>
          <TabsTrigger value="faculty" className="min-h-10 text-xs sm:text-sm font-semibold gap-1.5">
            <UsersGroupTwoRoundedBoldDuotone size={16} />
            <span>শিক্ষক ও ক্যাটাগরি</span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: SUBJECTS & CLASSES */}
        <TabsContent value="subjects" className="space-y-4 mt-0">
          {/* Add Subject Toolbar */}
          <div className="rounded-xl border border-border/80 bg-card p-3 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  কোর্সের বিষয়সমূহ (Subject-Based Curriculum)
                </h2>
                <p className="text-xs text-muted-foreground">
                  মাস্টার সাবজেক্ট যুক্ত করলে মূল সাবজেক্টের পরিবর্তনে এই কোর্সও অটো-আপডেট হবে। চাইলে আলাদা কাস্টম বিষয়ও যোগ করতে পারেন।
                </p>
              </div>
              <Button
                asChild
                type="button"
                variant="ghost"
                size="sm"
                className="self-start sm:self-auto text-xs text-sky-600 dark:text-sky-400 gap-1"
              >
                <Link href="/dashboard/manage-courses/subjects">
                  <LinkRoundBoldDuotone size={14} />
                  <span>মাস্টার সাবজেক্ট ম্যানেজার</span>
                </Link>
              </Button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex-1 flex items-center gap-2">
                <Select
                  value={selectedMasterToAdd}
                  onValueChange={(val) => setSelectedMasterToAdd(val || "")}
                >
                  <SelectTrigger className="flex-1 min-h-11 sm:min-h-9">
                    <SelectValue placeholder="মাস্টার সাবজেক্ট নির্বাচন করুন..." />
                  </SelectTrigger>
                  <SelectContent>
                    {masterSubjects.length === 0 ? (
                      <SelectItem value="__none" disabled>
                        কোনো মাস্টার সাবজেক্ট নেই
                      </SelectItem>
                    ) : (
                      masterSubjects.map((ms) => (
                        <SelectItem key={ms.id} value={ms.id}>
                          {ms.name} ({ms.totalLessons} ক্লাস)
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  onClick={handleAddMasterSubject}
                  disabled={!selectedMasterToAdd || selectedMasterToAdd === "__none"}
                  className="min-h-11 sm:min-h-9 bg-sky-600 hover:bg-sky-700 text-white font-semibold gap-1.5 shrink-0"
                >
                  <LinkRoundBoldDuotone size={15} color="#fff" />
                  <span>যুক্ত করুন</span>
                </Button>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={handleAddCustomSubject}
                className="min-h-11 sm:min-h-9 font-semibold gap-1.5 shrink-0"
              >
                <AddCircleBoldDuotone size={15} color="#10b981" />
                <span>কাস্টম বিষয়</span>
              </Button>
            </div>
          </div>

          {/* Empty Subjects State */}
          {subjects.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center space-y-3 bg-card">
              <p className="text-sm font-semibold text-foreground">এখনো কোনো বিষয় যুক্ত করা হয়নি</p>
              <p className="text-xs text-muted-foreground">
                উপর থেকে একটি মাস্টার সাবজেক্ট যুক্ত করুন অথবা কাস্টম বিষয় তৈরি করে ক্লাস যোগ করুন।
              </p>
            </div>
          )}

          {/* Subject Accordion Cards */}
          <div className="space-y-3">
            {subjects.map((sub, subIdx) => {
              const subKey = sub.id || `sub-${subIdx}`
              const isExpanded = Boolean(expandedSubjects[subKey])
              const isMasterLinked = Boolean(sub.subjectRef)

              return (
                <div
                  key={subKey}
                  className="rounded-xl border border-border/80 bg-card overflow-hidden"
                >
                  {/* Subject Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4 bg-muted/25 border-b border-border/60">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSubjects((prev) => ({ ...prev, [subKey]: !prev[subKey] }))
                      }
                      className="flex flex-1 items-center gap-2.5 min-w-0 text-left min-h-10"
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold tabular-nums">
                        #{subIdx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm sm:text-base font-bold text-foreground truncate">
                            {sub.subjectName || "নামহীন বিষয়"}
                          </span>
                          <Badge variant="outline" className="text-[10px] h-5 px-1.5 tabular-nums">
                            {sub.lessons.length} ক্লাস
                          </Badge>
                          {isMasterLinked ? (
                            <Badge
                              className={cn(
                                "text-[10px] h-5 px-1.5",
                                sub.overrideSubjectLessons
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                                  : "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
                              )}
                            >
                              {sub.overrideSubjectLessons ? "কাস্টম ওভাররাইড" : "মাস্টার সিঙ্কড"}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px] h-5 px-1.5">
                              কাস্টম বিষয়
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-muted-foreground truncate">
                          /{sub.subjectSlug}
                        </p>
                      </div>
                    </button>

                    {/* Subject Reorder & Delete Controls */}
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={subIdx === 0}
                        onClick={() => moveSubject(subIdx, -1)}
                        title="বিষয় উপরে নিন"
                        aria-label="Move subject up"
                        className="min-h-10 min-w-10 sm:min-h-8 sm:min-w-8"
                      >
                        <AltArrowUpBoldDuotone size={16} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={subIdx === subjects.length - 1}
                        onClick={() => moveSubject(subIdx, 1)}
                        title="বিষয় নিচে নিন"
                        aria-label="Move subject down"
                        className="min-h-10 min-w-10 sm:min-h-8 sm:min-w-8"
                      >
                        <AltArrowDownBoldDuotone size={16} />
                      </Button>

                      {confirmDeleteSubIdx === subIdx ? (
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => deleteSubject(subIdx)}
                            className="min-h-10 sm:min-h-8 px-2.5 text-xs"
                          >
                            মুছুন
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDeleteSubIdx(null)}
                            className="min-h-10 sm:min-h-8 px-2 text-xs"
                          >
                            না
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setConfirmDeleteSubIdx(subIdx)}
                          title="বিষয় মুছুন"
                          aria-label="Delete subject"
                          className="min-h-10 min-w-10 sm:min-h-8 sm:min-w-8 text-destructive hover:bg-destructive/10"
                        >
                          <TrashBinTrashBoldDuotone size={16} />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Subject Body */}
                  {isExpanded && (
                    <div className="p-3 sm:p-4 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">বিষয়ের নাম *</Label>
                          <Input
                            value={sub.subjectName}
                            onChange={(e) =>
                              updateSubjectField(subIdx, { subjectName: e.target.value })
                            }
                            placeholder="যেমন: পদার্থবিজ্ঞান (Physics)"
                            className="min-h-11 sm:min-h-9 text-base sm:text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs font-semibold">বিষয় স্লাগ</Label>
                          <Input
                            value={sub.subjectSlug}
                            onChange={(e) =>
                              updateSubjectField(subIdx, { subjectSlug: e.target.value })
                            }
                            placeholder="physics"
                            className="min-h-11 sm:min-h-9 text-base sm:text-sm"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">সংক্ষিপ্ত নোট (ঐচ্ছিক)</Label>
                        <Textarea
                          value={sub.description || ""}
                          onChange={(e) =>
                            updateSubjectField(subIdx, { description: e.target.value })
                          }
                          rows={2}
                          placeholder="এই বিষয়ের পাঠ্যক্রম সম্পর্কে..."
                          className="text-base sm:text-sm"
                        />
                      </div>

                      {isMasterLinked && (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold text-foreground">
                              কাস্টম ক্লাস ওভাররাইড (Disconnect from Master Updates)
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              চালু থাকলে মাস্টার সাবজেক্টের পরিবর্তন এই কোর্সের ক্লাসগুলোকে পরিবর্তন করবে না।
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => resyncFromMaster(subIdx)}
                              className="min-h-9 text-xs gap-1"
                            >
                              <RefreshBoldDuotone size={14} />
                              <span>রি-সিঙ্ক</span>
                            </Button>
                            <Switch
                              checked={Boolean(sub.overrideSubjectLessons)}
                              onCheckedChange={(checked) =>
                                updateSubjectField(subIdx, { overrideSubjectLessons: checked })
                              }
                            />
                          </div>
                        </div>
                      )}

                      {/* Lessons inside this Subject */}
                      <div className="space-y-2.5 pt-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs sm:text-sm font-bold text-foreground">
                            ক্লাস / লেকচার তালিকা ({sub.lessons.length})
                          </h3>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => addLessonToSubject(subIdx)}
                            className="min-h-10 sm:min-h-8 bg-sky-600 hover:bg-sky-700 text-white font-semibold gap-1 text-xs"
                          >
                            <AddCircleBoldDuotone size={15} color="#fff" />
                            <span>নতুন ক্লাস</span>
                          </Button>
                        </div>

                        {sub.lessons.length === 0 ? (
                          <div className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                            এই বিষয়ে এখনো কোনো ক্লাস নেই। &ldquo;নতুন ক্লাস&rdquo; বাটনে ক্লিক করে ক্লাস যোগ করুন।
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {sub.lessons.map((lesson, lessonIdx) => (
                              <LessonItemEditor
                                key={lesson.id || `l-${lessonIdx}`}
                                lesson={lesson}
                                index={lessonIdx}
                                totalCount={sub.lessons.length}
                                onChange={(updated) =>
                                  updateLessonInSubject(subIdx, lessonIdx, updated)
                                }
                                onMove={(dir) => moveLessonInSubject(subIdx, lessonIdx, dir)}
                                onDelete={() => deleteLessonInSubject(subIdx, lessonIdx)}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </TabsContent>

        {/* TAB 2: OVERVIEW & MEDIA */}
        <TabsContent value="overview" className="space-y-4 mt-0">
          <div className="rounded-xl border border-border/80 bg-card p-3.5 sm:p-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-course-title" className="text-xs font-semibold">
                কোর্সের নাম (Title) *
              </Label>
              <Input
                id="edit-course-title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  markDirty()
                }}
                required
                className="min-h-11 sm:min-h-9 text-base sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-course-slug" className="text-xs font-semibold">
                  ইউআরএল স্লাগ (Slug) *
                </Label>
                <Input
                  id="edit-course-slug"
                  value={slug}
                  onChange={(e) => {
                    setSlug(e.target.value)
                    markDirty()
                  }}
                  required
                  className="min-h-11 sm:min-h-9 text-base sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-course-price" className="text-xs font-semibold">
                  মূল্য (BDT)
                </Label>
                <Input
                  id="edit-course-price"
                  type="text"
                  inputMode="numeric"
                  value={price}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => {
                    setPrice(e.target.value.replace(/[^\d]/g, ""))
                    markDirty()
                  }}
                  className="min-h-11 sm:min-h-9 text-base sm:text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-course-orig-price" className="text-xs font-semibold">
                  পূর্বের মূল্য / Crossed (BDT)
                </Label>
                <Input
                  id="edit-course-orig-price"
                  type="text"
                  inputMode="numeric"
                  placeholder="যেমন: 2000"
                  value={originalPrice}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => {
                    setOriginalPrice(e.target.value.replace(/[^\d]/g, ""))
                    markDirty()
                  }}
                  className="min-h-11 sm:min-h-9 text-base sm:text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">স্ট্যাটাস (Status)</Label>
                <Select
                  value={status}
                  onValueChange={(val) => {
                    if (val === "published" || val === "draft") {
                      setStatus(val)
                      markDirty()
                    }
                  }}
                >
                  <SelectTrigger className="w-full min-h-11 sm:min-h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="published">Published (সবার জন্য)</SelectItem>
                    <SelectItem value="draft">Draft (শুধু এডমিন)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-course-desc" className="text-xs font-semibold">
                কোর্সের বিবরণ (Description)
              </Label>
              <Textarea
                id="edit-course-desc"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value)
                  setDescriptionDirty(true)
                  markDirty()
                }}
                rows={4}
                placeholder="কোর্স সম্পর্কে বিস্তারিত..."
                className="text-base sm:text-sm"
              />
            </div>

            {/* Waitroom, Facebook Group & Archive Courses */}
            <div className="space-y-3 pt-2 border-t border-border/60">
              <div className="space-y-1.5">
                <Label htmlFor="edit-fb-group" className="text-xs font-bold text-foreground">
                  ফেসবুক প্রাইভেট গ্রুপ লিংক (Course Waitroom)
                </Label>
                <Input
                  id="edit-fb-group"
                  placeholder="https://www.facebook.com/groups/..."
                  value={facebookGroupUrl}
                  onChange={(e) => {
                    setFacebookGroupUrl(e.target.value)
                    markDirty()
                  }}
                  className="min-h-10 text-xs sm:text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-waitroom-notice" className="text-xs font-bold text-foreground">
                  ওয়েটরুম নোটিশ ও মেসেজ (Markdown + LaTeX)
                </Label>
                <Textarea
                  id="edit-waitroom-notice"
                  value={waitroomNotice}
                  onChange={(e) => {
                    setWaitroomNotice(e.target.value)
                    markDirty()
                  }}
                  rows={3}
                  placeholder="ক্লাসরুমে প্রবেশের পূর্বে শিক্ষার্থীদের জন্য গুরুত্বপূর্ণ নির্দেশনা লিখুন..."
                  className="text-xs sm:text-sm font-mono"
                />
              </div>

              {allCourseOptions.length > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-foreground">
                    আর্কাইভ কোর্স লিংক করুন (এই কোর্স কিনলে নিচের আর্কাইভ কোর্সগুলো অটো আনলক হবে)
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto rounded-xl border border-border/70 bg-muted/20 p-3">
                    {allCourseOptions.map((opt) => {
                      const checked = archiveCourseIds.includes(opt.id)
                      return (
                        <label key={opt.id} className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...archiveCourseIds, opt.id]
                                : archiveCourseIds.filter((id) => id !== opt.id)
                              setArchiveCourseIds(next)
                              markDirty()
                            }}
                            className="rounded border-border"
                          />
                          <span className="truncate">{opt.title}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Lightweight Overview, Notice & LaTeX Editor */}
            <div className="space-y-2.5 pt-2 border-t border-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label htmlFor="edit-overview-content" className="text-xs font-bold text-foreground">
                    কোর্স ওভারভিউ, নোটিশ ও LaTeX এডিটর (ওভারভিউ পেজ)
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    গুরুত্বপূর্ণ নোটিশ, লিংক [নাম](https://...) এবং LaTeX সমীকরণ ($E=mc^2$ বা $$\int x dx$$) লিখুন।
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowOverviewPreview((p) => !p)}
                  className="text-xs h-8 gap-1.5"
                >
                  <EyeBoldDuotone size={14} />
                  <span>{showOverviewPreview ? "এডিটর দেখুন" : "লাইভ প্রিভিউ"}</span>
                </Button>
              </div>

              {!showOverviewPreview && (
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "বোল্ড", snippet: "**গুরুত্বপূর্ণ** " },
                    { label: "তালিকা", snippet: "\n- পয়েন্ট লিখুন" },
                    { label: "লিংক", snippet: "[রিসোর্স লিংক](https://example.com) " },
                    { label: "ইনলাইন ম্যাথ $", snippet: "$a^2 + b^2 = c^2$ " },
                    { label: "ব্লক ম্যাথ $$", snippet: "\n$$\n\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\n$$\n" },
                  ].map((btn) => (
                    <Button
                      key={btn.label}
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 px-2.5 text-[11px] font-semibold"
                      onClick={() => {
                        setOverviewContent((prev) => prev + btn.snippet)
                        markDirty()
                      }}
                    >
                      + {btn.label}
                    </Button>
                  ))}
                </div>
              )}

              {showOverviewPreview ? (
                <div className="rounded-xl border border-border bg-muted/20 p-4 min-h-36">
                  {overviewContent.trim() ? (
                    <SafeCourseContent content={overviewContent} />
                  ) : (
                    <p className="text-xs text-muted-foreground">প্রিভিউ দেখার জন্য কিছু টেক্সট বা LaTeX লিখুন।</p>
                  )}
                </div>
              ) : (
                <Textarea
                  id="edit-overview-content"
                  value={overviewContent}
                  onChange={(e) => {
                    setOverviewContent(e.target.value)
                    markDirty()
                  }}
                  rows={6}
                  placeholder="# কোর্স নির্দেশনা&#10;- ক্লাস রুটিন ও নোটিশ লিখুন&#10;- গাণিতিক সূত্র: $E = mc^2$"
                  className="text-base sm:text-sm font-mono"
                />
              )}
            </div>

            {/* Course Material Buttons Repeater */}
            <div className="space-y-3 pt-2 border-t border-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label className="text-xs font-bold text-foreground">
                    ম্যাটেরিয়াল বাটন ও লিংক (ওভারভিউ পেজের জন্য)
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    কোর্স না কেনা থাকলে লক করা বাটন দেখাবে; কিনলে শিক্ষার্থীরা ডাউনলোড/ভিজিট করতে পারবে।
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1"
                  onClick={() => {
                    setMaterialLinks((prev) => [
                      ...prev,
                      { id: createClientId(), label: "", url: "", requiresEnrollment: true },
                    ])
                    markDirty()
                  }}
                >
                  <AddCircleBoldDuotone size={14} />
                  <span>নতুন বাটন যোগ</span>
                </Button>
              </div>

              {materialLinks.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">কোনো ম্যাটেরিয়াল বাটন যোগ করা হয়নি।</p>
              ) : (
                <div className="space-y-2.5">
                  {materialLinks.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-border/70 bg-muted/20 p-2.5"
                    >
                      <Input
                        placeholder="বাটনের নাম (যেমন: রুটিন PDF)"
                        value={item.label}
                        onChange={(e) => {
                          const val = e.target.value
                          setMaterialLinks((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, label: val } : m)),
                          )
                          markDirty()
                        }}
                        className="sm:col-span-4 min-h-9 text-xs"
                      />
                      <Input
                        placeholder="https://drive.google.com/..."
                        value={item.url}
                        onChange={(e) => {
                          const val = e.target.value
                          setMaterialLinks((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, url: val } : m)),
                          )
                          markDirty()
                        }}
                        className="sm:col-span-5 min-h-9 text-xs font-mono"
                      />
                      <div className="sm:col-span-2 flex items-center gap-1.5">
                        <Switch
                          checked={item.requiresEnrollment}
                          onCheckedChange={(checked) => {
                            setMaterialLinks((prev) =>
                              prev.map((m, i) => (i === idx ? { ...m, requiresEnrollment: checked } : m)),
                            )
                            markDirty()
                          }}
                        />
                        <span className="text-[11px] text-muted-foreground">লকড</span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => {
                          setMaterialLinks((prev) => prev.filter((_, i) => i !== idx))
                          markDirty()
                        }}
                        className="sm:col-span-1 text-rose-500 hover:text-rose-600"
                        aria-label="Remove material button"
                      >
                        <TrashBinTrashBoldDuotone size={15} />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <MediaUploadField
              label="কোর্স থাম্বনেইল (Course Thumbnail — Cloudinary)"
              accept="image/*"
              mode="image"
              mediaId={thumbnailId}
              url={thumbnailUrl}
              altHint={title || "Course thumbnail"}
              placeholder="https://..."
              onUploaded={({ id, url }) => {
                setThumbnailId(id)
                setThumbnailUrl(url)
                markDirty()
              }}
              onUrlChange={(url) => {
                setThumbnailUrl(url)
                markDirty()
              }}
              onClear={() => {
                setThumbnailId(null)
                setThumbnailUrl("")
                markDirty()
              }}
            />

            <div className="space-y-2 pt-1">
              <Label htmlFor="edit-intro-video" className="text-xs font-semibold">
                ইন্ট্রো ভিডিও লিংক (Introductory Video URL)
              </Label>
              <Input
                id="edit-intro-video"
                value={introductoryVideo}
                onChange={(e) => {
                  setIntroductoryVideo(e.target.value)
                  markDirty()
                }}
                placeholder="https://youtu.be/... বা Vimeo বা MP4 লিংক"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="min-h-11 sm:min-h-9 text-base sm:text-sm"
              />
              <VideoPreviewPlayer
                value={introductoryVideo}
                title="কোর্স ইন্ট্রো ভিডিও প্রিভিউ"
                defaultOpen={true}
              />
            </div>
          </div>
        </TabsContent>

        {/* TAB 3: FACULTY & CATEGORIES */}
        <TabsContent value="faculty" className="space-y-4 mt-0">
          <div className="rounded-xl border border-border/80 bg-card p-3.5 sm:p-5 space-y-5">
            <div className="space-y-2">
              <Label className="text-xs font-bold">ক্যাটাগরি (Categories)</Label>
              {categories.length === 0 ? (
                <p className="text-xs text-muted-foreground">কোনো ক্যাটাগরি পাওয়া যায়নি।</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const active = selectedCategoryIds.includes(cat.id)
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleIdInList(cat.id, setSelectedCategoryIds)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition-colors border min-h-10",
                          active
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40"
                            : "bg-background text-muted-foreground border-border hover:bg-muted",
                        )}
                      >
                        {active && <CheckCircleBoldDuotone size={14} color="#10b981" />}
                        <span>{cat.title}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold">কোর্স শিক্ষকবৃন্দ (Teachers)</Label>
              {teachers.length === 0 ? (
                <p className="text-xs text-muted-foreground">কোনো শিক্ষক পাওয়া যায়নি।</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {teachers.map((t) => {
                    const active = selectedTeacherIds.includes(t.id)
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleIdInList(t.id, setSelectedTeacherIds)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition-colors border min-h-10",
                          active
                            ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/40"
                            : "bg-background text-muted-foreground border-border hover:bg-muted",
                        )}
                      >
                        {active && <CheckCircleBoldDuotone size={14} color="#0ea5e9" />}
                        <span>{t.name}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold">কোর্স সমন্বয়কারী (Coordinators)</Label>
              {coordinators.length === 0 ? (
                <p className="text-xs text-muted-foreground">কোনো সমন্বয়কারী পাওয়া যায়নি।</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {coordinators.map((co) => {
                    const active = selectedCoordinatorIds.includes(co.id)
                    return (
                      <button
                        key={co.id}
                        type="button"
                        onClick={() => toggleIdInList(co.id, setSelectedCoordinatorIds)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition-colors border min-h-10",
                          active
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40"
                            : "bg-background text-muted-foreground border-border hover:bg-muted",
                        )}
                      >
                        {active && <CheckCircleBoldDuotone size={14} color="#10b981" />}
                        <span>{co.name}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </form>
  )
}
