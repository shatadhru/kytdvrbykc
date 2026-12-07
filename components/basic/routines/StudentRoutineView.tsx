"use client"

import React, { useState, useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  Calendar,
  Download,
  Clock,
  BookOpen,
  GraduationCap,
  Filter,
  Image as ImageIcon,
  User,
  CheckCircle2,
  ArrowRight,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  CLASS_TYPE_LABELS,
  formatBanglaDate,
  toBanglaDigits,
  type CourseRoutineDTO,
} from "@/payload/lib/routines"
import { RoutinePdfExportSheet } from "./RoutineExportTemplates"
import { downloadElementAsPdf, resolveCorsSafeDataUrl } from "./routineExporter"

interface StudentRoutinePayload {
  student: {
    name: string
    image: string | null
    sscBatch: string
    hscBatch: string
  }
  brand: {
    name: string
    tagline: string
    logoUrl: string | null
  }
  enrolledCourses: Array<{ id: string; title: string; slug: string }>
  routines: CourseRoutineDTO[]
}

export function StudentRoutineView() {
  const [data, setData] = useState<StudentRoutinePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedCourseId, setSelectedCourseId] = useState<string>("all")
  const [selectedType, setSelectedType] = useState<"all" | "monthly" | "permanent">("all")

  // Auto PDF export state
  const [exportRoutines, setExportRoutines] = useState<CourseRoutineDTO[]>([])
  const [exportBrandLogo, setExportBrandLogo] = useState<string | null>(null)
  const [exportStudentImg, setExportStudentImg] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const pdfCaptureRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch("/api/routines", { cache: "no-store" })
        const json = await res.json().catch(() => ({}))
        if (!res.ok || !json.success) {
          throw new Error(json.error || "রুটিন লোড করা যায়নি।")
        }
        if (active) setData(json)
      } catch (err: any) {
        if (active) setError(err?.message || "রুটিন লোড করতে সমস্যা হয়েছে।")
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const filteredRoutines = useMemo(() => {
    if (!data?.routines) return []
    return data.routines.filter((r) => {
      if (selectedType !== "all" && r.routineType !== selectedType) return false
      if (
        selectedCourseId !== "all" &&
        !r.courses.some((c) => c.id === selectedCourseId)
      ) {
        return false
      }
      return true
    })
  }, [data, selectedCourseId, selectedType])

  const handleAutoDownloadPdf = async (routineId: string | null = null) => {
    if (!data) return
    const list = routineId
      ? filteredRoutines.filter((r) => r.id === routineId)
      : filteredRoutines
    if (list.length === 0) return

    const tag = routineId || "all"
    setDownloadingId(tag)
    try {
      const [logoDataUrl, studentImgDataUrl] = await Promise.all([
        resolveCorsSafeDataUrl(data.brand.logoUrl),
        resolveCorsSafeDataUrl(data.student.image),
      ])

      setExportBrandLogo(logoDataUrl)
      setExportStudentImg(studentImgDataUrl)
      setExportRoutines(list)

      // Allow React + browser painter to commit offscreen DOM template
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      )

      const node = pdfCaptureRef.current
      if (!node) throw new Error("PDF টেমপ্লেট প্রস্তুত হয়নি।")

      const baseName =
        list.length === 1
          ? `${list[0].title}-${data.student.name}`
          : `Class-Routine-${data.student.name}`

      await downloadElementAsPdf(node, baseName)
      toast.success("রুটিন PDF অটো-ডাউনলোড সম্পন্ন হয়েছে!")
    } catch (err: any) {
      console.error("PDF download failed:", err)
      toast.error("PDF তৈরি করতে সমস্যা হয়েছে, অনুগ্রহ করে আবার চেষ্টা করুন।")
    } finally {
      setDownloadingId(null)
    }
  }

  const studentInitials = (data?.student?.name || "UTM")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  const batchLabel =
    data?.student?.sscBatch ||
    data?.student?.hscBatch ||
    "নিয়মিত ব্যাচ"

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-6 p-3 sm:p-6">
        {/* Red & Green Institutional Header */}
        <div className="rounded-2xl border-2 border-emerald-600/25 border-b-4 border-b-rose-600 bg-gradient-to-r from-emerald-600/10 via-card to-rose-600/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="size-12 rounded-xl bg-emerald-700 text-white flex items-center justify-center shadow-sm ring-2 ring-rose-500/50 shrink-0">
              <Calendar className="size-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-foreground">
                আমার ক্লাস রুটিন ও সময়সূচি
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                আপনার এনরোলকৃত কোর্সগুলোর ক্লাস রুটিন দেখুন এবং এক ক্লিকে অফিশিয়াল PDF অটো-ডাউনলোড করুন।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data && (
              <Badge
                variant="outline"
                className="h-9 px-3 text-xs font-bold border-emerald-600/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              >
                এনরোল্ড কোর্স: {toBanglaDigits(data.enrolledCourses.length)}টি
              </Badge>
            )}
            <Button
              type="button"
              onClick={() => handleAutoDownloadPdf(null)}
              disabled={loading || filteredRoutines.length === 0 || downloadingId !== null}
              className="h-9 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs gap-1.5 rounded-xl cursor-pointer shadow-xs"
            >
              {downloadingId === "all" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Download className="size-4" />
              )}
              <span>{downloadingId === "all" ? "ডাউনলোড হচ্ছে..." : "সব রুটিন PDF ডাউনলোড"}</span>
            </Button>
          </div>
        </div>

        {/* Student Identity Preview Strip + Filters */}
        {!loading && data && (
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Student Card */}
            <Card className="lg:col-span-5 border-2 border-emerald-600/20 bg-card shadow-2xs">
              <CardContent className="p-4 flex items-center gap-3.5">
                <Avatar className="size-13 border-2 border-emerald-600 ring-2 ring-rose-500/35 shrink-0">
                  <AvatarImage src={data.student.image || undefined} alt={data.student.name} />
                  <AvatarFallback className="bg-emerald-700 text-white font-bold">
                    {studentInitials}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-bold text-foreground truncate">
                    {data.student.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge className="bg-rose-600 text-white text-[11px] font-bold">
                      <GraduationCap className="size-3 mr-1" />
                      {batchLabel}
                    </Badge>
                    <Badge variant="outline" className="text-[11px] border-emerald-600/30 text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="size-3 mr-1 text-emerald-600" />
                      ভেরিফাইড শিক্ষার্থী
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Filters Card */}
            <Card className="lg:col-span-7 border-border/80 bg-card shadow-2xs">
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <Filter className="size-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <select
                    aria-label="কোর্স অনুযায়ী ফিল্টার"
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="h-9 w-full rounded-xl border border-input bg-background px-3 text-xs font-semibold text-foreground"
                  >
                    <option value="all">সকল এনরোল্ড কোর্স ({data.enrolledCourses.length})</option>
                    {data.enrolledCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1 rounded-xl border border-border p-1 bg-muted/30 shrink-0">
                  {(
                    [
                      { id: "all", label: "সব রুটিন" },
                      { id: "monthly", label: "মান্থলি" },
                      { id: "permanent", label: "স্থায়ী" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSelectedType(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        selectedType === tab.id
                          ? "bg-emerald-700 text-white shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Loading / Error / Empty / Routine Cards */}
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        ) : error ? (
          <Card className="border-destructive/30 bg-destructive/5">
            <CardContent className="p-6 text-center text-sm text-destructive font-medium">
              {error}
            </CardContent>
          </Card>
        ) : !data || data.enrolledCourses.length === 0 ? (
          <Card className="border-border/80">
            <CardContent className="py-12 px-6 text-center space-y-3">
              <div className="mx-auto size-12 rounded-2xl bg-emerald-600/10 text-emerald-700 flex items-center justify-center">
                <BookOpen className="size-6" />
              </div>
              <h2 className="text-base font-bold text-foreground">
                আপনার এখনও কোনো সক্রিয় কোর্স এনরোল করা নেই
              </h2>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                এই পোর্টালে শুধুমাত্র আপনার এনরোলকৃত কোর্সগুলোর রুটিন ও PDF ডাউনলোড সুবিধা পাওয়া যায়। কোর্স তালিকা দেখতে নিচে ক্লিক করুন।
              </p>
              <Link href="/courses">
                <Button className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold gap-1.5 cursor-pointer">
                  <span>কোর্সসমূহ দেখুন</span>
                  <ArrowRight className="size-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : filteredRoutines.length === 0 ? (
          <Card className="border-border/80">
            <CardContent className="py-12 px-6 text-center space-y-2">
              <Calendar className="size-8 text-emerald-700 mx-auto" />
              <h2 className="text-base font-bold text-foreground">
                নির্বাচিত ফিল্টারে কোনো রুটিন পাওয়া যায়নি
              </h2>
              <p className="text-xs text-muted-foreground">
                আপনার কোর্সসমূহের জন্য রুটিন প্রকাশিত হলে এখানে স্বয়ংক্রিয়ভাবে দেখতে পাবেন।
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-5">
            {filteredRoutines.map((routine) => {
              const periodBadge =
                routine.routineType === "permanent"
                  ? "স্থায়ী রুটিন"
                  : routine.monthLabel?.trim() || "চলতি মাস"

              return (
                <Card
                  key={routine.id}
                  className="overflow-hidden border-2 border-emerald-600/25 shadow-xs"
                >
                  <CardHeader className="bg-gradient-to-r from-emerald-700 to-emerald-600 text-white border-b-4 border-b-rose-600 p-4 sm:p-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-base sm:text-lg font-extrabold text-white">
                            {routine.title}
                          </CardTitle>
                          <Badge className="bg-rose-600 text-white border-0 text-[11px] font-bold">
                            {periodBadge}
                          </Badge>
                        </div>
                        <CardDescription className="flex flex-wrap items-center gap-1.5 text-xs text-emerald-50">
                          {routine.courses.map((c) => (
                            <span
                              key={c.id}
                              className="inline-flex items-center rounded-md bg-white/15 border border-white/20 px-2 py-0.5 text-[11px] font-semibold text-white"
                            >
                              {c.title}
                            </span>
                          ))}
                        </CardDescription>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {routine.imageUrl && (
                          <a
                            href={routine.imageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download
                          >
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="h-8 text-xs gap-1.5 bg-white/95 text-emerald-900 hover:bg-white cursor-pointer font-bold"
                            >
                              <ImageIcon className="size-3.5 text-rose-600" />
                              <span>রুটিন ছবি</span>
                            </Button>
                          </a>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          disabled={downloadingId !== null}
                          onClick={() => handleAutoDownloadPdf(routine.id)}
                          className="h-8 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs gap-1.5 cursor-pointer shadow-xs"
                        >
                          {downloadingId === routine.id ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Download className="size-3.5" />
                          )}
                          <span>
                            {downloadingId === routine.id ? "তৈরি হচ্ছে..." : "PDF ডাউনলোড"}
                          </span>
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-0">
                    {routine.entries.length > 0 && (
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={`${routine.title} সময়সূচি`}
                        className="overflow-x-auto max-h-[540px]"
                      >
                        <table className="w-full text-left border-collapse text-xs sm:text-sm">
                          <thead className="sticky top-0 z-10 bg-emerald-50 dark:bg-emerald-950/60 border-b border-emerald-500/25 text-emerald-950 dark:text-emerald-100">
                            <tr>
                              <th scope="col" className="px-4 py-3 font-bold whitespace-nowrap w-12">ক্রম</th>
                              <th scope="col" className="px-4 py-3 font-bold whitespace-nowrap">তারিখ ও বার</th>
                              <th scope="col" className="px-4 py-3 font-bold whitespace-nowrap">সময়</th>
                              <th scope="col" className="px-4 py-3 font-bold whitespace-nowrap">বিষয়</th>
                              <th scope="col" className="px-4 py-3 font-bold">অধ্যায় / টপিক</th>
                              <th scope="col" className="px-4 py-3 font-bold whitespace-nowrap">ধরন</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/70">
                            {routine.entries.map((row, idx) => (
                              <tr
                                key={row.id}
                                className="hover:bg-emerald-500/[0.04] transition-colors"
                              >
                                <td className="px-4 py-3 font-extrabold text-rose-600 dark:text-rose-400">
                                  {toBanglaDigits(idx + 1)}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <div className="font-bold text-foreground">{row.dayBangla}</div>
                                  {row.date && (
                                    <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                      {formatBanglaDate(row.date)}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/12 text-emerald-700 dark:text-emerald-300 border border-emerald-600/25 px-2.5 py-1 text-xs font-bold">
                                    <Clock className="size-3" />
                                    {row.timeSlot}
                                  </span>
                                </td>
                                <td className="px-4 py-3 font-bold text-foreground whitespace-nowrap">
                                  {row.subjectName}
                                  {row.teacherName && (
                                    <div className="text-[11px] font-normal text-muted-foreground flex items-center gap-1 mt-0.5">
                                      <User className="size-3" />
                                      {row.teacherName}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-muted-foreground">
                                  {row.topic || "নিয়মিত সিলেবাস অনুযায়ী ক্লাস"}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <Badge
                                    variant="outline"
                                    className={
                                      row.classType === "exam"
                                        ? "text-[11px] border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold"
                                        : "text-[11px] border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                                    }
                                  >
                                    {CLASS_TYPE_LABELS[row.classType] || "লাইভ ক্লাস"}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {routine.imageUrl && (
                      <div className="p-4 border-t border-border/60 bg-muted/15">
                        <img
                          src={routine.imageUrl}
                          alt={routine.title}
                          className="max-h-96 w-auto mx-auto rounded-xl border border-border shadow-xs object-contain"
                        />
                      </div>
                    )}

                    {routine.notes && (
                      <div className="px-4 py-3 border-t border-rose-500/20 bg-rose-500/[0.05] text-xs text-foreground">
                        <strong className="text-rose-600 dark:text-rose-400">নির্দেশনা: </strong>
                        {routine.notes}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {/* Off-screen A4 PDF Capture Mount (inside viewport with opacity: 0 so browser paints fonts & layout) */}
      {data && exportRoutines.length > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            opacity: 0,
            pointerEvents: "none",
            zIndex: -9999,
          }}
        >
          <div ref={pdfCaptureRef}>
            <RoutinePdfExportSheet
              brand={{
                name: data.brand.name,
                tagline: data.brand.tagline,
                logoDataUrl: exportBrandLogo,
              }}
              student={{
                name: data.student.name,
                imageDataUrl: exportStudentImg,
                sscBatch: data.student.sscBatch,
                hscBatch: data.student.hscBatch,
              }}
              routines={exportRoutines}
            />
          </div>
        </div>
      )}
    </>
  )
}
