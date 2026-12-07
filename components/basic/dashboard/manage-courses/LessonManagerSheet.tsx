"use client"

import React, { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  AddCircleBoldDuotone,
  AltArrowDownBoldDuotone,
  AltArrowUpBoldDuotone,
  CheckCircleBoldDuotone,
  CloseCircleBoldDuotone,
  EyeBoldDuotone,
  PenNewSquareBoldDuotone,
  PlayCircleBoldDuotone,
  TrashBinTrashBoldDuotone,
  VideoLibraryBoldDuotone,
} from "solar-icon-set"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import type { CourseSummary, LessonItem } from "./types"

interface LessonManagerSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  course: CourseSummary | null
  onLessonsChanged: (courseId: string, newCount: number) => void
}

export function LessonManagerSheet({
  open,
  onOpenChange,
  course,
  onLessonsChanged,
}: LessonManagerSheetProps) {
  const [lessons, setLessons] = useState<LessonItem[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Quick-add state
  const [showAddForm, setShowAddForm] = useState(false)
  const [newTitle, setNewTitle] = useState("")
  const [newSubject, setNewSubject] = useState("General")
  const [newModule, setNewModule] = useState("General")
  const [newDuration, setNewDuration] = useState("45m")
  const [newVideoUrl, setNewVideoUrl] = useState("")
  const [newSlideUrl, setNewSlideUrl] = useState("")
  const [newNoteUrl, setNewNoteUrl] = useState("")
  const [newFreePreview, setNewFreePreview] = useState(false)
  const [isAdding, setIsAdding] = useState(false)

  // Single-row inline edit state
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState<Partial<LessonItem>>({})
  const [isSavingEdit, setIsSavingEdit] = useState(false)

  // Delete confirmation (inline two-step)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const fetchLessons = useCallback(async () => {
    if (!course) return
    setIsLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/v1/manage/courses/${encodeURIComponent(course.id)}/lessons`, {
        cache: "no-store",
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "লেকচার তালিকা লোড করা যায়নি।")
      }
      setLessons(Array.isArray(data.lessons) ? data.lessons : [])
    } catch (err: any) {
      setErrorMsg(err?.message || "লেকচার লোড করতে সমস্যা হয়েছে।")
    } finally {
      setIsLoading(false)
    }
  }, [course])

  useEffect(() => {
    if (open && course) {
      setEditingId(null)
      setConfirmDeleteId(null)
      setShowAddForm(false)
      fetchLessons()
    }
  }, [open, course, fetchLessons])

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!course) return
    const cleanTitle = newTitle.trim()
    if (!cleanTitle) {
      toast.error("লেকচারের শিরোনাম লিখুন।")
      return
    }

    setIsAdding(true)
    try {
      const res = await fetch(`/api/v1/manage/courses/${encodeURIComponent(course.id)}/lessons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonTitle: cleanTitle,
          subjectName: newSubject.trim() || "General",
          moduleName: newModule.trim() || "General",
          duration: newDuration.trim() || "45m",
          youtubeVideoIdOrUrl: newVideoUrl.trim(),
          classSlideUrl: newSlideUrl.trim(),
          classNoteUrl: newNoteUrl.trim(),
          isFreePreview: newFreePreview,
          order: lessons.length + 1,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "লেকচার যোগ করা যায়নি।")
      }

      const updated = [...lessons, data.lesson].sort((a, b) => (a.order || 0) - (b.order || 0))
      setLessons(updated)
      onLessonsChanged(course.id, updated.length)

      setNewTitle("")
      setNewVideoUrl("")
      setNewSlideUrl("")
      setNewNoteUrl("")
      setNewFreePreview(false)
      setShowAddForm(false)
      toast.success("নতুন লেকচার যোগ হয়েছে।")
    } catch (err: any) {
      toast.error(err?.message || "লেকচার যোগ করতে সমস্যা হয়েছে।")
    } finally {
      setIsAdding(false)
    }
  }

  const startEdit = (lesson: LessonItem) => {
    setConfirmDeleteId(null)
    setEditingId(lesson.id)
    setEditDraft({ ...lesson })
  }

  const handleSaveEdit = async (lessonId: string) => {
    if (!course) return
    const cleanTitle = (editDraft.lessonTitle || "").trim()
    if (!cleanTitle) {
      toast.error("লেকচারের শিরোনাম খালি রাখা যাবে না।")
      return
    }

    setIsSavingEdit(true)
    try {
      const res = await fetch(
        `/api/v1/manage/courses/${encodeURIComponent(course.id)}/lessons/${encodeURIComponent(lessonId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lessonTitle: cleanTitle,
            subjectName: editDraft.subjectName || "General",
            moduleName: editDraft.moduleName || "General",
            duration: editDraft.duration || "45m",
            youtubeVideoIdOrUrl: editDraft.youtubeVideoIdOrUrl || "",
            classSlideUrl: editDraft.classSlideUrl || "",
            classNoteUrl: editDraft.classNoteUrl || "",
            isFreePreview: Boolean(editDraft.isFreePreview),
          }),
        },
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "লেকচার আপডেট করা যায়নি।")
      }

      setLessons((prev) =>
        prev.map((l) => (String(l.id) === String(lessonId) ? { ...l, ...data.lesson } : l)),
      )
      setEditingId(null)
      toast.success("লেকচার আপডেট হয়েছে।")
    } catch (err: any) {
      toast.error(err?.message || "আপডেট করতে সমস্যা হয়েছে।")
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleDeleteLesson = async (lessonId: string) => {
    if (!course) return
    setBusyId(lessonId)
    try {
      const res = await fetch(
        `/api/v1/manage/courses/${encodeURIComponent(course.id)}/lessons/${encodeURIComponent(lessonId)}`,
        { method: "DELETE" },
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "লেকচার মুছে ফেলা যায়নি।")
      }

      const next = lessons
        .filter((l) => String(l.id) !== String(lessonId))
        .map((l, idx) => ({ ...l, order: idx + 1 }))
      setLessons(next)
      setConfirmDeleteId(null)
      onLessonsChanged(course.id, next.length)
      toast.success("লেকচার মুছে ফেলা হয়েছে।")
    } catch (err: any) {
      toast.error(err?.message || "মুছে ফেলতে সমস্যা হয়েছে।")
    } finally {
      setBusyId(null)
    }
  }

  const handleMove = async (index: number, direction: -1 | 1) => {
    if (!course) return
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= lessons.length) return

    const previous = [...lessons]
    const reordered = [...lessons]
    const [moved] = reordered.splice(index, 1)
    reordered.splice(targetIndex, 0, moved)
    const normalized = reordered.map((item, idx) => ({ ...item, order: idx + 1 }))

    setLessons(normalized)
    try {
      const res = await fetch(`/api/v1/manage/courses/${encodeURIComponent(course.id)}/lessons`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderedLessonIds: normalized.map((l) => l.id),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "ক্রম পরিবর্তন করা যায়নি।")
      }
      toast.success("লেকচারের ক্রম আপডেট হয়েছে।")
    } catch (err: any) {
      setLessons(previous)
      toast.error(err?.message || "ক্রম পরিবর্তন ব্যর্থ হয়েছে।")
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-2xl overflow-y-auto p-0"
      >
        <SheetHeader className="p-4 sm:p-5 border-b border-border/70 bg-muted/30">
          <div className="flex items-start justify-between gap-3 pr-8">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <VideoLibraryBoldDuotone size={20} color="#0ea5e9" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-base font-bold truncate">
                  {course?.title || "লেকচার ম্যানেজার"}
                </SheetTitle>
                <SheetDescription className="text-xs flex items-center gap-2 mt-0.5">
                  <span className="tabular-nums font-medium">মোট {lessons.length} টি লেকচার</span>
                  <span>•</span>
                  <span>কুইক-অ্যাড, এডিট ও ক্রম পরিবর্তন</span>
                </SheetDescription>
              </div>
            </div>

            <Button
              type="button"
              size="sm"
              onClick={() => setShowAddForm((v) => !v)}
              className="bg-sky-600 hover:bg-sky-700 text-white font-semibold shrink-0 gap-1"
            >
              <AddCircleBoldDuotone size={15} color="#fff" />
              <span>{showAddForm ? "বন্ধ করুন" : "নতুন লেকচার"}</span>
            </Button>
          </div>
        </SheetHeader>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Quick-Add Lesson Form */}
          {showAddForm && (
            <form
              onSubmit={handleAddLesson}
              className="rounded-xl border-2 border-sky-500/30 bg-sky-500/5 p-3.5 sm:p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <PlayCircleBoldDuotone size={16} color="#0ea5e9" />
                  <span>দ্রুত নতুন লেকচার যোগ করুন</span>
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="sm:col-span-2 space-y-1">
                  <Label className="text-xs">লেকচার শিরোনাম *</Label>
                  <Input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="যেমন: অধ্যায় ১ — গতিসূত্র পরিচিতি"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">বিষয় (Subject)</Label>
                  <Input
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    placeholder="General / পদার্থবিজ্ঞান"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">মডিউল / অধ্যায়</Label>
                  <Input
                    value={newModule}
                    onChange={(e) => setNewModule(e.target.value)}
                    placeholder="Module 1"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">সময়কাল (Duration)</Label>
                  <Input
                    value={newDuration}
                    onChange={(e) => setNewDuration(e.target.value)}
                    placeholder="45m"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">YouTube ভিডিও লিংক / ID</Label>
                  <Input
                    value={newVideoUrl}
                    onChange={(e) => setNewVideoUrl(e.target.value)}
                    placeholder="https://youtu.be/... বা ID"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">স্লাইড লিংক (Slide URL)</Label>
                  <Input
                    value={newSlideUrl}
                    onChange={(e) => setNewSlideUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">নোট লিংক (Note URL)</Label>
                  <Input
                    value={newNoteUrl}
                    onChange={(e) => setNewNoteUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <Switch
                    size="sm"
                    checked={newFreePreview}
                    onCheckedChange={(checked) => setNewFreePreview(Boolean(checked))}
                  />
                  <span>ফ্রি প্রিভিউ (Trial Access)</span>
                </label>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowAddForm(false)}
                    disabled={isAdding}
                  >
                    বাতিল
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isAdding}
                    className="bg-sky-600 hover:bg-sky-700 text-white"
                  >
                    {isAdding ? "যোগ হচ্ছে..." : "লেকচার যোগ করুন"}
                  </Button>
                </div>
              </div>
            </form>
          )}

          {/* Loading State */}
          {isLoading && (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          )}

          {/* Error State */}
          {!isLoading && errorMsg && (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-center space-y-2">
              <p className="text-xs font-medium text-destructive">{errorMsg}</p>
              <Button size="sm" variant="outline" onClick={fetchLessons}>
                আবার চেষ্টা করুন
              </Button>
            </div>
          )}

          {/* Empty State */}
          {!isLoading && !errorMsg && lessons.length === 0 && (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center space-y-3 bg-muted/20">
              <div className="mx-auto size-11 rounded-2xl bg-sky-500/15 flex items-center justify-center">
                <VideoLibraryBoldDuotone size={22} color="#0ea5e9" />
              </div>
              <div>
                <p className="text-sm font-bold text-foreground">এই কোর্সে এখনো কোনো লেকচার নেই</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  উপরের &ldquo;নতুন লেকচার&rdquo; বাটনে ক্লিক করে প্রথম ক্লাসটি যোগ করুন।
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => setShowAddForm(true)}
                className="bg-sky-600 hover:bg-sky-700 text-white"
              >
                প্রথম লেকচার যোগ করুন
              </Button>
            </div>
          )}

          {/* Lesson Rows */}
          {!isLoading && !errorMsg && lessons.length > 0 && (
            <div className="space-y-2">
              {lessons.map((lesson, idx) => {
                const isEditingRow = editingId === lesson.id
                const isConfirmingDelete = confirmDeleteId === lesson.id
                const isBusy = busyId === lesson.id

                return (
                  <div
                    key={lesson.id}
                    className={cn(
                      "rounded-xl border bg-card transition-colors",
                      isEditingRow ? "border-sky-500/50 bg-sky-500/5 p-3.5" : "border-border/80 p-3",
                    )}
                  >
                    {!isEditingRow ? (
                      <div className="flex items-start sm:items-center justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted font-bold text-xs tabular-nums text-foreground">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-xs sm:text-sm font-bold text-foreground truncate">
                                {lesson.lessonTitle}
                              </p>
                              {lesson.isFreePreview && (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] h-4 px-1.5">
                                  <EyeBoldDuotone size={11} color="#10b981" />
                                  <span>ফ্রি</span>
                                </Badge>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
                              {lesson.subjectName && <span>{lesson.subjectName}</span>}
                              {lesson.moduleName && lesson.moduleName !== lesson.subjectName && (
                                <>
                                  <span>•</span>
                                  <span>{lesson.moduleName}</span>
                                </>
                              )}
                              {lesson.duration && (
                                <>
                                  <span>•</span>
                                  <span className="tabular-nums">{lesson.duration}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            disabled={idx === 0 || isBusy}
                            onClick={() => handleMove(idx, -1)}
                            title="উপরে নিন"
                            aria-label="Move lesson up"
                          >
                            <AltArrowUpBoldDuotone size={15} />
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            disabled={idx === lessons.length - 1 || isBusy}
                            onClick={() => handleMove(idx, 1)}
                            title="নিচে নিন"
                            aria-label="Move lesson down"
                          >
                            <AltArrowDownBoldDuotone size={15} />
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => startEdit(lesson)}
                            title="এডিট করুন"
                            aria-label="Edit lesson"
                          >
                            <PenNewSquareBoldDuotone size={15} color="#0ea5e9" />
                          </Button>

                          {!isConfirmingDelete ? (
                            <Button
                              type="button"
                              size="icon-xs"
                              variant="ghost"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(lesson.id)}
                              title="মুছে ফেলুন"
                              aria-label="Delete lesson"
                            >
                              <TrashBinTrashBoldDuotone size={15} color="#ef4444" />
                            </Button>
                          ) : (
                            <div className="flex items-center gap-1 pl-1">
                              <Button
                                type="button"
                                size="xs"
                                variant="destructive"
                                disabled={isBusy}
                                onClick={() => handleDeleteLesson(lesson.id)}
                              >
                                নিশ্চিত?
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                না
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="sm:col-span-2 space-y-1">
                            <Label className="text-xs">লেকচার শিরোনাম *</Label>
                            <Input
                              value={editDraft.lessonTitle || ""}
                              onChange={(e) =>
                                setEditDraft((prev) => ({ ...prev, lessonTitle: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">বিষয় (Subject)</Label>
                            <Input
                              value={editDraft.subjectName || ""}
                              onChange={(e) =>
                                setEditDraft((prev) => ({ ...prev, subjectName: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">মডিউল</Label>
                            <Input
                              value={editDraft.moduleName || ""}
                              onChange={(e) =>
                                setEditDraft((prev) => ({ ...prev, moduleName: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">সময়কাল</Label>
                            <Input
                              value={editDraft.duration || ""}
                              onChange={(e) =>
                                setEditDraft((prev) => ({ ...prev, duration: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">YouTube লিংক / ID</Label>
                            <Input
                              value={editDraft.youtubeVideoIdOrUrl || ""}
                              onChange={(e) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  youtubeVideoIdOrUrl: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">স্লাইড লিংক</Label>
                            <Input
                              value={editDraft.classSlideUrl || ""}
                              onChange={(e) =>
                                setEditDraft((prev) => ({ ...prev, classSlideUrl: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">নোট লিংক</Label>
                            <Input
                              value={editDraft.classNoteUrl || ""}
                              onChange={(e) =>
                                setEditDraft((prev) => ({ ...prev, classNoteUrl: e.target.value }))
                              }
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1">
                          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                            <Switch
                              size="sm"
                              checked={Boolean(editDraft.isFreePreview)}
                              onCheckedChange={(checked) =>
                                setEditDraft((prev) => ({
                                  ...prev,
                                  isFreePreview: Boolean(checked),
                                }))
                              }
                            />
                            <span>ফ্রি প্রিভিউ</span>
                          </label>

                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isSavingEdit}
                              onClick={() => setEditingId(null)}
                              className="gap-1"
                            >
                              <CloseCircleBoldDuotone size={14} />
                              <span>বাতিল</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={isSavingEdit}
                              onClick={() => handleSaveEdit(lesson.id)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                            >
                              <CheckCircleBoldDuotone size={14} color="#fff" />
                              <span>{isSavingEdit ? "সেভ হচ্ছে..." : "সেভ করুন"}</span>
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
