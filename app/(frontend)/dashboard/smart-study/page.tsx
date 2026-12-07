"use client"

import React, { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Calendar as CalendarIcon,
  Clock,
  Play,
  CheckCircle2,
  BookOpen,
  Target,
  Loader2,
  Save,
  TrendingUp,
  AlertCircle,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Toaster, toast } from "sonner"

interface ScheduledLesson {
  id: string
  title: string
  subjectName: string
  moduleName: string
  courseId: string
  courseTitle: string
  courseSlug: string
  priorityScore: number
  priorityLabel: "উচ্চ" | "মধ্যম" | "সাধারণ"
  duration: string
}

interface CalendarDay {
  date: string
  isToday: boolean
  lessons: ScheduledLesson[]
}

interface EnrolledCourseSummary {
  id: string
  title: string
  slug: string
  total: number
  completed: number
}

const BN_DAYS = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"]

function formatBnDate(iso: string): string {
  const d = new Date(`${iso}T09:00:00+06:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("bn-BD", { day: "numeric", month: "short", year: "numeric" })
}

export default function SmartStudyPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [enabled, setEnabled] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [examDate, setExamDate] = useState("2027-02-15")
  const [examLabel, setExamLabel] = useState("SSC 2027 সম্ভাব্য বোর্ড পরীক্ষা")
  const [dailyTarget, setDailyTarget] = useState("2")
  const [prioritySubject, setPrioritySubject] = useState("")
  const [studyTip, setStudyTip] = useState("")

  const [stats, setStats] = useState({
    totalLessons: 0,
    completedCount: 0,
    remainingCount: 0,
    daysRemaining: 0,
    recommendedPerDay: 0,
    effectivePerDay: 2,
    estimatedFinishDate: "",
  })
  const [enrolledCourses, setEnrolledCourses] = useState<EnrolledCourseSummary[]>([])
  const [calendarDays, setCalendarDays] = useState<CalendarDay[]>([])
  const [selectedDate, setSelectedDate] = useState<string>("")

  // Live countdown state
  const [nowMs, setNowMs] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const loadPlan = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch("/api/user/smart-study", { cache: "no-store" })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error || "স্মার্ট স্টাডি লোড করা যায়নি।")
      }
      if (data.enabled === false) {
        setEnabled(false)
        return
      }
      setEnabled(true)
      if (data.plan) {
        setExamDate(data.plan.examDate || "2027-02-15")
        setExamLabel(data.plan.examLabel || "সম্ভাব্য পরীক্ষা")
        setDailyTarget(String(data.plan.dailyTargetLessons || 2))
        setPrioritySubject(data.plan.prioritySubject || "")
      }
      if (data.adminDefaults?.studyTip) {
        setStudyTip(data.adminDefaults.studyTip)
      }
      if (data.stats) setStats(data.stats)
      setEnrolledCourses(Array.isArray(data.enrolledCourses) ? data.enrolledCourses : [])
      const days: CalendarDay[] = Array.isArray(data.calendarDays) ? data.calendarDays : []
      setCalendarDays(days)
      if (days.length > 0 && !days.some((d) => d.date === selectedDate)) {
        setSelectedDate(days[0].date)
      }
    } catch (err: any) {
      setError(err?.message || "সমস্যা হয়েছে।")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPlan()
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/user/smart-study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examDate,
          examLabel: examLabel.trim() || "সম্ভাব্য পরীক্ষা",
          dailyTargetLessons: Number(dailyTarget || 2),
          prioritySubject: prioritySubject.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error)
      toast.success(data.message)
      await loadPlan()
    } catch (err: any) {
      toast.error(err?.message || "সেভ করা যায়নি।")
    } finally {
      setSaving(false)
    }
  }

  const countdown = useMemo(() => {
    const target = new Date(`${examDate}T09:00:00+06:00`).getTime()
    if (Number.isNaN(target)) return { days: 0, hours: 0, minutes: 0, seconds: 0 }
    const diff = Math.max(0, target - nowMs)
    const days = Math.floor(diff / 86400000)
    const hours = Math.floor((diff % 86400000) / 3600000)
    const minutes = Math.floor((diff % 3600000) / 60000)
    const seconds = Math.floor((diff % 60000) / 1000)
    return { days, hours, minutes, seconds }
  }, [examDate, nowMs])

  const selectedDayObj = useMemo(
    () => calendarDays.find((d) => d.date === selectedDate) || calendarDays[0] || null,
    [calendarDays, selectedDate],
  )

  const overallPercent =
    stats.totalLessons > 0 ? Math.round((stats.completedCount / stats.totalLessons) * 100) : 0

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-16 flex justify-center">
        <Loader2 className="size-7 animate-spin text-emerald-500" />
      </div>
    )
  }

  if (!enabled) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center space-y-2">
        <AlertCircle className="size-8 text-amber-500 mx-auto" />
        <p className="text-sm font-semibold text-foreground">স্মার্ট স্টাডি প্ল্যানার সাময়িকভাবে বন্ধ রয়েছে।</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center space-y-3">
        <p className="text-sm text-destructive font-semibold">{error}</p>
        <Button onClick={loadPlan} variant="outline" size="sm">
          আবার চেষ্টা করুন
        </Button>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto w-full space-y-5 pb-12">
      <Toaster richColors position="bottom-right" />

      {/* Top Countdown + Exam Goal Hero */}
      <Card className="border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-card to-sky-500/10 overflow-hidden">
        <CardContent className="p-4 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <Target className="size-4" />
                <span>স্মার্ট স্টাডি ও অটো রুটিন প্ল্যানার</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">
                {examLabel}
              </h1>
              <p className="text-xs text-muted-foreground">
                আপনার সক্রিয় কোর্স ও অগ্রগতির ওপর ভিত্তি করে পরীক্ষার আগেই সিলেবাস শেষ করার স্বয়ংক্রিয় রুটিন।
              </p>
            </div>

            {/* Live Auto Countdown */}
            <div className="grid grid-cols-4 gap-2 sm:gap-3 shrink-0">
              {[
                { label: "দিন", value: countdown.days },
                { label: "ঘণ্টা", value: countdown.hours },
                { label: "মিনিট", value: countdown.minutes },
                { label: "সেকেন্ড", value: countdown.seconds },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-emerald-500/30 bg-card/90 px-3 py-2.5 text-center min-w-[64px] sm:min-w-[76px] shadow-xs"
                >
                  <div className="text-xl sm:text-2xl font-black text-foreground tabular-nums leading-none">
                    {String(item.value).padStart(2, "0")}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Exam Date & Priority Settings Form */}
          <form
            onSubmit={handleSave}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t border-border/60 items-end"
          >
            <div className="space-y-1">
              <Label htmlFor="ss-label" className="text-xs font-semibold">
                পরীক্ষার নাম
              </Label>
              <Input
                id="ss-label"
                value={examLabel}
                onChange={(e) => setExamLabel(e.target.value)}
                placeholder="যেমন: SSC 2027 বোর্ড পরীক্ষা"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="ss-date" className="text-xs font-semibold">
                সম্ভাব্য পরীক্ষার তারিখ *
              </Label>
              <Input
                id="ss-date"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="ss-priority" className="text-xs font-semibold">
                অগ্রাধিকার বিষয় (Priority)
              </Label>
              <select
                id="ss-priority"
                value={prioritySubject}
                onChange={(e) => setPrioritySubject(e.target.value)}
                className="w-full h-9 rounded-lg border border-border bg-background px-2.5 text-xs"
              >
                <option value="">স্বয়ংক্রিয় অগ্রাধিকার (সব)</option>
                <option value="উচ্চতর গণিত">উচ্চতর গণিত</option>
                <option value="গণিত">সাধারণ গণিত</option>
                <option value="পদার্থবিজ্ঞান">পদার্থবিজ্ঞান</option>
                <option value="রসায়ন">রসায়ন</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="ss-target" className="text-xs font-semibold">
                দৈনিক টার্গেট (ক্লাস)
              </Label>
              <Input
                id="ss-target"
                type="text"
                inputMode="numeric"
                value={dailyTarget}
                onWheel={(e) => e.currentTarget.blur()}
                onChange={(e) => setDailyTarget(e.target.value.replace(/[^\d]/g, ""))}
                className="h-9 text-xs tabular-nums"
              />
            </div>

            <Button
              type="submit"
              disabled={saving}
              className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 cursor-pointer"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              <span>প্ল্যান আপডেট করুন</span>
            </Button>
          </form>

          {studyTip && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">
              <strong>টিপস:</strong> {studyTip}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Progress Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-border/70">
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] text-muted-foreground font-medium">মোট ক্লাস ও অগ্রগতি</span>
            <div className="text-lg font-extrabold tabular-nums text-foreground">
              {stats.completedCount} / {stats.totalLessons}
            </div>
            <Progress value={overallPercent} className="h-1.5" />
          </CardContent>
        </Card>

        <Card className="border-border/70">
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] text-muted-foreground font-medium">বাকি ক্লাস</span>
            <div className="text-lg font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
              {stats.remainingCount} টি
            </div>
            <span className="text-[10px] text-muted-foreground block">সব সক্রিয় কোর্স মিলিয়ে</span>
          </CardContent>
        </Card>

        <Card className="border-border/70">
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] text-muted-foreground font-medium">দৈনিক পড়তে হবে</span>
            <div className="text-lg font-extrabold tabular-nums text-sky-600 dark:text-sky-400">
              {stats.effectivePerDay} টি ক্লাস/দিন
            </div>
            <span className="text-[10px] text-muted-foreground block">
              ন্যূনতম প্রয়োজন: {stats.recommendedPerDay} টি/দিন
            </span>
          </CardContent>
        </Card>

        <Card className="border-border/70">
          <CardContent className="p-3.5 space-y-1">
            <span className="text-[11px] text-muted-foreground font-medium">সম্ভাব্য সিলেবাস শেষ</span>
            <div className="text-sm sm:text-base font-extrabold text-emerald-600 dark:text-emerald-400">
              {stats.remainingCount === 0
                ? "সম্পন্ন!"
                : stats.estimatedFinishDate
                ? formatBnDate(stats.estimatedFinishDate)
                : "-"}
            </div>
            <span className="text-[10px] text-muted-foreground block">বর্তমান গতিতে</span>
          </CardContent>
        </Card>
      </div>

      {/* Main Split: Smart Calendar (Left) + Daily Priority Classes (Right) */}
      {enrolledCourses.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <BookOpen className="size-8 text-muted-foreground mx-auto" />
            <p className="text-sm font-semibold text-foreground">আপনার এখনো কোনো সক্রিয় কোর্স নেই।</p>
            <Button asChild size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white">
              <Link href="/courses">কোর্সসমূহ দেখুন</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Smart Calendar Grid */}
          <Card className="lg:col-span-5 border-border/80">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm sm:text-base flex items-center gap-2">
                <CalendarIcon className="size-4 text-emerald-500" />
                <span>স্মার্ট স্টাডি ক্যালেন্ডার</span>
              </CardTitle>
              <CardDescription className="text-xs">
                যেকোনো তারিখে ক্লিক করে সেই দিনের প্রায়োরিটি ক্লাস তালিকা দেখুন।
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {calendarDays.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  অভিনন্দন! আপনার সব কোর্সের ক্লাস সম্পন্ন হয়েছে।
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[420px] overflow-y-auto pr-1">
                  {calendarDays.map((day) => {
                    const d = new Date(`${day.date}T09:00:00+06:00`)
                    const dayNum = d.toLocaleDateString("bn-BD", { day: "numeric" })
                    const monthName = d.toLocaleDateString("bn-BD", { month: "short" })
                    const weekDay = BN_DAYS[d.getDay()]
                    const isSelected = selectedDayObj?.date === day.date
                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => setSelectedDate(day.date)}
                        className={`rounded-xl border p-2 text-left transition-all cursor-pointer ${
                          isSelected
                            ? "border-emerald-500 bg-emerald-500/15 shadow-xs"
                            : day.isToday
                            ? "border-sky-500/50 bg-sky-500/10 hover:bg-sky-500/15"
                            : "border-border/70 bg-card hover:bg-muted/50"
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>{day.isToday ? "আজ" : weekDay}</span>
                          <span>{monthName}</span>
                        </div>
                        <div className="text-base font-extrabold text-foreground tabular-nums mt-0.5">
                          {dayNum}
                        </div>
                        <div className="mt-1">
                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] px-1.5 py-0">
                            {day.lessons.length}টি ক্লাস
                          </Badge>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Selected Day Priority Class Schedule */}
          <Card className="lg:col-span-7 border-border/80">
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm sm:text-base flex items-center gap-2">
                  <TrendingUp className="size-4 text-sky-500" />
                  <span>
                    {selectedDayObj
                      ? `${selectedDayObj.isToday ? "আজকের" : formatBnDate(selectedDayObj.date)} স্টাডি প্ল্যান`
                      : "দৈনিক স্টাডি প্ল্যান"}
                  </span>
                </CardTitle>
                {selectedDayObj && (
                  <Badge variant="outline" className="text-[11px]">
                    মোট {selectedDayObj.lessons.length}টি ক্লাস
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs">
                সবচেয়ে দরকারি ও অগ্রাধিকারপ্রাপ্ত ক্লাসগুলো সবার আগে সাজানো হয়েছে।
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {!selectedDayObj || selectedDayObj.lessons.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">
                  এই দিনে কোনো বাকি ক্লাস নেই।
                </p>
              ) : (
                selectedDayObj.lessons.map((lesson, idx) => (
                  <div
                    key={lesson.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 hover:border-emerald-500/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          className={
                            lesson.priorityLabel === "উচ্চ"
                              ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px]"
                              : lesson.priorityLabel === "মধ্যম"
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px]"
                              : "bg-sky-500/15 text-sky-600 dark:text-sky-400 text-[10px]"
                          }
                        >
                          {lesson.priorityLabel} প্রায়োরিটি
                        </Badge>
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          {lesson.subjectName}
                        </span>
                        <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                          <Clock className="size-3" /> {lesson.duration}
                        </span>
                      </div>
                      <h3 className="text-xs sm:text-sm font-bold text-foreground leading-snug">
                        {idx + 1}. {lesson.title}
                      </h3>
                      <p className="text-[11px] text-muted-foreground truncate">
                        কোর্স: {lesson.courseTitle}
                        {lesson.moduleName ? ` • ${lesson.moduleName}` : ""}
                      </p>
                    </div>

                    <Button
                      asChild
                      size="sm"
                      className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5 shrink-0"
                    >
                      <Link href={`/courses/${lesson.courseSlug}?learn=true&lessonId=${lesson.id}`}>
                        <Play className="size-3.5 fill-current" />
                        <span>ক্লাস শুরু করুন</span>
                      </Link>
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
