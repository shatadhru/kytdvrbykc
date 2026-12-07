"use client"

import React, { useEffect, useState } from "react"
import { toast } from "sonner"
import {
  BookBookmarkBoldDuotone,
  CheckCircleBoldDuotone,
  CloseCircleBoldDuotone,
} from "solar-icon-set"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { CategoryOption, CourseSummary } from "./types"

interface CourseQuickEditSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  course: CourseSummary | null
  categories: CategoryOption[]
  onSaved: () => void
}

function toSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function CourseQuickEditSheet({
  open,
  onOpenChange,
  course,
  categories,
  onSaved,
}: CourseQuickEditSheetProps) {
  const isEditing = Boolean(course)

  const [title, setTitle] = useState("")
  const [slug, setSlug] = useState("")
  const [slugTouched, setSlugTouched] = useState(false)
  const [price, setPrice] = useState("0")
  const [status, setStatus] = useState<"published" | "draft">("published")
  const [thumbnailUrl, setThumbnailUrl] = useState("")
  const [introductoryVideo, setIntroductoryVideo] = useState("")
  const [description, setDescription] = useState("")
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setErrorMsg(null)
    if (course) {
      setTitle(course.title || "")
      setSlug(course.slug || "")
      setSlugTouched(true)
      setPrice(String(course.price ?? 0))
      setStatus(course.status === "draft" ? "draft" : "published")
      setThumbnailUrl(course.thumbnailUrl || course.thumbnail || "")
      setIntroductoryVideo(course.introductoryVideo || "")
      setDescription("")
      setSelectedCategoryIds(course.categories.map((c) => c.id))
    } else {
      setTitle("")
      setSlug("")
      setSlugTouched(false)
      setPrice("0")
      setStatus("published")
      setThumbnailUrl("")
      setIntroductoryVideo("")
      setDescription("")
      setSelectedCategoryIds([])
    }
  }, [open, course])

  const handleTitleChange = (val: string) => {
    setTitle(val)
    if (!isEditing && !slugTouched) {
      setSlug(toSlug(val))
    }
  }

  const toggleCategory = (catId: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId],
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    const cleanTitle = title.trim()
    const cleanSlug = toSlug(slug || cleanTitle)
    const numericPrice = Number(price || 0)

    if (!cleanTitle) {
      setErrorMsg("কোর্সের শিরোনাম (Title) অবশ্যই দিতে হবে।")
      return
    }
    if (!cleanSlug) {
      setErrorMsg("সঠিক স্লাগ (Slug — ইংরেজি অক্ষর বা সংখ্যা) দিন।")
      return
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setErrorMsg("মূল্য ০ বা তার বেশি হতে হবে।")
      return
    }

    setIsSaving(true)
    try {
      const payloadBody: Record<string, unknown> = {
        title: cleanTitle,
        slug: cleanSlug,
        priceInBDT: numericPrice,
        status,
        thumbnailUrl: thumbnailUrl.trim(),
        introductoryVideo: introductoryVideo.trim(),
        categories: selectedCategoryIds,
      }

      if (description.trim()) {
        payloadBody.description = description.trim()
      }

      const endpoint = isEditing
        ? `/api/v1/manage/courses/${encodeURIComponent(course!.id)}`
        : "/api/v1/manage/courses"

      const res = await fetch(endpoint, {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.error || "কোর্স সেভ করা যায়নি।")
      }

      toast.success(isEditing ? "কোর্স আপডেট হয়েছে।" : "নতুন কোর্স তৈরি হয়েছে।")
      onOpenChange(false)
      onSaved()
    } catch (err: any) {
      const msg = err?.message || "কোর্স সেভ করতে সমস্যা হয়েছে।"
      setErrorMsg(msg)
      toast.error(msg)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg overflow-y-auto p-0"
      >
        <form onSubmit={handleSubmit} className="flex flex-col h-full">
          <SheetHeader className="p-4 sm:p-5 border-b border-border/70 bg-muted/30">
            <div className="flex items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <BookBookmarkBoldDuotone size={20} color="#10b981" />
              </div>
              <div>
                <SheetTitle className="text-base font-bold">
                  {isEditing ? "কোর্স কুইক-এডিট" : "নতুন কোর্স তৈরি করুন"}
                </SheetTitle>
                <SheetDescription className="text-xs">
                  {isEditing
                    ? "কোর্সের মূল তথ্য, মূল্য ও প্রকাশনা স্ট্যাটাস পরিবর্তন করুন।"
                    : "প্রাথমিক তথ্য দিয়ে দ্রুত নতুন কোর্স যুক্ত করুন।"}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <CloseCircleBoldDuotone size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="course-title" className="text-xs font-semibold">
                কোর্সের নাম (Title) *
              </Label>
              <Input
                id="course-title"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="যেমন: SSC 2026 Full Academic Batch"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="course-slug" className="text-xs font-semibold">
                  ইউআরএল স্লাগ (Slug) *
                </Label>
                <Input
                  id="course-slug"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true)
                    setSlug(e.target.value)
                  }}
                  placeholder="ssc-2026-batch"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="course-price" className="text-xs font-semibold">
                  মূল্য (BDT)
                </Label>
                <div className="relative">
                  <Input
                    id="course-price"
                    type="text"
                    inputMode="numeric"
                    value={price}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))}
                    className="tabular-nums pr-14"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground">
                    {Number(price) === 0 ? "ফ্রি" : "৳ BDT"}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">প্রকাশনা স্ট্যাটাস (Status)</Label>
              <Select
                value={status}
                onValueChange={(val) => {
                  if (val === "published" || val === "draft") setStatus(val)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="স্ট্যাটাস নির্বাচন করুন" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="published">Published (সবার জন্য দৃশ্যমান)</SelectItem>
                  <SelectItem value="draft">Draft (শুধু এডমিন)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {categories.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">ক্যাটাগরি (Categories)</Label>
                <div className="flex flex-wrap gap-1.5 rounded-xl border border-border/70 p-2.5 bg-muted/20">
                  {categories.map((cat) => {
                    const active = selectedCategoryIds.includes(cat.id)
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors border",
                          active
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40"
                            : "bg-background text-muted-foreground border-border hover:bg-muted",
                        )}
                      >
                        {active && <CheckCircleBoldDuotone size={13} color="#10b981" />}
                        <span>{cat.title}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="course-thumb" className="text-xs font-semibold">
                থাম্বনেইল ইমেজ লিংক (Thumbnail URL)
              </Label>
              <Input
                id="course-thumb"
                type="url"
                value={thumbnailUrl}
                onChange={(e) => setThumbnailUrl(e.target.value)}
                placeholder="https://res.cloudinary.com/..."
              />
              {thumbnailUrl && thumbnailUrl.startsWith("http") && (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-border/60 p-1.5 bg-muted/20">
                  <img
                    src={thumbnailUrl}
                    alt="Thumbnail preview"
                    className="h-12 w-20 rounded-md object-cover bg-muted"
                  />
                  <Badge variant="outline" className="text-[10px]">
                    প্রিভিউ
                  </Badge>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="course-intro-video" className="text-xs font-semibold">
                ইন্ট্রো ভিডিও লিংক (Introductory Video URL)
              </Label>
              <Input
                id="course-intro-video"
                value={introductoryVideo}
                onChange={(e) => setIntroductoryVideo(e.target.value)}
                placeholder="https://youtu.be/..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="course-desc" className="text-xs font-semibold">
                {isEditing ? "নতুন বিবরণ (ঐচ্ছিক — পরিবর্তন করতে চাইলে লিখুন)" : "সংক্ষিপ্ত বিবরণ (Description)"}
              </Label>
              <Textarea
                id="course-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="কোর্স সম্পর্কে সংক্ষিপ্ত তথ্য..."
              />
            </div>
          </div>

          <SheetFooter className="p-4 sm:p-5 border-t border-border/70 bg-muted/20 flex-row justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              বাতিল
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              {isSaving ? "সেভ হচ্ছে..." : isEditing ? "পরিবর্তন সেভ করুন" : "কোর্স তৈরি করুন"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
