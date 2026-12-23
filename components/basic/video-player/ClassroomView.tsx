'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import CourseVideoPlayer from '@/components/basic/video/CourseVideoPlayer'
import {
  Play,
  BookOpen,
  ShieldCheck,
  Clock,
  ArrowLeft,
  CheckCircle2,
  Lock,
  Download,
  FileText,
  Presentation,
  ExternalLink,
  Eye,
  Flag,
  HelpCircle,
  MoreVertical,
} from 'lucide-react'
import Link from 'next/link'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { LessonCommentsSection } from './LessonCommentsSection'
import LessonReportModal from './LessonReportModal'
import { getDownloadUrl } from '@/payload/utils/download'
import {
  ClassMaterialPreviewDialog,
  type PreviewableMaterial,
} from './ClassMaterialPreviewDialog'

export interface QuranVerseData {
  surah: string
  arabic?: string
  bangla: string
}

export interface ClassroomClassItem {
  id: string
  title: string
  subjectSlug: string
  subjectName?: string | null
  moduleName?: string | null
  order?: number | null
  duration?: string | null
  isFreePreview?: boolean | null
  videoSource?: string | null
  videoHash?: string | null
  classSlideUrl?: string | null
  classNoteUrl?: string | null
  questionBankUrl?: string | null
  classSlideName?: string | null
  classNoteName?: string | null
  questionBankName?: string | null
  hasSlide?: boolean
  hasNote?: boolean
  isEnrolled?: boolean
  quranVerse?: QuranVerseData | null
}

export interface ClassroomSubjectItem {
  name: string
  slug: string
  description?: string | null
}

export interface ClassroomCourseItem {
  id: string
  title: string
  slug?: string | null
  description?: string | null
  subjects?: ClassroomSubjectItem[] | null
  classes?: ClassroomClassItem[] | null
}

interface ClassroomViewProps {
  course: ClassroomCourseItem
  initialClasses: ClassroomClassItem[]
  initialCompletedLessons?: string[]
}

