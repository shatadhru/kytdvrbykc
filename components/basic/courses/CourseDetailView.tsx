'use client'

import React, { useState, useEffect } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCart } from '@payloadcms/plugin-ecommerce/client/react'
import {
  BookOpen,
  Clock,
  Users,
  Play,
  Lock,
  CheckCircle2,
  GraduationCap,
  ArrowRight,
  ShieldCheck,
  Share2,
  FileText,
  Presentation,
  Download,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Archive,
  Calendar,
} from 'lucide-react'
import {
  CLASS_TYPE_LABELS,
  formatBanglaDate,
  type CourseRoutineDTO,
} from '@/payload/lib/routines'
import { SafeCourseContent } from './SafeCourseContent'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { AddToCartButton } from '@/components/basic/cart/AddToCartButton'
import CourseVideoPlayer from '@/components/basic/video/CourseVideoPlayer'
import { extractCloudinarySecureUrl } from '@/utils/cloudinary'
import { CourseReviewsSection } from './CourseReviewsSection'
import { getDownloadUrl } from '@/payload/utils/download'
import { trackCourseView } from '@/lib/analytics/track'

export interface CourseDetailViewProps {
  course: {
    id: string
    title: string
    slug: string
    priceInBDT?: number | null
    originalPriceInBDT?: number | null
    introductoryVideo?: string | null
    thumbnail?: any
    teachers?: any[]
    coordinators?: any[]
    subjects?: { name: string; slug: string; description?: string | null }[]
    lessons?: any[]
    meta?: { title?: string | null; description?: string | null }
    description?: any
    overviewContent?: string
    materialLinks?: Array<{
      id?: string
      label: string
      url?: string
      requiresEnrollment?: boolean
      locked?: boolean
    }>
    archiveCourses?: Array<{
      id: string
      title: string
      slug: string
      lessonsCount?: number
    }>
    routines?: CourseRoutineDTO[]
  }
  isEnrolled?: boolean
}

function extractRichTextString(desc: any): string | null {
  if (!desc) return null
  if (typeof desc === 'string') {
    const trimmed = desc.trim()
    return trimmed.length > 0 ? trimmed : null
  }
  if (typeof desc === 'object') {
    // If Lexical AST
    if (desc.root) {
      const texts: string[] = []
      const traverse = (node: any) => {
        if (!node) return
        if (node.text && typeof node.text === 'string') {
          texts.push(node.text)
        }
        if (Array.isArray(node.children)) {
          for (const child of node.children) {
            traverse(child)
          }
        }
      }
      traverse(desc.root)
      const res = texts.join(' ').replace(/\s+/g, ' ').trim()
      if (res) return res
    }
  }
  return null
}

function getTeacherImageUrl(teacher: any): string | null {
  if (!teacher || typeof teacher !== 'object') return null
  const img = teacher.image
  if (!img) return null
  if (typeof img === 'string') {
    if (img.startsWith('http') || img.startsWith('/')) return img
    const cld = extractCloudinarySecureUrl(img)
    if (cld) return cld
    return null
  }
  return (
    extractCloudinarySecureUrl(img) ||
    img.cloudinary?.secure_url ||
    img.cloudinary?.url ||
    img.secure_url ||
    img.url ||
    (typeof img.filename === 'string' ? `/api/media/file/${img.filename}` : null) ||
    null
  )
}

