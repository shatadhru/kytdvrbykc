"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  Image as ImageIcon,
  Plus,
  Trash2,
  Edit3,
  Loader2,
  ExternalLink,
  RefreshCw,
  Database,
  CheckCircle2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { MediaUploadField } from "@/components/basic/dashboard/manage-courses/MediaUploadField"

interface HeroSlideRow {
  id: string
  title: string
  imageId: string | null
  imageUrl: string
  link: string
  order: number
  isActive: boolean
}

interface CourseOption {
  id: string
  title: string
  slug: string
}

export function EssentialsClient() {
  const [slides, setSlides] = useState<HeroSlideRow[]>([])
  const [courses, setCourses] = useState<CourseOption[]>([])
  const [loadingSlides, setLoadingSlides] = useState(true)

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [imageId, setImageId] = useState<string | null>(null)
  const [imageUrl, setImageUrl] = useState("")
  const [link, setLink] = useState("/courses")
  const [order, setOrder] = useState("1")
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)

  // Enrollment sync state
  const [enrollStats, setEnrollStats] = useState<{ sourceCount: number; dbCount: number } | null>(null)
  const [syncingEnroll, setSyncingEnroll] = useState(false)
  const [syncResult, setSyncResult] = useState<string | null>(null)

  const loadSlides = useCallback(async () => {
    setLoadingSlides(true)
    try {
      const res = await fetch("/api/admin/essentials/hero-slides", { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        setSlides(Array.isArray(data.slides) ? data.slides : [])
        setCourses(Array.isArray(data.courses) ? data.courses : [])
      }
    } finally {
      setLoadingSlides(false)
    }
  }, [])

  const loadEnrollStats = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/essentials/sync-enrollments", { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        setEnrollStats({ sourceCount: data.sourceCount, dbCount: data.dbCount })
      }
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    loadSlides()
    loadEnrollStats()
  }, [loadSlides, loadEnrollStats])

  const openNewModal = () => {
    setEditingId(null)
    setTitle("")
    setImageId(null)
    setImageUrl("")
    setLink("/courses")
    setOrder(String(slides.length + 1))
    setIsActive(true)
    setModalOpen(true)
  }

  const openEditModal = (s: HeroSlideRow) => {
    setEditingId(s.id)
    setTitle(s.title)
    setImageId(s.imageId)
    setImageUrl(s.imageUrl)
    setLink(s.link || "/courses")
    setOrder(String(s.order ?? 1))
    setIsActive(s.isActive)
    setModalOpen(true)
  }

  const handleSaveSlide = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || (!imageUrl.trim() && !imageId)) return
    setSaving(true)
    try {
      const res = await fetch("/api/admin/essentials/hero-slides", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          title: title.trim(),
          imageId,
          imageUrl: imageUrl.trim(),
          link: link.trim() || "/courses",
          order: Number(order || 1),
          isActive,
        }),
      })
      if (res.ok) {
        setModalOpen(false)
        await loadSlides()
      }
    } finally {
      setSaving(false)
    }
  }

  const handleSeedDefaults = async () => {
    setLoadingSlides(true)
    await fetch("/api/admin/essentials/hero-slides", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "seed_defaults" }),
    })
    await loadSlides()
  }

  const handleToggleActive = async (s: HeroSlideRow) => {
    await fetch("/api/admin/essentials/hero-slides", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, isActive: !s.isActive }),
    })
    await loadSlides()
  }

  const handleDeleteSlide = async (id: string) => {
    await fetch(`/api/admin/essentials/hero-slides?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    })
    await loadSlides()
  }

  const handleSyncEnrollments = async () => {
    setSyncingEnroll(true)
    setSyncResult(null)
    try {
      const res = await fetch("/api/admin/essentials/sync-enrollments", { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        setSyncResult(
          `সিঙ্ক সম্পন্ন: নতুন যুক্ত ${data.created}টি, আগে থেকেই ছিল ${data.skippedExisting}টি (মোট ডাটাবেজে: ${data.totalInDb}টি)`,
        )
        loadEnrollStats()
      } else {
        setSyncResult(data.error || "সিঙ্ক করা যায়নি।")
      }
    } finally {
      setSyncingEnroll(false)
    }
  }

  return (
    <div className="space-y-6 pb-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            এসেনশিয়ালস (Essentials)
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            হোমপেজ হিরো স্লাইডার ছবি ও ক্লিক ডেস্টিনেশন লিংক এবং নিরাপদ এনরোলমেন্ট সিঙ্ক নিয়ন্ত্রণ করুন।
          </p>
        </div>
      </div>

      <Tabs defaultValue="hero-slides" className="space-y-4">
        <TabsList className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex h-auto p-1 gap-1">
          <TabsTrigger value="hero-slides" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span>হিরো স্লাইডার কন্ট্রোল</span>
          </TabsTrigger>
          <TabsTrigger value="enrollments" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <Database className="w-4 h-4 shrink-0" />
            <span>এনরোলমেন্ট সিঙ্ক</span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: HERO SLIDES */}
        <TabsContent value="hero-slides" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {slides.length} টি স্লাইড
              </Badge>
              {slides.length === 0 && !loadingSlides && (
                <Button variant="outline" size="sm" onClick={handleSeedDefaults} className="min-h-10 gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" />
                  ডিফল্ট ৫টি স্লাইড লোড করুন
                </Button>
              )}
            </div>
            <Button onClick={openNewModal} className="min-h-10 gap-1.5 bg-teal-600 hover:bg-teal-700 text-white">
              <Plus className="w-4 h-4" />
              নতুন স্লাইড যোগ করুন
            </Button>
          </div>

          {loadingSlides ? (
            <div className="py-12 flex items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>স্লাইড লোড হচ্ছে...</span>
            </div>
          ) : slides.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              এখনো কোনো কাস্টম স্লাইড নেই (হোমপেজে ডিফল্ট স্লাইড দেখাচ্ছে)। &ldquo;নতুন স্লাইড যোগ করুন&rdquo; বা &ldquo;ডিফল্ট লোড&rdquo; ক্লিক করুন।
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {slides.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col justify-between shadow-xs"
                >
                  <div className="relative aspect-[16/9] bg-muted overflow-hidden">
                    {s.imageUrl && (
                      <img src={s.imageUrl} alt={s.title} className="w-full h-full object-cover" />
                    )}
                    <div className="absolute top-2 left-2 flex gap-1.5">
                      <Badge className="bg-black/70 text-white border-0 font-mono text-[10px]">
                        #{s.order}
                      </Badge>
                      <Badge variant={s.isActive ? "default" : "secondary"} className="text-[10px]">
                        {s.isActive ? "সক্রিয়" : "বন্ধ"}
                      </Badge>
                    </div>
                  </div>
                  <div className="p-3.5 space-y-3">
                    <div>
                      <h3 className="font-semibold text-sm text-foreground truncate">{s.title}</h3>
                      <p className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5">
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span>{s.link}</span>
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
                      <div className="flex items-center gap-2">
                        <Switch checked={s.isActive} onCheckedChange={() => handleToggleActive(s)} />
                        <span className="text-xs text-muted-foreground">দৃশ্যমান</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => openEditModal(s)} className="h-9 px-2.5 gap-1">
                          <Edit3 className="w-3.5 h-3.5" />
                          এডিট
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => handleDeleteSlide(s.id)}
                          className="h-9 w-9 text-destructive hover:text-destructive"
                          aria-label="Delete slide"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: SAFE ENROLLMENT SYNC */}
        <TabsContent value="enrollments">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold text-foreground">মিডিয়া / ব্যাকআপ থেকে নিরাপদ এনরোলমেন্ট সিঙ্ক</h2>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                `data/enrollments.json` থেকে সমস্ত এনরোলমেন্ট যাচাই করে শুধু অনুপস্থিত এনরোলমেন্টগুলো নিরাপদে API-এর মাধ্যমে ডাটাবেজে যুক্ত করা হবে (আগে থাকা এনরোলমেন্ট বা প্রগ্রেস পরিবর্তিত হবে না)।
              </p>
            </div>

            {enrollStats && (
              <div className="grid grid-cols-2 gap-3 max-w-md">
                <div className="rounded-xl border border-border bg-muted/30 p-3">
                  <div className="text-xs text-muted-foreground">ফাইলে মোট রেকর্ড</div>
                  <div className="text-lg font-bold tabular-nums">{enrollStats.sourceCount}</div>
                </div>
                <div className="rounded-xl border border-border bg-muted/30 p-3">
                  <div className="text-xs text-muted-foreground">বর্তমান ডাটাবেজে</div>
                  <div className="text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {enrollStats.dbCount}
                  </div>
                </div>
              </div>
            )}

            <Button
              onClick={handleSyncEnrollments}
              disabled={syncingEnroll}
              className="min-h-11 gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              {syncingEnroll ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
              সব এনরোলমেন্ট নিরাপদে সিঙ্ক করুন
            </Button>

            {syncResult && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{syncResult}</span>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* ADD / EDIT SLIDE DIALOG */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-base sm:text-lg font-bold">
              {editingId ? "স্লাইড এডিট করুন" : "নতুন হিরো স্লাইড যোগ করুন"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              স্লাইডের ছবি আপলোড করুন এবং ছবিতে ক্লিক করলে কোন কোর্স বা পেজে যাবে তা সেট করুন।
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveSlide} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">স্লাইডের শিরোনাম *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="যেমন: SSC 27 Chemistry Special"
                className="min-h-11"
                required
              />
            </div>

            <MediaUploadField
              label="স্লাইড ছবি (Cloudinary আপলোড বা URL)"
              accept="image/*"
              mode="image"
              mediaId={imageId}
              url={imageUrl}
              altHint={title || "Hero Slide"}
              placeholder="https://res.cloudinary.com/..."
              onUploaded={({ id, url }) => {
                setImageId(id)
                setImageUrl(url)
              }}
              onUrlChange={(url) => setImageUrl(url)}
              onClear={() => {
                setImageId(null)
                setImageUrl("")
              }}
            />

            {imageUrl && (
              <div className="rounded-xl border border-border overflow-hidden aspect-[16/9] bg-muted">
                <img src={imageUrl} alt="Slide preview" className="w-full h-full object-cover" />
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">দ্রুত কোর্স বাছাই (ঐচ্ছিক)</Label>
              <Select
                onValueChange={(slug) => {
                  if (slug) setLink(`/courses/${slug}`)
                }}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="কোনো কোর্সে লিংক করতে চাইলে বাছুন..." />
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.slug}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">ক্লিক করলে যে লিংকে যাবে (Destination Link) *</Label>
              <Input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="/courses/course-319 অথবা https://..."
                className="min-h-11"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">ক্রম (Order)</Label>
                <Input
                  type="number"
                  min={1}
                  value={order}
                  onChange={(e) => setOrder(e.target.value)}
                  className="min-h-11"
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border px-3 py-2.5 mt-5">
                <span className="text-xs font-semibold">সক্রিয় (Active)</span>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)} className="min-h-11">
                বাতিল
              </Button>
              <Button type="submit" disabled={saving} className="min-h-11 bg-teal-600 hover:bg-teal-700 text-white">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
                সংরক্ষণ করুন
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