export default function ClassroomView({
  course,
  initialClasses,
  initialCompletedLessons = [],
}: ClassroomViewProps) {
  const [classes] = useState<ClassroomClassItem[]>(initialClasses)
  // Default to the first playable class (either first enrolled or first free preview with videoHash)
  const defaultClass = classes.find((c) => c.videoHash || c.isFreePreview) || classes[0]

  const [activeClassId, setActiveClassId] = useState<string>(defaultClass?.id || '')
  const [activeVideoHash, setActiveVideoHash] = useState<string | undefined>(
    defaultClass?.videoHash || undefined
  )
  const [selectedSubject, setSelectedSubject] = useState<string>('all')
  const [fetchingToken, setFetchingToken] = useState<boolean>(false)
  const [accessError, setAccessError] = useState<string | null>(null)
  const [completedLessonIds, setCompletedLessonIds] = useState<Set<string>>(
    () => new Set(initialCompletedLessons)
  )
  const [mobileCurriculumOpen, setMobileCurriculumOpen] = useState(false)
  const searchParams = useSearchParams()
  const requestedLessonId = searchParams?.get('lessonId')

  // Auto-select requested lesson from URL query if provided
  useEffect(() => {
    if (requestedLessonId) {
      const target = classes.find((c) => c.id === requestedLessonId)
      if (target) {
        handleSelectClass(target)
      }
    }
  }, [requestedLessonId, classes])

  // Load saved progress from server on mount
  useEffect(() => {
    if (!course?.slug) return
    let isMounted = true

    fetch(`/api/courses/${course.slug}/progress`)
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data.success && Array.isArray(data.completedLessons)) {
          setCompletedLessonIds(new Set(data.completedLessons))
        }
      })
      .catch((err) => {
        console.warn('Could not sync course progress:', err)
      })

  return () => {
      isMounted = false
    }
  }, [course?.slug])

  // Quran Verse popup modal state
  const [verseModalOpen, setVerseModalOpen] = useState(false)
  const [activeVerse, setActiveVerse] = useState<QuranVerseData | null>(null)

  // Lesson Report modal state
  const [reportModalOpen, setReportModalOpen] = useState(false)
  const [previewMaterial, setPreviewMaterial] = useState<PreviewableMaterial | null>(null)

  const buildQuestionBankHref = (cls: ClassroomClassItem | undefined) => {
    const sp = new URLSearchParams({ tab: 'chapter' })
    if (cls?.subjectSlug) sp.set('subject', cls.subjectSlug)
    const chSource = `${cls?.moduleName || ''} ${cls?.title || ''}`
    const enDigits = chSource.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
    const chMatch = enDigits.match(/(?:অধ্যায়|অধ্যায়|chapter|ch\.?)\s*[-:ঃ.]*\s*(\d{1,2})/i)
    if (chMatch) sp.set('chapter', chMatch[1])
    return `/dashboard/exams?${sp.toString()}`
  }

  // Automatically check verse for current default lesson on initial load
  useEffect(() => {
    if (defaultClass?.quranVerse) {
      const storageKey = `utm_verse_dismissed_${defaultClass.id}`
      const dismissed = typeof window !== 'undefined' ? sessionStorage.getItem(storageKey) : null
      if (!dismissed) {
        setActiveVerse(defaultClass.quranVerse)
        setVerseModalOpen(true)
      }
    }
  }, [defaultClass?.id])

  const handleDismissVerse = () => {
    if (activeVerse && activeClassId) {
      try {
        sessionStorage.setItem(`utm_verse_dismissed_${activeClassId}`, 'true')
      } catch {}
    }
    setVerseModalOpen(false)
  }

  // Filter classes by subject
  const filteredClasses =
    selectedSubject === 'all'
      ? classes
      : classes.filter(
          (c) => c.subjectSlug.toLowerCase() === selectedSubject.toLowerCase()
        )

  const currentClass = classes.find((c) => c.id === activeClassId) || defaultClass

  // Progress percentage
  const completionPercent =
    classes.length > 0 ? Math.round((completedLessonIds.size / classes.length) * 100) : 0

  const toggleLessonComplete = async (e: React.MouseEvent, lessonId: string) => {
    e.stopPropagation()
    const isCompleted = completedLessonIds.has(lessonId)
    const newSet = new Set(completedLessonIds)

    if (isCompleted) {
      newSet.delete(lessonId)
    } else {
      newSet.add(lessonId)
    }

    setCompletedLessonIds(newSet)

    if (course?.slug) {
      try {
        await fetch(`/api/courses/${course.slug}/progress`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lessonId,
            completed: !isCompleted,
          }),
        })
      } catch (err) {
        console.error('Failed to update lesson progress on server:', err)
      }
    }
  }

  // Auto-mark completed and auto-advance to next class when current video ends
  const handleLessonEnded = () => {
    if (currentClass?.id && !completedLessonIds.has(currentClass.id)) {
      const newSet = new Set(completedLessonIds)
      newSet.add(currentClass.id)
      setCompletedLessonIds(newSet)

      if (course?.slug) {
        fetch(`/api/courses/${course.slug}/progress`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lessonId: currentClass.id,
            completed: true,
          }),
        }).catch(() => {})
      }
    }

    // Advance to next class if available
    const currentIndex = classes.findIndex((c) => c.id === activeClassId)
    if (currentIndex !== -1 && currentIndex + 1 < classes.length) {
      const nextClass = classes[currentIndex + 1]
      handleSelectClass(nextClass)
    }
  }

  const handleSelectClass = async (cls: ClassroomClassItem) => {
    if (cls.id === activeClassId) return

    setActiveClassId(cls.id)
    setAccessError(null)

    // Check Quran verse modal on class change
    if (cls.quranVerse) {
      const storageKey = `utm_verse_dismissed_${cls.id}`
      const dismissed = typeof window !== 'undefined' ? sessionStorage.getItem(storageKey) : null
      if (!dismissed) {
        setActiveVerse(cls.quranVerse)
        setVerseModalOpen(true)
      }
    }

    // If video hash is directly embedded
    if (cls.videoHash) {
      setActiveVideoHash(cls.videoHash)
      return
    }

    // Otherwise fetch dynamic encrypted token
    if (course.slug) {
      setFetchingToken(true)
      setActiveVideoHash(undefined)

      try {
        const res = await fetch(`/api/courses/${course.slug}/lessons/${cls.id}/access`)
        const data = await res.json()

        if (data.success && data.token) {
          setActiveVideoHash(data.token)
        } else {
          setAccessError(data.error || 'Access denied.')
          setActiveVideoHash(undefined)
        }
      } catch {
        setAccessError('ভিডিও লোড করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।')
      } finally {
        setFetchingToken(false)
      }
    }
  }

  const renderCurriculumItems = (isMobileSheet = false) => {
    if (filteredClasses.length === 0) {
  return (
        <div className="p-6 text-center text-xs text-muted-foreground">
          এই বিষয়ের অধীনে এখনও কোনো ক্লাস পাওয়া যায়নি।
        </div>
      )
    }

    return filteredClasses.map((cls, idx) => {
      const isActive = cls.id === activeClassId
      const isCompleted = completedLessonIds.has(cls.id)
      const isPlayable = Boolean(cls.videoHash || cls.videoSource || cls.isFreePreview)
      const isLocked = !isPlayable

  return (
        <div
          key={cls.id || idx}
          onClick={() => {
            handleSelectClass(cls)
            if (isMobileSheet) {
              setMobileCurriculumOpen(false)
            }
          }}
            className={`group relative flex items-start gap-3 rounded-xl p-3 text-left transition-all cursor-pointer ${
            isActive
              ? 'bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/45 text-foreground shadow-xs'
              : isLocked
              ? 'bg-slate-100/70 dark:bg-[#131c2b]/60 border border-border/50 text-muted-foreground hover:bg-slate-100 dark:hover:bg-[#162032]'
              : 'bg-white dark:bg-[#111927] border border-border/70 text-foreground hover:bg-slate-50 dark:hover:bg-[#162032] hover:border-emerald-500/35'
          }`}
        >
          {/* Play / Lock Icon */}
          <div
            className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full transition-colors ${
              isActive
                ? 'bg-emerald-600 text-white shadow-xs'
                : isLocked
                ? 'bg-muted/60 text-muted-foreground'
                : 'bg-sky-500/10 text-sky-600 dark:text-sky-400 group-hover:bg-emerald-500/15 group-hover:text-emerald-600'
            }`}
          >
            {isLocked ? (
              <Lock className="size-3.5" />
            ) : isActive ? (
              <Play className="size-3.5 fill-current" />
            ) : (
              <Play className="size-3.5 fill-current ml-0.5" />
            )}
          </div>

          {/* Title & Metadata */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`text-xs font-semibold truncate leading-snug ${
                  isCompleted
                    ? 'line-through text-muted-foreground'
                    : isLocked
                    ? 'text-muted-foreground'
                    : 'text-foreground'
                }`}
              >
                {cls.title}
              </span>
              {isLocked && (
                <span className="text-[10px] text-muted-foreground/80 font-medium shrink-0 flex items-center gap-0.5">
                  <Lock className="size-2.5" /> লক
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground/80">
                {cls.subjectName || cls.subjectSlug}
              </span>
              {cls.moduleName && (
                <>
                  <span>•</span>
                  <span>{cls.moduleName}</span>
                </>
              )}
              {cls.duration && (
                <>
                  <span>•</span>
                  <span>{cls.duration}</span>
                </>
              )}
              {cls.isFreePreview && (
                <>
                  <span>•</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">Free</span>
                </>
              )}
              {cls.quranVerse && (
                <>
                  <span>•</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-0.5">
                    <BookOpen className="size-2.5" /> বাণী
                  </span>
                </>
              )}
              {(cls.classSlideUrl || cls.classNoteUrl || cls.hasSlide || cls.hasNote) && (
                <div
                  className="flex items-center gap-1.5 mt-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {cls.classSlideUrl ? (
                    <a
                      href={getDownloadUrl(cls.classSlideUrl, cls.classSlideName || 'Class-Slide')}
                      download={cls.classSlideName || 'Class-Slide.pptx'}
                      className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400 hover:bg-orange-500/20 font-medium transition-colors"
                      title="স্লাইড ডাউনলোড করুন"
                    >
                      <Presentation className="size-2.5" /> স্লাইড
                    </a>
                  ) : cls.hasSlide ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground/75 font-medium cursor-not-allowed opacity-75"
                      title="স্লাইড শুধুমাত্র এনরোল্ড শিক্ষার্থীদের জন্য সংরক্ষিত"
                    >
                      <Lock className="size-2.5" /> স্লাইড (লক)
                    </button>
                  ) : null}

                  {cls.classNoteUrl ? (
                    <a
                      href={getDownloadUrl(cls.classNoteUrl, cls.classNoteName || 'Class-Note')}
                      download={cls.classNoteName || 'Class-Note.pdf'}
                      className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 font-medium transition-colors"
                      title="নোট ডাউনলোড করুন"
                    >
                      <FileText className="size-2.5" /> নোট
                    </a>
                  ) : cls.hasNote ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground/75 font-medium cursor-not-allowed opacity-75"
                      title="নোট শুধুমাত্র এনরোল্ড শিক্ষার্থীদের জন্য সংরক্ষিত (কোর্স কিনলে আনলক হবে)"
                    >
                      <Lock className="size-2.5" /> নোট (লক)
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          {/* Complete Checkbox Toggle */}
          <button
            type="button"
            onClick={(e) => toggleLessonComplete(e, cls.id)}
            title={isCompleted ? 'সম্পন্ন (আনমার্ক করতে ক্লিক করুন)' : 'সম্পন্ন হিসেবে মার্ক করুন'}
            className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md transition-all cursor-pointer ${
              isCompleted
                ? 'bg-primary/20 text-primary hover:bg-primary/30'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted'
            }`}
          >
            <CheckCircle2
              className={`size-4 ${isCompleted ? 'fill-primary/20 text-primary' : ''}`}
            />
          </button>

          {/* Clean Static Active Indicator (NO blinking animation) */}
          {isActive && (
            <span className="flex size-2 rounded-full bg-primary self-center shrink-0 ring-2 ring-primary/20" />
          )}
        </div>
      )
    })
  }

  const materialItems = classes.filter((c) =>
    Boolean(c.classSlideUrl || c.classNoteUrl || /archive|আর্কাইভ/i.test(c.title))
  )

  const getMaterialLink = (url: string, fallbackName: string) => {
    if (url.includes('drive.google.com') || url.includes('docs.google.com')) {
      return { href: url, external: true }
    }
    return { href: getDownloadUrl(url, fallbackName), external: false }
  }

  return (
    <div className="w-full min-h-screen bg-slate-50/75 dark:bg-[#0b111a] text-foreground pb-12 overflow-x-hidden">
      {/* Top Breadcrumb & Actions Bar */}
      <div className="border-b border-border/70 bg-white/90 dark:bg-[#111927]/90 backdrop-blur-md px-3 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
              <BookOpen className="size-4.5" />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">অনলাইন ক্লাসরুম</span>
              <h1 className="truncate text-sm sm:text-base font-bold text-foreground">
                {course.title || 'Course Classroom'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {course.slug && (
              <Button asChild variant="outline" size="sm" className="h-8 text-xs border-emerald-500/30 hover:bg-emerald-500/10">
                <Link href={`/dashboard/course/${course.slug}`}>
                  <ArrowLeft className="size-3.5 mr-1" />
                  <span className="hidden sm:inline">ওয়েটরুমে ফিরুন</span>
                  <span className="sm:hidden">ওয়েটরুম</span>
                </Link>
              </Button>
            )}

            {/* Mobile-only 3-dot class switcher button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMobileCurriculumOpen(true)}
              className="lg:hidden h-8 px-2 text-xs font-medium gap-1 text-foreground"
              aria-label="কোর্স পাঠ্যক্রম ও ক্লাস পরিবর্তন"
              title="কোর্স পাঠ্যক্রম ও ক্লাস পরিবর্তন"
            >
              <MoreVertical className="size-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 lg:py-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left Column: Player & Active Lesson Info (8 Cols on Desktop) */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            {/* Sticky Player Container */}
            <div className="sticky top-0 z-20 -mx-3 sm:mx-0 sm:static sm:z-auto bg-background/90 sm:bg-transparent backdrop-blur-sm sm:backdrop-blur-none p-1 sm:p-0">
              <div className="rounded-xl border border-border bg-black overflow-hidden shadow-lg">
                {fetchingToken ? (
                  <div className="aspect-video flex w-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground">
                    <div className="size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
                    <span className="text-xs font-medium tracking-wide">যাচাই করা হচ্ছে...</span>
                  </div>
                ) : accessError ? (
                  <div className="aspect-video flex w-full flex-col items-center justify-center gap-2 bg-card p-6 text-center border border-border">
                    <ShieldCheck className="size-8 text-destructive" />
                    <span className="text-sm font-semibold text-destructive">{accessError}</span>
                    <span className="text-xs text-muted-foreground">কোর্সের সম্পূর্ণ অ্যাক্সেস পেতে এনরোল করুন।</span>
                  </div>
                ) : (
                  <CourseVideoPlayer
                    key={activeVideoHash || activeClassId}
                    videoHash={activeVideoHash}
                    onEnded={handleLessonEnded}
                  />
                )}
              </div>
            </div>

            {/* Mobile View (< lg): Vertical Layout with Tabs [ডেসক্রিপশন | ম্যাটেরিয়ালস | কমেন্ট] */}
            <div className="lg:hidden flex flex-col gap-3">
              <Tabs defaultValue="description" className="w-full">
                <TabsList className="w-full grid grid-cols-3 h-auto p-1 bg-muted/80 rounded-xl">
                  <TabsTrigger value="description" className="text-xs font-semibold rounded-lg">
                    ডেসক্রিপশন
                  </TabsTrigger>
                  <TabsTrigger value="materials" className="text-xs font-semibold rounded-lg">
                    ম্যাটেরিয়ালস ({materialItems.length})
                  </TabsTrigger>
                  <TabsTrigger value="comments" className="text-xs font-semibold rounded-lg">
                    কমেন্ট
                  </TabsTrigger>
                </TabsList>

                {/* Tab 1: ডেসক্রিপশন */}
                <TabsContent value="description" className="mt-3 flex flex-col gap-3">
                  <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
                    {/* Lesson Meta Badges & Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-3">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary border border-primary/20 tracking-wide">
                          {currentClass?.subjectName || currentClass?.subjectSlug || 'General'}
                        </span>
                        {currentClass?.isFreePreview && (
                          <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            ফ্রি প্রিভিউ
                          </span>
                        )}
                        {currentClass?.quranVerse && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveVerse(currentClass.quranVerse!)
                              setVerseModalOpen(true)
                            }}
                            className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            title="অনুপ্রেরণামূলক কুরআনের আয়াত দেখুন"
                          >
                            <BookOpen className="size-3 text-emerald-600 dark:text-emerald-400" />
                            <span>কুরআনের বাণী</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {currentClass?.id && (
                          <Button
                            type="button"
                            size="sm"
                            variant={completedLessonIds.has(currentClass.id) ? 'default' : 'outline'}
                            onClick={(e) => toggleLessonComplete(e, currentClass.id)}
                            className={`h-7 text-xs font-semibold gap-1.5 transition-all ${
                              completedLessonIds.has(currentClass.id)
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-2xs'
                                : 'border-border text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <CheckCircle2
                              className={`size-3.5 ${completedLessonIds.has(currentClass.id) ? 'text-white' : 'text-muted-foreground'}`}
                            />
                            <span>{completedLessonIds.has(currentClass.id) ? 'সম্পন্ন' : 'মার্ক অ্যাজ কমপ্লিট'}</span>
                          </Button>
                        )}
                        {currentClass?.duration && (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground mr-1">
                            <Clock className="size-3.5" /> {currentClass.duration}
                          </span>
                        )}
                        {currentClass?.id && (
                          <button
                            type="button"
                            onClick={() => setReportModalOpen(true)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-all cursor-pointer"
                            title="এই লেকচারে কোনো সমস্যা থাকলে রিপোর্ট করুন"
                          >
                            <Flag className="size-3" />
                            <span>রিপোর্ট</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <h2 className="text-base sm:text-lg font-bold text-foreground">
                      {currentClass?.title || 'ক্লাসরুম লেকচার প্লেয়ার'}
                    </h2>
                    <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                      {course.description || 'ক্লাসরুমে স্বাগতম। সম্পূর্ণ লেকচারটি মনোযোগ সহকারে দেখুন।'}
                    </p>

                    {/* Progress tracking on mobile */}
                    <div className="mt-3 pt-3 border-t border-border">
                      <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                        <span className="flex items-center gap-1 text-foreground font-medium">
                          <CheckCircle2 className="size-3 text-primary" /> কোর্সের অগ্রগতি
                        </span>
                        <span className="font-semibold text-primary">
                          {completedLessonIds.size}/{classes.length} ({completionPercent}%)
                        </span>
                      </div>
                      <Progress value={completionPercent} className="h-1.5 bg-muted" />
                    </div>

                    {/* Lecture Resources + Always-On প্রশ্নব্যাঙ্ক Button (Mobile) */}
                    <div className="mt-3 pt-3 border-t border-border flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-foreground flex items-center gap-1.5 mr-1">
                        <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
                        লেকচার রিসোর্স:
                      </span>
                      {currentClass?.classSlideUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setPreviewMaterial({
                              title: `${currentClass.title} — ক্লাস স্লাইড`,
                              url: currentClass.classSlideUrl!,
                              fileName: currentClass.classSlideName || 'Class-Slide',
                            })
                          }
                          className="min-h-9 text-xs font-medium gap-1.5 border-orange-500/30 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10"
                        >
                          <Presentation className="size-3.5 text-orange-500" aria-hidden="true" />
                          <span>স্লাইড</span>
                          <Eye className="size-3 opacity-75" aria-hidden="true" />
                        </Button>
                      )}
                      {currentClass?.classNoteUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setPreviewMaterial({
                              title: `${currentClass.title} — ক্লাস নোট`,
                              url: currentClass.classNoteUrl!,
                              fileName: currentClass.classNoteName || 'Class-Note',
                            })
                          }
                          className="min-h-9 text-xs font-medium gap-1.5 border-blue-500/30 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
                        >
                          <FileText className="size-3.5 text-blue-500" aria-hidden="true" />
                          <span>নোট</span>
                          <Eye className="size-3 opacity-75" aria-hidden="true" />
                        </Button>
                      )}
                      {currentClass?.questionBankUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setPreviewMaterial({
                              title: `${currentClass.title} — প্রশ্নব্যাঙ্ক PDF`,
                              url: currentClass.questionBankUrl!,
                              fileName: currentClass.questionBankName || 'Question-Bank.pdf',
                            })
                          }
                          className="min-h-9 text-xs font-medium gap-1.5 border-emerald-500/35 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                        >
                          <FileText className="size-3.5" aria-hidden="true" />
                          <span>প্রশ্নব্যাঙ্ক PDF</span>
                          <Eye className="size-3 opacity-75" aria-hidden="true" />
                        </Button>
                      )}
                      <Button
                        asChild
                        size="sm"
                        className="min-h-9 text-xs font-semibold gap-1.5"
                      >
                        <Link href={buildQuestionBankHref(currentClass)}>
                          <HelpCircle className="size-3.5" aria-hidden="true" />
                          <span>প্রশ্নব্যাঙ্ক</span>
                        </Link>
                      </Button>
                    </div>
                  </div>
                </TabsContent>

                {/* Tab 2: ম্যাটেরিয়ালস */}
                <TabsContent value="materials" className="mt-3">
                  <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <Presentation className="size-3.5 text-orange-500" />
                        ক্লাস স্লাইড, নোট ও আর্কাইভ ম্যাটেরিয়ালস
                      </h3>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {materialItems.length}টি
                      </span>
                    </div>
                    {materialItems.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-4 text-center">
                        এই কোর্সে এখনো কোনো ড্রাইভ স্লাইড বা আর্কাইভ ম্যাটেরিয়াল যুক্ত করা হয়নি।
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                        {materialItems.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 p-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-foreground truncate">{m.title}</p>
                              <p className="text-[10px] text-muted-foreground truncate">
                                {m.subjectName || 'সাধারণ'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {m.classSlideUrl && (() => {
                                const link = getMaterialLink(m.classSlideUrl, m.classSlideName || 'Slide')
                                return (
                                  <a
                                    href={link.href}
                                    target={link.external ? '_blank' : undefined}
                                    rel={link.external ? 'noopener noreferrer' : undefined}
                                    className="inline-flex items-center gap-1 rounded-md bg-orange-500/10 border border-orange-500/30 px-2 py-1 text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-500/20"
                                  >
                                    <ExternalLink className="size-3" />
                                    <span>{/archive|আর্কাইভ/i.test(m.title) ? 'আর্কাইভ' : 'স্লাইড'}</span>
                                  </a>
                                )
                              })()}
                              {m.classNoteUrl && (() => {
                                const link = getMaterialLink(m.classNoteUrl, m.classNoteName || 'Note')
                                return (
                                  <a
                                    href={link.href}
                                    target={link.external ? '_blank' : undefined}
                                    rel={link.external ? 'noopener noreferrer' : undefined}
                                    className="inline-flex items-center gap-1 rounded-md bg-blue-500/10 border border-blue-500/30 px-2 py-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-500/20"
                                  >
                                    <FileText className="size-3" />
                                    <span>নোট</span>
                                  </a>
                                )
                              })()}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </TabsContent>

                {/* Tab 3: কমেন্ট */}
                <TabsContent value="comments" className="mt-3">
                  {currentClass?.id && (
                    <LessonCommentsSection
                      courseSlug={course.slug || ''}
                      lessonId={currentClass.id}
                      lessonTitle={currentClass.title}
                    />
                  )}
                </TabsContent>
              </Tabs>
            </div>

            {/* Desktop Only: Current Lesson Title & Description (Hidden on mobile) */}
            <div className="hidden lg:flex lg:flex-col rounded-xl border border-border bg-card p-4 sm:p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-3">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary border border-primary/20 tracking-wide">
                    {currentClass?.subjectName || currentClass?.subjectSlug || 'General'}
                  </span>
                  {currentClass?.isFreePreview && (
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      ফ্রি প্রিভিউ
                    </span>
                  )}
                  {currentClass?.quranVerse && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveVerse(currentClass.quranVerse!)
                        setVerseModalOpen(true)
                      }}
                      className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      title="অনুপ্রেরণামূলক কুরআনের আয়াত দেখুন"
                    >
                      <BookOpen className="size-3 text-emerald-600 dark:text-emerald-400" />
                      <span>কুরআনের বাণী</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {currentClass?.id && (
                    <Button
                      type="button"
                      size="sm"
                      variant={completedLessonIds.has(currentClass.id) ? 'default' : 'outline'}
                      onClick={(e) => toggleLessonComplete(e, currentClass.id)}
                      className={`h-7 text-xs font-semibold gap-1.5 transition-all ${
                        completedLessonIds.has(currentClass.id)
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-2xs'
                          : 'border-border text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <CheckCircle2
                        className={`size-3.5 ${completedLessonIds.has(currentClass.id) ? 'text-white' : 'text-muted-foreground'}`}
                      />
                      <span>{completedLessonIds.has(currentClass.id) ? 'সম্পন্ন' : 'মার্ক অ্যাজ কমপ্লিট'}</span>
                    </Button>
                  )}
                  {currentClass?.duration && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground mr-1">
                      <Clock className="size-3.5" /> {currentClass.duration}
                    </span>
                  )}
                  {currentClass?.id && (
                    <button
                      type="button"
                      onClick={() => setReportModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-all cursor-pointer"
                      title="এই লেকচারে কোনো সমস্যা থাকলে রিপোর্ট করুন"
                    >
                      <Flag className="size-3" />
                      <span>রিপোর্ট</span>
                    </button>
                  )}
                </div>
              </div>

              <h2 className="text-lg sm:text-xl font-bold text-foreground">
                {currentClass?.title || 'ক্লাসরুম লেকচার প্লেয়ার'}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                {course.description || 'ক্লাসরুমে স্বাগতম। সম্পূর্ণ লেকচারটি মনোযোগ সহকারে দেখুন।'}
              </p>

              {/* Lecture Resources: Slide, Note (with Inline Previewer) + Always-On প্রশ্নব্যাঙ্ক Button */}
              <div className="mt-4 pt-3 border-t border-border flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5 mr-1">
                  <BookOpen className="size-3.5 text-primary" aria-hidden="true" />
                  লেকচার রিসোর্স:
                </span>
                {currentClass?.classSlideUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setPreviewMaterial({
                        title: `${currentClass.title} — ক্লাস স্লাইড`,
                        url: currentClass.classSlideUrl!,
                        fileName: currentClass.classSlideName || 'Class-Slide',
                      })
                    }
                    className="min-h-9 text-xs font-medium gap-1.5 border-orange-500/30 text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 hover:border-orange-500/50"
                  >
                    <Presentation className="size-3.5 text-orange-500" aria-hidden="true" />
                    <span>ক্লাস স্লাইড</span>
                    <Eye className="size-3 ml-0.5 opacity-75" aria-hidden="true" />
                  </Button>
                )}
                {currentClass?.classNoteUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setPreviewMaterial({
                        title: `${currentClass.title} — ক্লাস নোট`,
                        url: currentClass.classNoteUrl!,
                        fileName: currentClass.classNoteName || 'Class-Note',
                      })
                    }
                    className="min-h-9 text-xs font-medium gap-1.5 border-blue-500/30 text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 hover:border-blue-500/50"
                  >
                    <FileText className="size-3.5 text-blue-500" aria-hidden="true" />
                    <span>ক্লাস নোট</span>
                    <Eye className="size-3 ml-0.5 opacity-75" aria-hidden="true" />
                  </Button>
                )}
                {currentClass?.questionBankUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setPreviewMaterial({
                        title: `${currentClass.title} — প্রশ্নব্যাঙ্ক PDF`,
                        url: currentClass.questionBankUrl!,
                        fileName: currentClass.questionBankName || 'Question-Bank.pdf',
                      })
                    }
                    className="min-h-9 text-xs font-medium gap-1.5 border-emerald-500/35 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                  >
                    <FileText className="size-3.5" aria-hidden="true" />
                    <span>প্রশ্নব্যাঙ্ক PDF</span>
                    <Eye className="size-3 ml-0.5 opacity-75" aria-hidden="true" />
                  </Button>
                )}
                <Button
                  asChild
                  size="sm"
                  className="min-h-9 text-xs font-semibold gap-1.5"
                >
                  <Link href={buildQuestionBankHref(currentClass)}>
                    <HelpCircle className="size-3.5" aria-hidden="true" />
                    <span>প্রশ্নব্যাঙ্ক</span>
                  </Link>
                </Button>
              </div>
              <ClassMaterialPreviewDialog
                material={previewMaterial}
                onClose={() => setPreviewMaterial(null)}
              />
            </div>

            {/* Desktop Only: Course Materials & Archive Section */}
            {materialItems.length > 0 && (
              <div className="hidden lg:block rounded-xl border border-border bg-card p-4 sm:p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-border pb-2.5">
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Presentation className="size-4 text-orange-500" />
                    <span>কোর্স ম্যাটেরিয়ালস, স্লাইড ও আর্কাইভ</span>
                  </h3>
                  <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                    {materialItems.length} টি রিসোর্স
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {materialItems.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 p-2.5 hover:border-primary/40 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-foreground truncate">{m.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {m.subjectName || 'সাধারণ'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {m.classSlideUrl && (() => {
                          const link = getMaterialLink(m.classSlideUrl, m.classSlideName || 'Slide')
                          return (
                            <a
                              href={link.href}
                              target={link.external ? '_blank' : undefined}
                              rel={link.external ? 'noopener noreferrer' : undefined}
                              className="inline-flex items-center gap-1 rounded-md bg-orange-500/10 border border-orange-500/30 px-2.5 py-1 text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-500/20"
                            >
                              <ExternalLink className="size-3" />
                              <span>{/archive|আর্কাইভ/i.test(m.title) ? 'আর্কাইভ' : 'স্লাইড'}</span>
                            </a>
                          )
                        })()}
                        {m.classNoteUrl && (() => {
                          const link = getMaterialLink(m.classNoteUrl, m.classNoteName || 'Note')
                          return (
                            <a
                              href={link.href}
                              target={link.external ? '_blank' : undefined}
                              rel={link.external ? 'noopener noreferrer' : undefined}
                              className="inline-flex items-center gap-1 rounded-md bg-blue-500/10 border border-blue-500/30 px-2.5 py-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-500/20"
                            >
                              <FileText className="size-3" />
                              <span>নোট</span>
                            </a>
                          )
                        })()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Desktop Only: Lesson Comments & Discussion Section */}
            {currentClass?.id && (
              <div className="hidden lg:block">
                <LessonCommentsSection
                  courseSlug={course.slug || ''}
                  lessonId={currentClass.id}
                  lessonTitle={currentClass.title}
                />
              </div>
            )}
          </div>

          {/* Right Column: Curriculum / Subject Navigation (4 Cols on Desktop) */}
          <div className="hidden lg:flex lg:col-span-4 flex-col gap-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col">
              <div className="flex items-center justify-between border-b border-border pb-3 mb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="size-4 text-primary" />
                  <h3 className="font-semibold text-sm sm:text-base text-foreground">
                    কোর্স পাঠ্যক্রম
                  </h3>
                </div>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground font-medium">
                  {classes.length} টি ক্লাস
                </span>
              </div>

              {/* Progress Tracking Bar */}
              <div className="mb-3 rounded-lg bg-muted/50 border border-border p-2.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <CheckCircle2 className="size-3.5 text-primary" /> কোর্সের অগ্রগতি
                  </span>
                  <span className="font-semibold text-primary">
                    {completedLessonIds.size}/{classes.length} ({completionPercent}%)
                  </span>
                </div>
                <Progress value={completionPercent} className="h-1.5 bg-muted" />
              </div>

              {/* Subject Tabs Filter (Desktop) */}
              {course.subjects && course.subjects.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedSubject('all')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      selectedSubject === 'all'
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    সকল ({classes.length})
                  </button>
                  {course.subjects.map((sub) => {
                    const count = classes.filter(
                      (c) => c.subjectSlug.toLowerCase() === sub.slug.toLowerCase()
                    ).length

  return (
                      <button
                        key={sub.slug}
                        type="button"
                        onClick={() => setSelectedSubject(sub.slug)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          selectedSubject === sub.slug
                            ? 'bg-primary text-primary-foreground font-semibold'
                            : 'bg-muted text-muted-foreground hover:bg-muted/80'
                        }`}
                      >
                        {sub.name} ({count})
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Class List (Desktop) */}
              <div className="flex flex-col gap-2 max-h-[520px] overflow-y-auto pr-1">
                {renderCurriculumItems(false)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Class Switcher Bottom Sheet */}
      <Sheet open={mobileCurriculumOpen} onOpenChange={setMobileCurriculumOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] rounded-t-2xl p-4 sm:p-6 flex flex-col bg-card">
          <SheetHeader className="pb-2 border-b border-border">
            <SheetTitle className="text-base font-bold text-foreground flex items-center gap-2">
              <BookOpen className="size-4 text-primary" />
              <span>কোর্স পাঠ্যক্রম ({classes.length} টি ক্লাস)</span>
            </SheetTitle>
            <div className="mt-2 rounded-lg bg-muted/50 border border-border p-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span className="flex items-center gap-1 text-foreground font-medium">
                  <CheckCircle2 className="size-3 text-primary" /> কোর্সের অগ্রগতি
                </span>
                <span className="font-semibold text-primary">
                  {completedLessonIds.size}/{classes.length} ({completionPercent}%)
                </span>
              </div>
              <Progress value={completionPercent} className="h-1.5 bg-muted" />
            </div>
          </SheetHeader>

          {/* Subject Pills Filter (Mobile Sheet) */}
          {course.subjects && course.subjects.length > 0 && (
            <div className="flex flex-wrap gap-1.5 py-2 border-b border-border">
              <button
                type="button"
                onClick={() => setSelectedSubject('all')}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  selectedSubject === 'all'
                    ? 'bg-primary text-primary-foreground font-semibold'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                }`}
              >
                সকল ({classes.length})
              </button>
              {course.subjects.map((sub) => {
                const count = classes.filter(
                  (c) => c.subjectSlug.toLowerCase() === sub.slug.toLowerCase()
                ).length

  return (
                  <button
                    key={sub.slug}
                    type="button"
                    onClick={() => setSelectedSubject(sub.slug)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      selectedSubject === sub.slug
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    {sub.name} ({count})
                  </button>
                )
              })}
            </div>
          )}

          {/* Scrollable Class List */}
          <div className="flex-1 overflow-y-auto space-y-2 py-2 pr-1">
            {renderCurriculumItems(true)}
          </div>
        </SheetContent>
      </Sheet>

      {/* Motivational Quranic Verse Popup Dialog */}
      <Dialog
        open={verseModalOpen}
        onOpenChange={(open) => {
          if (!open) handleDismissVerse()
          else setVerseModalOpen(true)
        }}
      >
        <DialogContent
          showCloseButton={true}
          className="max-w-md p-6 sm:p-7 rounded-2xl bg-card border-border shadow-2xl backdrop-blur-md"
        >
          <DialogHeader className="text-center space-y-2">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 mb-1">
              <BookOpen className="size-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="inline-flex items-center justify-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-widest">
              অনুপ্রেরণামূলক কুরআনের বাণী
            </div>
            <DialogTitle className="text-base font-bold text-foreground">
              {activeVerse?.surah}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 my-2 text-center">
            {activeVerse?.arabic && (
              <div
                dir="rtl"
                lang="ar"
                className="text-xl sm:text-2xl font-serif text-foreground leading-loose tracking-wide p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/15 font-normal select-text shadow-2xs"
              >
                {activeVerse.arabic}
              </div>
            )}

            <div className="text-sm sm:text-base text-foreground font-medium leading-relaxed px-2">
              "{activeVerse?.bangla}"
            </div>
          </div>

          <div className="pt-2">
            <Button
              type="button"
              onClick={handleDismissVerse}
              className="w-full h-10 font-semibold gap-2 shadow-sm bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              <CheckCircle2 className="size-4" />
              মাশাআল্লাহ, ক্লাস শুরু করুন
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Student Lesson Report Modal */}
      {currentClass?.id && (
        <LessonReportModal
          isOpen={reportModalOpen}
          onClose={() => setReportModalOpen(false)}
          courseSlug={course.slug || ''}
          courseTitle={course.title || 'কোর্স'}
          lessonId={currentClass.id}
          lessonTitle={currentClass.title || 'লেকচার'}
        />
      )}
    </div>
  )
}