export function CourseDetailView({ course, isEnrolled = false }: CourseDetailViewProps) {
  const router = useRouter()
  const { cart, removeItem } = useCart()
  const lessons = course.lessons || []
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false)
  const [courseTab, setCourseTab] = useState<'curriculum' | 'overview'>('curriculum')
  const courseRoutines = Array.isArray(course.routines) ? course.routines : []
  const [routineDropdownOpen, setRoutineDropdownOpen] = useState(false)
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>(courseRoutines[0]?.id || '')
  const activeRoutine =
    courseRoutines.find((r) => r.id === selectedRoutineId) || courseRoutines[0] || null

  // Requirement 13: Content Section description must take precedence over meta description
  const contentDescription = extractRichTextString(course.description)
  const descriptionText = contentDescription || course.meta?.description || ''
  const isLongDescription = descriptionText.length > 250
  const displayedDescription =
    isLongDescription && !isDescriptionExpanded
      ? `${descriptionText.slice(0, 250)}...`
      : descriptionText

  useEffect(() => {
    trackCourseView(course.id)
  }, [course.id])

  // If user is already enrolled, automatically remove this course from their cart
  useEffect(() => {
    if (isEnrolled && cart?.items?.length) {
      const existingItem = (cart.items as any[]).find((i) => {
        const pId = typeof i.product === 'object' ? i.product?.id : i.product
        return String(pId) === String(course.id)
      })
      if (existingItem?.id) {
        removeItem(existingItem.id).catch(() => {})
      }
    }
  }, [isEnrolled, cart, course.id, removeItem])
  const firstFreeLesson = lessons.find((l: any) => l.isFreePreview)
  const [activePreviewLesson, setActivePreviewLesson] = useState<any>(firstFreeLesson || null)
  const [selectedSubject, setSelectedSubject] = useState<string>('all')
  const [previewToken, setPreviewToken] = useState<string | null>(null)
  const [isLoadingToken, setIsLoadingToken] = useState(false)

  const filteredLessons =
    selectedSubject === 'all'
      ? lessons
      : lessons.filter(
          (l: any) =>
            (l.subjectSlug || l.subjectName || '').toLowerCase() === selectedSubject.toLowerCase()
        )

  const thumbObj = typeof course.thumbnail === 'object' && course.thumbnail ? course.thumbnail : null
  const thumbnailUrl =
    (typeof course.thumbnail === 'string' && (course.thumbnail.startsWith('http') || course.thumbnail.startsWith('/'))
      ? course.thumbnail
      : null) ||
    extractCloudinarySecureUrl(course.thumbnail) ||
    thumbObj?.url ||
    thumbObj?.externalUrl ||
    (course as any).thumbnailUrl ||
    null

  const price = course.priceInBDT ?? 0
  const freeLessons = lessons.filter((l: any) => l.isFreePreview)
  const totalLessons = lessons.length

  const handleSelectFreeLesson = async (lesson: any) => {
    setActivePreviewLesson(lesson)
    if (!lesson.isFreePreview) return

    if (lesson.demoUrl) {
      setPreviewToken(null)
      return
    }

    setIsLoadingToken(true)
    try {
      const res = await fetch(`/api/courses/${course.slug}/lessons/${lesson.id}/access`)
      const data = await res.json()
      if (data.success && data.token) {
        setPreviewToken(data.token)
      } else {
        setPreviewToken(null)
      }
    } catch {
      setPreviewToken(null)
    } finally {
      setIsLoadingToken(false)
    }
  }

  // Auto-load token for initial free preview if present
  React.useEffect(() => {
    if (firstFreeLesson) {
      handleSelectFreeLesson(firstFreeLesson)
    }
  }, [course.slug])

  return (
    <div className="py-6 sm:py-12 overflow-x-hidden">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
          <Link href="/" className="hover:text-foreground transition-colors">
            হোম
          </Link>
          <span>/</span>
          <Link href="/courses" className="hover:text-foreground transition-colors">
            কোর্সসমূহ
          </Link>
          <span>/</span>
          <span className="text-foreground font-medium truncate">{course.title}</span>
        </div>

        {/* Top Hero Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 mb-12">
          {/* Left Column: Title, Details, Teachers */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="border-primary/30 text-primary bg-primary/5 text-xs font-semibold">
                অনলাইন লাইভ ও রেকর্ডেড ক্লাস
              </Badge>
              {freeLessons.length > 0 && (
                <Badge className="bg-emerald-600 text-white font-medium text-xs">
                  {freeLessons.length} টি ফ্রি প্রিভিউ ক্লাস উপলব্ধ
                </Badge>
              )}
            </div>

            <h1 className="font-heading font-extrabold text-2xl sm:text-4xl text-foreground leading-tight">
              {course.title}
            </h1>

            {descriptionText && (
              <div className="space-y-1.5">
                <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                  {displayedDescription}
                </p>
                {isLongDescription && (
                  <button
                    type="button"
                    onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <span>{isDescriptionExpanded ? 'সংক্ষিপ্ত' : 'বিস্তারিত'}</span>
                    {isDescriptionExpanded ? (
                      <ChevronUp className="size-3.5" />
                    ) : (
                      <ChevronDown className="size-3.5" />
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3 rounded-xl border border-border/70 bg-card">
                <span className="text-xs text-muted-foreground block">মোট লেকচার</span>
                <span className="font-bold text-sm sm:text-base text-foreground mt-0.5 block">
                  {totalLessons} টি ক্লাস
                </span>
              </div>
              <div className="p-3 rounded-xl border border-border/70 bg-card">
                <span className="text-xs text-muted-foreground block">ফ্রি ট্রায়াল</span>
                <span className="font-bold text-sm sm:text-base text-foreground mt-0.5 block">
                  {freeLessons.length} টি ক্লাস ফ্রি
                </span>
              </div>
              <div className="p-3 rounded-xl border border-border/70 bg-card col-span-2 sm:col-span-1">
                <span className="text-xs text-muted-foreground block">অ্যাক্সেস মোড</span>
                <span className="font-bold text-sm sm:text-base text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                  আজীবন অ্যাক্সেস
                </span>
              </div>
            </div>

            {/* Instructors with Photo (Requirement 14) */}
            {course.teachers && course.teachers.length > 0 && (
              <div className="pt-2">
                <span className="text-xs font-bold text-foreground uppercase tracking-wider block mb-3">
                  কোর্স শিক্ষকবৃন্দ
                </span>
                <div className="flex flex-wrap gap-4">
                  {course.teachers.map((teacher: any, idx: number) => {
                    const t = typeof teacher === 'object' ? teacher : { name: 'শিক্ষক' }
                    const imgUrl = getTeacherImageUrl(t)
                    return (
                      <div key={t.id || idx} className="flex items-center gap-3 bg-muted/40 rounded-xl p-2.5 border border-border/60">
                        <div className="relative size-11 rounded-full overflow-hidden bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0 border-2 border-primary/25 shadow-xs">
                          {imgUrl ? (
                            <Image
                              src={imgUrl}
                              alt={t.name}
                              fill
                              className="object-cover"
                              sizes="44px"
                            />
                          ) : (
                            <GraduationCap className="size-5" />
                          )}
                        </div>
                        <div>
                          <span className="font-bold text-sm text-foreground block">{t.name}</span>
                          {t.designation && (
                            <span className="text-xs text-muted-foreground block">{t.designation}</span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Video Preview / Enrollment Card */}
          <div className="lg:col-span-5">
            <div className="sticky top-20 rounded-2xl border border-border/80 bg-card shadow-xl overflow-hidden">
              {/* Top Preview Video or Thumbnail */}
              <div className="relative aspect-video w-full bg-black">
                {activePreviewLesson?.demoUrl ? (
                  <CourseVideoPlayer videoHash={activePreviewLesson.demoUrl} className="size-full" />
                ) : previewToken ? (
                  <CourseVideoPlayer videoHash={previewToken} className="size-full" />
                ) : course.introductoryVideo ? (
                  <CourseVideoPlayer videoHash={course.introductoryVideo} className="size-full" />
                ) : thumbnailUrl && (thumbnailUrl.startsWith('http') || thumbnailUrl.startsWith('/')) ? (
                  <Image src={thumbnailUrl} alt={course.title} fill className="object-cover" />
                ) : (
                  <div className="flex size-full items-center justify-center bg-muted text-muted-foreground">
                    <BookOpen className="size-12" />
                  </div>
                )}

                {activePreviewLesson && (
                  <div className="absolute top-2.5 left-2.5 z-20">
                    <Badge className="bg-emerald-600 text-white text-[10px] font-semibold">
                      প্লে হচ্ছে: {activePreviewLesson.lessonTitle}
                    </Badge>
                  </div>
                )}
              </div>

              {/* Pricing & CTA */}
              <div className="p-5 sm:p-6 space-y-4">
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground block">কোর্স ফি</span>
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="text-2xl sm:text-3xl font-extrabold text-foreground tabular-nums">
                        {price === 0 ? 'সম্পূর্ণ ফ্রি' : `৳ ${price.toLocaleString('bn-BD')}`}
                      </span>
                      {price > 0 && Number(course.originalPriceInBDT || 0) > price && (
                        <>
                          <span className="text-sm sm:text-base font-semibold text-muted-foreground line-through tabular-nums">
                            ৳ {Number(course.originalPriceInBDT).toLocaleString('bn-BD')}
                          </span>
                          <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30 text-[10px] font-bold">
                            {Math.round(((Number(course.originalPriceInBDT) - price) / Number(course.originalPriceInBDT)) * 100)}% ছাড়
                          </Badge>
                        </>
                      )}
                    </div>
                  </div>
                  {price > 0 && (
                    <Badge variant="outline" className="text-xs border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10">
                      এককালীন পেমেন্ট
                    </Badge>
                  )}
                </div>

                {/* Enrollment Action */}
                <div className="space-y-2.5 pt-2">
                  {isEnrolled ? (
                    <div className="space-y-2">
                      <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 py-2 px-3 text-center">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="size-3.5" />
                          আপনি এই কোর্সে ভর্তি আছেন
                        </span>
                      </div>
                      <Button asChild className="w-full h-11 text-sm font-bold shadow-md bg-teal-600 hover:bg-teal-500 text-white">
                        <Link href={`/courses/${course.slug}`}>
                          <GraduationCap className="size-4 mr-2" />
                          ক্লাসরুমে প্রবেশ করুন
                        </Link>
                      </Button>
                    </div>
                  ) : (
                    <>
                      <AddToCartButton
                        productId={course.id}
                        productTitle={course.title}
                        text="কোর্সে ভর্তি হোন (Enroll Now)"
                        className="w-full h-11 text-sm font-bold shadow-md"
                      />
                      {freeLessons.length > 0 && (
                        <Button
                          asChild
                          variant="outline"
                          className="w-full h-10 text-xs font-semibold border-teal-500/30 text-teal-600 dark:text-teal-400 hover:bg-teal-500/10"
                        >
                          <Link href={`/courses/${course.slug}?learn=1`}>
                            <Play className="size-3.5 mr-1.5 fill-current" />
                            ক্লাসরুম মোডে ফ্রি ট্রায়াল দেখুন
                          </Link>
                        </Button>
                      )}
                    </>
                  )}
                  <p className="text-[11px] text-center text-muted-foreground flex items-center justify-center gap-1">
                    <ShieldCheck className="size-3.5 text-primary" />
                    <span>সহজ পেমেন্ট ও তাত্ক্ষণিক ভিডিও অ্যাক্সেস</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Archive Courses Included (No direct class video links here) */}
        {Array.isArray(course.archiveCourses) && course.archiveCourses.length > 0 && (
          <div className="max-w-4xl mb-6 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="size-8 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Archive className="size-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-foreground">
                    এই কোর্সের সাথে সংযুক্ত আর্কাইভ কোর্সসমূহ ({course.archiveCourses.length}টি)
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    কোর্সে ভর্তি হলেই পূর্ববর্তী ব্যাচের এই আর্কাইভ ক্লাসগুলো ওয়েটরুমে স্বয়ংক্রিয়ভাবে আনলক হয়ে যাবে।
                  </p>
                </div>
              </div>
              {isEnrolled && (
                <Button asChild size="sm" variant="outline" className="h-8 text-xs border-indigo-500/40 text-indigo-600 dark:text-indigo-400">
                  <Link href={`/dashboard/course/${course.slug}`}>ওয়েটরুমে দেখুন</Link>
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {course.archiveCourses.map((arch) => (
                <div
                  key={arch.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-indigo-500/25 bg-card/90 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{arch.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {arch.lessonsCount ? `${arch.lessonsCount}টি আর্কাইভ ক্লাস` : 'সম্পূর্ণ আর্কাইভ প্লেলিস্ট'}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      isEnrolled
                        ? "text-[10px] border-emerald-500/40 text-emerald-600 dark:text-emerald-400 shrink-0"
                        : "text-[10px] border-indigo-500/30 text-indigo-600 dark:text-indigo-400 shrink-0"
                    }
                  >
                    {isEnrolled ? 'আনলকড' : 'ভর্তি হলে আনলক'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Course Tabs: Curriculum vs Overview (ওভারভিউ) */}
        <div className="max-w-4xl space-y-6 pt-6 border-t border-border">
          {courseRoutines.length > 0 && activeRoutine && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] overflow-hidden">
              <button
                type="button"
                onClick={() => setRoutineDropdownOpen((v) => !v)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-emerald-500/[0.06] transition-colors cursor-pointer"
                aria-expanded={routineDropdownOpen}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="size-9 rounded-lg bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Calendar className="size-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">
                        কোর্স ক্লাস রুটিন ({courseRoutines.length}টি)
                      </span>
                      <Badge className="bg-rose-600 text-white text-[10px]">
                        {activeRoutine.routineType === 'monthly'
                          ? activeRoutine.monthLabel || 'চলতি মাস'
                          : 'স্থায়ী রুটিন'}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {activeRoutine.title} — বিস্তারিত সময়সূচি দেখতে ক্লিক করুন
                    </p>
                  </div>
                </div>
                {routineDropdownOpen ? (
                  <ChevronUp className="size-4.5 text-emerald-600 shrink-0" />
                ) : (
                  <ChevronDown className="size-4.5 text-emerald-600 shrink-0" />
                )}
              </button>

              {routineDropdownOpen && (
                <div className="border-t border-emerald-500/20 p-4 space-y-3 bg-card">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {courseRoutines.length > 1 ? (
                      <select
                        aria-label="রুটিন নির্বাচন"
                        value={activeRoutine.id}
                        onChange={(e) => setSelectedRoutineId(e.target.value)}
                        className="h-8 rounded-lg border border-input bg-background px-2.5 text-xs font-semibold text-foreground"
                      >
                        {courseRoutines.map((rt) => (
                          <option key={rt.id} value={rt.id}>
                            {rt.title} ({rt.routineType === 'monthly' ? rt.monthLabel || 'চলতি মাস' : 'স্থায়ী'})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {activeRoutine.title}
                      </span>
                    )}

                    <Link
                      href="/routin"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold transition"
                    >
                      <Download className="size-3.5" />
                      <span>{isEnrolled ? 'রুটিন PDF ডাউনলোড (/routin)' : 'ভর্তি হয়ে PDF ডাউনলোড'}</span>
                    </Link>
                  </div>

                  {activeRoutine.entries.length > 0 && (
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label="কোর্স ক্লাস রুটিন তালিকা"
                      className="overflow-x-auto rounded-lg border border-emerald-500/25"
                    >
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-emerald-700 text-white">
                          <tr>
                            <th scope="col" className="px-3 py-2 font-bold whitespace-nowrap">তারিখ ও বার</th>
                            <th scope="col" className="px-3 py-2 font-bold whitespace-nowrap">সময়</th>
                            <th scope="col" className="px-3 py-2 font-bold whitespace-nowrap">বিষয়</th>
                            <th scope="col" className="px-3 py-2 font-bold">টপিক</th>
                            <th scope="col" className="px-3 py-2 font-bold whitespace-nowrap">ধরন</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/70">
                          {activeRoutine.entries.map((entry) => (
                            <tr key={entry.id}>
                              <td className="px-3 py-2 whitespace-nowrap font-medium text-foreground">
                                {entry.dayBangla}
                                {entry.date ? ` (${formatBanglaDate(entry.date)})` : ''}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap text-emerald-700 dark:text-emerald-300 font-semibold">
                                {entry.timeSlot}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap font-bold text-foreground">
                                {entry.subjectName}
                              </td>
                              <td className="px-3 py-2 text-muted-foreground">
                                {entry.topic || 'নিয়মিত ক্লাস'}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                                {CLASS_TYPE_LABELS[entry.classType] || 'লাইভ ক্লাস'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {activeRoutine.imageUrl && (
                    <div className="pt-1">
                      <img
                        src={activeRoutine.imageUrl}
                        alt={activeRoutine.title}
                        className="max-h-72 w-auto mx-auto rounded-lg border border-border object-contain"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCourseTab('curriculum')}
              className={`rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer shrink-0 ${
                courseTab === 'curriculum'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              কারিকুলাম ও ক্লাস ({lessons.length})
            </button>
            <button
              type="button"
              onClick={() => setCourseTab('overview')}
              className={`rounded-lg px-4 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer shrink-0 ${
                courseTab === 'overview'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              ওভারভিউ ও নোটিশ (ওভারভিউ)
            </button>
          </div>

          {courseTab === 'overview' ? (
            <div className="space-y-5 rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs">
              <div className="space-y-1 border-b border-border/60 pb-3">
                <h2 className="font-heading font-bold text-lg sm:text-xl text-foreground">
                  কোর্স ওভারভিউ, গুরুত্বপূর্ণ নোটিশ ও ম্যাটেরিয়ালস
                </h2>
                <p className="text-xs text-muted-foreground">
                  কোর্স সম্পর্কিত নির্দেশনা, গাণিতিক সূত্র ও প্রয়োজনীয় রিসোর্স লিংক।
                </p>
              </div>

              {course.overviewContent ? (
                <SafeCourseContent content={course.overviewContent} />
              ) : descriptionText ? (
                <SafeCourseContent content={descriptionText} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  এই কোর্সের জন্য এখনো কোনো অতিরিক্ত ওভারভিউ বা নোটিশ যোগ করা হয়নি।
                </p>
              )}

              {Array.isArray(course.materialLinks) && course.materialLinks.length > 0 && (
                <div className="pt-4 border-t border-border/60 space-y-3">
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <FileText className="size-4 text-primary" />
                    <span>কোর্স ম্যাটেরিয়ালস ও রিসোর্স বাটন</span>
                  </h3>
                  <div className="flex flex-wrap gap-2.5">
                    {course.materialLinks.map((m, idx) =>
                      m.locked || !m.url ? (
                        <button
                          key={m.id || idx}
                          type="button"
                          disabled
                          title="কোর্স কিনলে এই ম্যাটেরিয়াল আনলক হবে"
                          className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/60 px-3.5 py-2 text-xs font-semibold text-muted-foreground cursor-not-allowed opacity-80"
                        >
                          <Lock className="size-3.5" />
                          <span>{m.label} (লক করা)</span>
                        </button>
                      ) : (
                        <a
                          key={m.id || idx}
                          href={m.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/10 hover:bg-primary/15 px-3.5 py-2 text-xs font-bold text-primary transition-colors"
                        >
                          <ExternalLink className="size-3.5" />
                          <span>{m.label}</span>
                        </a>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <h2 className="font-heading font-bold text-xl sm:text-2xl text-foreground">
                  কোর্স সিলেবাস ও ক্লাস তালিকা
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  ফ্রি ক্লাসগুলো সরাসরি ক্লিক করে এখনই উপভোগ করুন। সম্পূর্ণ কোর্সে ভর্তি হলে সকল ক্লাস ও ম্যাটেরিয়াল আনলক হবে।
                </p>
              </div>

          {/* Subject Filter Pills (When course has multiple subjects) */}
          {course.subjects && course.subjects.length > 1 && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSelectedSubject('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  selectedSubject === 'all'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                }`}
              >
                সকল বিষয় ({lessons.length})
              </button>
              {course.subjects.map((sub: any) => {
                const count = lessons.filter(
                  (l: any) =>
                    (l.subjectSlug || l.subjectName || '').toLowerCase() === sub.slug.toLowerCase()
                ).length
                return (
                  <button
                    key={sub.slug}
                    type="button"
                    onClick={() => setSelectedSubject(sub.slug)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      selectedSubject === sub.slug
                        ? 'bg-primary text-primary-foreground shadow-2xs'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    {sub.name} ({count})
                  </button>
                )
              })}
            </div>
          )}

          <div className="rounded-xl border border-border divide-y divide-border overflow-hidden bg-card">
            {filteredLessons.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                এই বিষয়ের অধীনে এখনও কোনো ক্লাস যুক্ত করা হয়নি।
              </div>
            ) : (
              filteredLessons.map((lesson: any, idx: number) => {
                const isFree = Boolean(lesson.isFreePreview)
                const isPlaying = activePreviewLesson?.id === lesson.id

                return (
                  <div
                    key={lesson.id || idx}
                    className={`p-4 flex items-center justify-between gap-4 transition-colors ${
                      isPlaying ? 'bg-primary/5' : 'hover:bg-muted/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`size-8 rounded-full flex items-center justify-center shrink-0 ${
                          isFree
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {isFree ? <Play className="size-3.5 fill-current ml-0.5" /> : <Lock className="size-3.5" />}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {idx + 1}. {lesson.lessonTitle}
                          </span>
                          {lesson.subjectName && course.subjects && course.subjects.length > 1 && (
                            <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-primary/5 text-primary border-primary/20">
                              {lesson.subjectName}
                            </Badge>
                          )}
                          {isFree && (
                            <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold border border-emerald-500/20">
                              ফ্রি প্রিভিউ
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-muted-foreground">
                          {lesson.moduleName && <span>{lesson.moduleName}</span>}
                          {lesson.duration && (
                          <>
                            <span>•</span>
                            <span>{lesson.duration}</span>
                          </>
                        )}
                        {(lesson.classSlideUrl || lesson.hasSlide) && (
                          isEnrolled && lesson.classSlideUrl ? (
                            <a
                              href={getDownloadUrl(lesson.classSlideUrl, lesson.classSlideName || 'Class-Slide')}
                              download={lesson.classSlideName || 'Class-Slide.pptx'}
                              className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 hover:underline font-medium"
                              title="ক্লাস স্লাইড ডাউনলোড করুন"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span>•</span>
                              <Presentation className="size-3" />
                              <span>স্লাইড</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="inline-flex items-center gap-1 text-muted-foreground/80 font-medium cursor-not-allowed opacity-75"
                              title="স্লাইড শুধুমাত্র এনরোল্ড শিক্ষার্থীদের জন্য সংরক্ষিত"
                            >
                              <span>•</span>
                              <Lock className="size-3 text-muted-foreground" />
                              <span>স্লাইড (লক করা)</span>
                            </button>
                          )
                        )}
                        {(lesson.classNoteUrl || lesson.hasNote) && (
                          isEnrolled && lesson.classNoteUrl ? (
                            <a
                              href={getDownloadUrl(lesson.classNoteUrl, lesson.classNoteName || 'Class-Note')}
                              download={lesson.classNoteName || 'Class-Note.pdf'}
                              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                              title="ক্লাস নোট ডাউনলোড করুন"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span>•</span>
                              <FileText className="size-3" />
                              <span>নোট</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="inline-flex items-center gap-1 text-muted-foreground/80 font-medium cursor-not-allowed opacity-75"
                              title="নোট শুধুমাত্র এনরোল্ড শিক্ষার্থীদের জন্য সংরক্ষিত (কোর্স কিনলে আনলক হবে)"
                            >
                              <span>•</span>
                              <Lock className="size-3 text-muted-foreground" />
                              <span>নোট (লক করা)</span>
                            </button>
                          )
                        )}
                        {(lesson.questionBankUrl || lesson.hasQuestionBank) && (
                          isEnrolled && lesson.questionBankUrl ? (
                            <a
                              href={getDownloadUrl(lesson.questionBankUrl, lesson.questionBankName || 'Question-Bank')}
                              download={lesson.questionBankName || 'Question-Bank.pdf'}
                              className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-semibold"
                              title="প্রশ্নব্যাঙ্ক ডাউনলোড করুন"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span>•</span>
                              <FileText className="size-3" />
                              <span>প্রশ্নব্যাঙ্ক Download</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="inline-flex items-center gap-1 text-muted-foreground/80 font-medium cursor-not-allowed opacity-75"
                              title="প্রশ্নব্যাঙ্ক শুধুমাত্র এনরোল্ড শিক্ষার্থীদের জন্য সংরক্ষিত"
                            >
                              <span>•</span>
                              <Lock className="size-3 text-muted-foreground" />
                              <span>প্রশ্নব্যাঙ্ক (লক করা)</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {isEnrolled || isFree ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => router.push(`/courses/${course.slug}?learn=1&lessonId=${lesson.id}`)}
                      className="shrink-0 text-xs h-7 px-3 gap-1.5 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 font-bold cursor-pointer"
                    >
                      <Play className="size-3 fill-current" />
                      <span>প্লে করুন</span>
                    </Button>
                  ) : (
                    <span className="text-[11px] text-muted-foreground shrink-0 flex items-center gap-1 font-medium bg-muted/60 px-2 py-0.5 rounded">
                      <Lock className="size-3" />
                      লক করা
                    </span>
                  )}
                </div>
              )
            }))}
          </div>
          </>
          )}
        </div>

        {/* Course Materials & Archive Section (Shown separately only when enrolled) */}
        {isEnrolled && lessons.some((l: any) => l.classSlideUrl || l.hasSlide || l.classNoteUrl || l.hasNote || /archive|আর্কাইভ/i.test(l.lessonTitle || l.title || '')) && (
          <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading font-bold text-lg sm:text-xl text-foreground flex items-center gap-2">
                <Presentation className="size-5 text-orange-500" />
                <span>ম্যাটেরিয়ালস, ক্লাস স্লাইড ও আর্কাইভ</span>
              </h2>
              <span className="text-xs font-medium text-muted-foreground">
                {lessons.filter((l: any) => l.classSlideUrl || l.hasSlide || l.classNoteUrl || l.hasNote || /archive|আর্কাইভ/i.test(l.lessonTitle || l.title || '')).length} টি রিসোর্স
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {lessons
                .filter((l: any) => l.classSlideUrl || l.hasSlide || l.classNoteUrl || l.hasNote || /archive|আর্কাইভ/i.test(l.lessonTitle || l.title || ''))
                .map((l: any, idx: number) => {
                  const title = l.lessonTitle || l.title || `রিসোর্স ${idx + 1}`
                  const isArchive = /archive|আর্কাইভ/i.test(title)
                  const slideHref = l.classSlideUrl
                    ? (l.classSlideUrl.includes('drive.google.com') || l.classSlideUrl.includes('docs.google.com')
                        ? l.classSlideUrl
                        : getDownloadUrl(l.classSlideUrl, l.classSlideName || 'Class-Slide'))
                    : null
                  const noteHref = l.classNoteUrl
                    ? (l.classNoteUrl.includes('drive.google.com') || l.classNoteUrl.includes('docs.google.com')
                        ? l.classNoteUrl
                        : getDownloadUrl(l.classNoteUrl, l.classNoteName || 'Class-Note'))
                    : null
                  return (
                    <div
                      key={l.id || idx}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-semibold text-foreground truncate">{title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {l.subjectName || l.moduleName || 'কোর্স ম্যাটেরিয়াল'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {(l.classSlideUrl || l.hasSlide) && (
                          isEnrolled && slideHref ? (
                            <a
                              href={slideHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md bg-orange-500/10 border border-orange-500/30 px-2.5 py-1 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-500/20"
                            >
                              <Presentation className="size-3.5" />
                              <span>{isArchive ? 'আর্কাইভ' : 'স্লাইড'}</span>
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                              <Lock className="size-3" />
                              <span>{isArchive ? 'আর্কাইভ' : 'স্লাইড'}</span>
                            </span>
                          )
                        )}
                        {(l.classNoteUrl || l.hasNote) && (
                          isEnrolled && noteHref ? (
                            <a
                              href={noteHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md bg-blue-500/10 border border-blue-500/30 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-500/20"
                            >
                              <FileText className="size-3.5" />
                              <span>নোট</span>
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[11px] font-medium text-muted-foreground">
                              <Lock className="size-3" />
                              <span>নোট</span>
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  )
                })}
            </div>
          </div>
        )}

        {/* Student Reviews & 5-Star Ratings Section */}
        <CourseReviewsSection
          courseSlug={course.slug}
          courseTitle={course.title}
          isEnrolled={isEnrolled}
        />
      </div>
    </div>
  )
}
