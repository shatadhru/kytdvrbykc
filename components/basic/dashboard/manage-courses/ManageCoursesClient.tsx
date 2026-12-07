"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  AddCircleBoldDuotone,
  BookBookmarkBoldDuotone,
  EyeBoldDuotone,
  PenNewSquareBoldDuotone,
  RefreshBoldDuotone,
  TrashBinTrashBoldDuotone,
  VideoLibraryBoldDuotone,
} from "solar-icon-set"
import { SearchIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Toaster } from "@/components/ui/sonner"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { CourseQuickEditSheet } from "./CourseQuickEditSheet"
import { LessonManagerSheet } from "./LessonManagerSheet"
import type { CategoryOption, CourseSummary } from "./types"

export function ManageCoursesClient() {
  const [courses, setCourses] = useState<CourseSummary[]>([])
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [totalCourses, setTotalCourses] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Filters
  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all")

  // Drawers & Modals
  const [editSheetOpen, setEditSheetOpen] = useState(false)
  const [editingCourse, setEditingCourse] = useState<CourseSummary | null>(null)

  const [lessonSheetOpen, setLessonSheetOpen] = useState(false)
  const [lessonCourse, setLessonCourse] = useState<CourseSummary | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<CourseSummary | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  const fetchCourses = useCallback(async () => {
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const params = new URLSearchParams({ limit: "100" })
      if (debouncedSearch) params.set("search", debouncedSearch)
      if (statusFilter !== "all") params.set("status", statusFilter)

      const res = await fetch(`/api/v1/manage/courses?${params.toString()}`, {
        cache: "no-store",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "কোর্স তালিকা লোড করা যায়নি।")
      }

      setCourses(Array.isArray(data.courses) ? data.courses : [])
      setTotalCourses(typeof data.totalCourses === "number" ? data.totalCourses : 0)
    } catch (err: any) {
      setErrorMsg(err?.message || "কোর্স লোড করতে সমস্যা হয়েছে।")
    } finally {
      setIsLoading(false)
    }
  }, [debouncedSearch, statusFilter])

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/manage/categories", { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success && Array.isArray(data.categories)) {
        setCategories(data.categories)
      }
    } catch {
      // Non-blocking
    }
  }, [])

  useEffect(() => {
    fetchCourses()
  }, [fetchCourses])

  useEffect(() => {
    fetchCategories()
  }, [fetchCategories])

  const openCreateSheet = () => {
    setEditingCourse(null)
    setEditSheetOpen(true)
  }

  const openLessonManager = (course: CourseSummary) => {
    setLessonCourse(course)
    setLessonSheetOpen(true)
  }

  const handleLessonsChanged = (courseId: string, newCount: number) => {
    setCourses((prev) =>
      prev.map((c) => (c.id === courseId ? { ...c, totalLessons: newCount } : c)),
    )
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)
    try {
      const res = await fetch(`/api/v1/manage/courses/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "কোর্স মুছে ফেলা যায়নি।")
      }

      toast.success(`"${deleteTarget.title}" মুছে ফেলা হয়েছে।`)
      setDeleteTarget(null)
      fetchCourses()
    } catch (err: any) {
      toast.error(err?.message || "মুছে ফেলতে সমস্যা হয়েছে।")
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-5 max-w-6xl mx-auto w-full pb-8">
      <Toaster richColors position="bottom-right" />

      {/* Header Banner matching /dashboard theme */}
      <div className="rounded-xl sm:rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/10 via-card to-sky-500/10 p-3.5 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex size-10 sm:size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <BookBookmarkBoldDuotone size={24} color="#10b981" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-xl font-bold tracking-tight text-foreground">
                  কোর্স ম্যানেজমেন্ট
                </h1>
                <Badge
                  variant="outline"
                  className="text-[11px] font-bold border-emerald-500/40 text-emerald-600 dark:text-emerald-400 tabular-nums"
                >
                  {totalCourses} টি কোর্স
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                দ্রুত কোর্স তৈরি, কুইক-এডিট, এবং প্রতি কোর্সের লেকচার ও ক্রম পরিচালনা করুন।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto">
            <Button
              asChild
              type="button"
              variant="outline"
              className="flex-1 sm:flex-initial min-h-10 sm:min-h-9 border-sky-500/35 hover:bg-sky-500/10 font-semibold gap-1.5"
            >
              <Link href="/dashboard/manage-courses/subjects">
                <BookBookmarkBoldDuotone size={16} color="#0ea5e9" />
                <span>সাবজেক্টসমূহ</span>
              </Link>
            </Button>

            <Button
              type="button"
              onClick={openCreateSheet}
              className="flex-1 sm:flex-initial min-h-10 sm:min-h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 border-b-2 border-emerald-800"
            >
              <AddCircleBoldDuotone size={16} color="#fff" />
              <span>নতুন কোর্স</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="কোর্সের নাম বা স্লাগ দিয়ে খুঁজুন..."
            className="pl-9 h-9"
          />
        </div>

        <div className="flex items-center gap-2">
          <Select
            value={statusFilter}
            onValueChange={(val) => {
              if (val === "all" || val === "published" || val === "draft") {
                setStatusFilter(val)
              }
            }}
          >
            <SelectTrigger className="w-full sm:w-40 h-9">
              <SelectValue placeholder="সব স্ট্যাটাস" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">সব স্ট্যাটাস</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={fetchCourses}
            disabled={isLoading}
            title="রিফ্রেশ করুন"
            aria-label="Refresh courses"
            className="h-9 w-9 shrink-0"
          >
            <RefreshBoldDuotone size={16} className={cn(isLoading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="space-y-2.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMsg && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-destructive">{errorMsg}</p>
          <Button size="sm" variant="outline" onClick={fetchCourses}>
            আবার চেষ্টা করুন
          </Button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !errorMsg && courses.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center space-y-3 bg-card">
          <div className="mx-auto size-12 rounded-2xl bg-emerald-500/15 flex items-center justify-center">
            <BookBookmarkBoldDuotone size={24} color="#10b981" />
          </div>
          <div>
            <p className="text-base font-bold text-foreground">কোনো কোর্স পাওয়া যায়নি</p>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              {debouncedSearch || statusFilter !== "all"
                ? "আপনার সার্চ বা ফিল্টারের সাথে কোনো কোর্স মেলেনি।"
                : "নতুন কোর্স তৈরি করে আপনার ক্লাসরুম শুরু করুন।"}
            </p>
          </div>
          <Button
            type="button"
            onClick={openCreateSheet}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            নতুন কোর্স তৈরি করুন
          </Button>
        </div>
      )}

      {/* Lightweight Course List */}
      {!isLoading && !errorMsg && courses.length > 0 && (
        <div className="space-y-2.5">
          {courses.map((course) => {
            const isPublished = course.status === "published"
            return (
              <div
                key={course.id}
                className="rounded-xl border border-border/80 bg-card p-3 sm:p-4 transition-colors hover:border-emerald-500/40"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Left: Thumbnail + Info */}
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="relative aspect-video w-24 sm:w-28 shrink-0 overflow-hidden rounded-xl border border-border/60 bg-muted flex items-center justify-center">
                      {course.thumbnail ? (
                        <img
                          src={course.thumbnail}
                          alt={course.title}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <BookBookmarkBoldDuotone size={24} color="#10b981" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="text-sm sm:text-base font-bold text-foreground truncate max-w-full">
                          {course.title}
                        </h2>
                        <Badge
                          className={cn(
                            "text-[10px] font-bold h-5 px-2",
                            isPublished
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                              : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
                          )}
                        >
                          {isPublished ? "Published" : "Draft"}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                        <span className="font-mono text-[11px] truncate max-w-[200px]">
                          /{course.slug}
                        </span>
                        <span>•</span>
                        <span className="font-bold text-foreground tabular-nums">
                          {course.price === 0 ? "ফ্রি" : `৳${course.price.toLocaleString("en-US")}`}
                        </span>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={() => openLessonManager(course)}
                          className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400 hover:underline tabular-nums"
                        >
                          <VideoLibraryBoldDuotone size={13} color="#0ea5e9" />
                          <span>
                            {course.totalSubjects} বিষয় • {course.totalLessons} টি লেকচার
                          </span>
                        </button>
                      </div>

                      {course.categories.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {course.categories.slice(0, 3).map((cat) => (
                            <Badge key={cat.id} variant="outline" className="text-[10px] h-4 px-1.5">
                              {cat.title}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-border/50">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openLessonManager(course)}
                      className="gap-1.5 text-xs border-sky-500/30 hover:bg-sky-500/10"
                    >
                      <VideoLibraryBoldDuotone size={15} color="#0ea5e9" />
                      <span>লেকচার</span>
                    </Button>

                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="min-h-10 sm:min-h-8 gap-1.5 text-xs"
                    >
                      <Link href={`/dashboard/manage-courses/${course.id}`}>
                        <PenNewSquareBoldDuotone size={15} color="#10b981" />
                        <span>এডিট</span>
                      </Link>
                    </Button>

                    <Button
                      asChild
                      size="icon-sm"
                      variant="ghost"
                      title="কোর্স পেজ দেখুন"
                      aria-label="View course page"
                    >
                      <Link href={`/courses/${course.slug}`} target="_blank">
                        <EyeBoldDuotone size={16} />
                      </Link>
                    </Button>

                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => setDeleteTarget(course)}
                      title="কোর্স মুছুন"
                      aria-label="Delete course"
                    >
                      <TrashBinTrashBoldDuotone size={16} color="#ef4444" />
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Course Create / Quick-Edit Sheet */}
      <CourseQuickEditSheet
        open={editSheetOpen}
        onOpenChange={setEditSheetOpen}
        course={editingCourse}
        categories={categories}
        onSaved={fetchCourses}
      />

      {/* Lazy-Loaded Lesson Manager Sheet */}
      <LessonManagerSheet
        open={lessonSheetOpen}
        onOpenChange={setLessonSheetOpen}
        course={lessonCourse}
        onLessonsChanged={handleLessonsChanged}
      />

      {/* Delete Course Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>কোর্স মুছে ফেলবেন?</DialogTitle>
            <DialogDescription>
              আপনি কি নিশ্চিত যে &ldquo;{deleteTarget?.title}&rdquo; কোর্সটি স্থায়ীভাবে মুছে ফেলতে
              চান? এই কাজটি আর ফিরিয়ে নেওয়া যাবে না।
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
