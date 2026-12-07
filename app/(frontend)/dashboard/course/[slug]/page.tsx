"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import {
  Play,
  Archive,
  Users,
  MapPin,
  ArrowLeft,
  ExternalLink,
  CheckCircle2,
  Loader2,
  Send,
  BookOpen,
  Copy,
  Check,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SafeCourseContent } from "@/components/basic/courses/SafeCourseContent"
import { BD_DIVISIONS } from "@/payload/data/bdLocations"
import { Toaster, toast } from "sonner"

interface ArchiveCourseItem {
  id: string
  title: string
  slug: string
  thumbnailUrl?: string
}

export default function CourseWaitroomPage() {
  const params = useParams<{ slug: string }>()
  const slug = params?.slug || ""

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [course, setCourse] = useState<any>(null)

  // Modal states
  const [fbDialogOpen, setFbDialogOpen] = useState(false)
  const [addrDialogOpen, setAddrDialogOpen] = useState(false)

  // Facebook Join Request Form (Code + FB Name only)
  const [fbVerificationCode, setFbVerificationCode] = useState("")
  const [copiedCode, setCopiedCode] = useState(false)
  const [fbName, setFbName] = useState("")
  const [fbStatus, setFbStatus] = useState<string | null>(null)
  const [savingFb, setSavingFb] = useState(false)

  // Detailed Material Delivery Address Form (Full Bangladesh)
  const [division, setDivision] = useState(BD_DIVISIONS[0].name)
  const [district, setDistrict] = useState(BD_DIVISIONS[0].districts[0].name)
  const [upazila, setUpazila] = useState(BD_DIVISIONS[0].districts[0].upazilas[0])
  const [unionOrArea, setUnionOrArea] = useState("")
  const [postOffice, setPostOffice] = useState("")
  const [houseRoad, setHouseRoad] = useState("")
  const [landmark, setLandmark] = useState("")
  const [fullAddress, setFullAddress] = useState("")
  const [phone, setPhone] = useState("")
  const [altPhone, setAltPhone] = useState("")
  const [savingAddr, setSavingAddr] = useState(false)
  const [addrSaved, setAddrSaved] = useState(false)

  const currentDivision = BD_DIVISIONS.find((d) => d.name === division) || BD_DIVISIONS[0]
  const currentDistrict =
    currentDivision.districts.find((dist) => dist.name === district) || currentDivision.districts[0]

  useEffect(() => {
    if (!slug) return
    setLoading(true)
    setError(null)
    fetch(`/api/user/course-waitroom?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!data.success || !data.course) {
          throw new Error(data.error || "কোর্স ওয়েটরুম লোড করা যায়নি।")
        }
        setCourse(data.course)
        setFbVerificationCode(data.fbVerificationCode || "")
        if (data.facebookRequest) {
          setFbName(data.facebookRequest.facebookName || "")
          if (data.facebookRequest.verificationCode) {
            setFbVerificationCode(data.facebookRequest.verificationCode)
          }
          setFbStatus(data.facebookRequest.status || "pending")
        } else {
          setFbName("")
          setFbStatus(null)
        }
        if (data.deliveryAddress) {
          if (data.deliveryAddress.division) setDivision(data.deliveryAddress.division)
          if (data.deliveryAddress.district) setDistrict(data.deliveryAddress.district)
          if (data.deliveryAddress.upazila) setUpazila(data.deliveryAddress.upazila)
          setUnionOrArea(data.deliveryAddress.unionOrArea || "")
          setPostOffice(data.deliveryAddress.postOffice || "")
          setHouseRoad(data.deliveryAddress.houseRoad || data.deliveryAddress.fullAddress || "")
          setLandmark(data.deliveryAddress.landmark || "")
          setFullAddress("")
          setPhone(data.deliveryAddress.phone || "")
          setAltPhone(data.deliveryAddress.altPhone || "")
          setAddrSaved(true)
        } else {
          setUnionOrArea("")
          setPostOffice("")
          setHouseRoad("")
          setLandmark("")
          setFullAddress("")
          setPhone("")
          setAltPhone("")
          setAddrSaved(false)
        }
      })
      .catch((err: any) => setError(err?.message || "সমস্যা হয়েছে।"))
      .finally(() => setLoading(false))
  }, [slug])

  const handleCopyCode = async () => {
    if (!fbVerificationCode) return
    try {
      await navigator.clipboard.writeText(fbVerificationCode)
      setCopiedCode(true)
      toast.success("ভেরিফিকেশন কোড কপি করা হয়েছে!")
      setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      toast.error("কপি করা যায়নি, অনুগ্রহ করে হাতে লিখে নিন।")
    }
  }

  const handleSubmitFb = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!course?.id || !fbName.trim()) return
    setSavingFb(true)
    try {
      const res = await fetch("/api/user/course-waitroom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: course.id,
          requestType: "facebook_group",
          facebookName: fbName.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error)
      if (data.verificationCode) setFbVerificationCode(data.verificationCode)
      setFbStatus("pending")
      toast.success(data.message)
      setFbDialogOpen(false)
    } catch (err: any) {
      toast.error(err?.message || "সাবমিট করা যায়নি।")
    } finally {
      setSavingFb(false)
    }
  }

  const handleSubmitAddress = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!course?.id) return
    setSavingAddr(true)
    try {
      const res = await fetch("/api/user/course-waitroom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: course.id,
          requestType: "delivery_address",
          division,
          district,
          upazila,
          unionOrArea: unionOrArea.trim(),
          postOffice: postOffice.trim(),
          houseRoad: houseRoad.trim(),
          landmark: landmark.trim(),
          fullAddress: fullAddress.trim(),
          phone: phone.trim(),
          altPhone: altPhone.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error)
      setAddrSaved(true)
      toast.success(data.message)
      setAddrDialogOpen(false)
    } catch (err: any) {
      toast.error(err?.message || "ঠিকানা সেভ করা যায়নি।")
    } finally {
      setSavingAddr(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto py-16 flex justify-center">
        <Loader2 className="size-7 animate-spin text-primary" />
      </div>
    )
  }

  if (error || !course) {
    return (
      <div className="max-w-3xl mx-auto py-12 text-center space-y-3">
        <p className="text-sm text-destructive font-semibold">{error || "কোর্স পাওয়া যায়নি।"}</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/my-courses">আমার কোর্সে ফিরুন</Link>
        </Button>
      </div>
    )
  }

  const archiveList: ArchiveCourseItem[] = Array.isArray(course.archiveCourses) ? course.archiveCourses : []

  return (
    <div className="max-w-5xl mx-auto w-full space-y-5 pb-12">
      <Toaster richColors position="bottom-right" />

      {/* Mobile: Side-by-side courses first, Overview below; Desktop: Overview first, Side-by-side below */}
      <div className="flex flex-col gap-5">
      {/* Overview Hero Card with Course Picture + Action Buttons */}
      <Card className="order-2 md:order-1 overflow-hidden border-emerald-500/25 bg-card">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col md:flex-row gap-4 sm:gap-5 items-start">
            {/* Course Picture */}
            <div className="w-full md:w-64 aspect-video rounded-xl overflow-hidden border border-border/60 bg-muted shrink-0">
              {course.thumbnailUrl ? (
                <img
                  src={course.thumbnailUrl}
                  alt={course.title}
                  className="w-full h-full object-cover block"
                />
              ) : (
                <div className="flex size-full flex-col items-center justify-center bg-gradient-to-br from-indigo-600 via-purple-600 to-emerald-600 p-3 text-center text-white">
                  <span className="text-lg sm:text-xl font-black tracking-tight">আর্কাইভ কোর্স</span>
                  <span className="mt-0.5 text-[11px] text-white/85 line-clamp-1">{course.title}</span>
                </div>
              )}
            </div>

            {/* Course Title & Action Buttons */}
            <div className="flex-1 min-w-0 space-y-3 w-full">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <BookOpen className="size-3.5 shrink-0" />
                    <span>কোর্স ওয়েটরুম ও ওভারভিউ</span>
                  </div>
                  <h1 className="text-lg sm:text-xl font-bold text-foreground leading-snug">
                    {course.title}
                  </h1>
                </div>
                <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1.5 shrink-0">
                  <Link href="/dashboard/my-courses">
                    <ArrowLeft className="size-3.5" />
                    <span>আমার কোর্সসমূহ</span>
                  </Link>
                </Button>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                নিচে থেকে সরাসরি মেইন ক্লাস অথবা আর্কাইভ ক্লাসে প্রবেশ করুন। প্রয়োজন হলে ফেসবুক প্রাইভেট গ্রুপ রিকোয়েস্ট ও মেটেরিয়াল ডেলিভারি ঠিকানা সাবমিট করুন।
              </p>

              {/* Action Buttons: Facebook Group Req & Material Delivery Address */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFbDialogOpen(true)}
                  className="h-9 px-3.5 text-xs font-semibold gap-2 border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 cursor-pointer"
                >
                  <Users className="size-4 shrink-0" />
                  <span>ফেসবুক গ্রুপ জয়েন রিকোয়েস্ট</span>
                  {fbStatus && (
                    <Badge
                      className={
                        fbStatus === "approved"
                          ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] px-1.5 py-0"
                          : fbStatus === "rejected"
                          ? "bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[10px] px-1.5 py-0"
                          : "bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] px-1.5 py-0"
                      }
                    >
                      {fbStatus === "approved" ? "অনুমোদিত" : fbStatus === "rejected" ? "বাতিল" : "অপেক্ষমাণ"}
                    </Badge>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAddrDialogOpen(true)}
                  className="h-9 px-3.5 text-xs font-semibold gap-2 border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 cursor-pointer"
                >
                  <MapPin className="size-4 shrink-0" />
                  <span>মেটেরিয়াল ডেলিভারি ঠিকানা</span>
                  {addrSaved && (
                    <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] px-1.5 py-0 gap-0.5">
                      <CheckCircle2 className="size-2.5" /> সংরক্ষিত
                    </Badge>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Side-by-Side Courses: Main Class FIRST (left), Archive Class SECOND (right) */}
      <div className="order-1 md:order-2 grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        {/* Main Class (First) */}
        <Card className="flex flex-col border-emerald-500/35 bg-emerald-500/5 overflow-hidden">
          <div className="aspect-video w-full bg-muted overflow-hidden border-b border-border/50">
            {course.thumbnailUrl ? (
              <img
                src={course.thumbnailUrl}
                alt={course.title}
                className="w-full h-full object-cover block"
              />
            ) : (
              <div className="flex size-full flex-col items-center justify-center bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-600 p-4 text-center text-white">
                <span className="text-2xl font-black tracking-tight">মেইন ক্লাস</span>
                <span className="mt-1 text-xs text-white/85 line-clamp-1">{course.title}</span>
              </div>
            )}
          </div>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <Badge className="bg-emerald-600 text-white text-[10px]">মেইন ক্লাস</Badge>
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                লাইভ ও রেকর্ডেড
              </span>
            </div>
            <CardTitle className="text-base leading-snug pt-1">{course.title}</CardTitle>
            <CardDescription className="text-xs">
              চলমান ব্যাচের সকল মূল লাইভ ক্লাস, রেকর্ডিং, লেকচার শিট ও পরীক্ষা এখানে পাবেন।
            </CardDescription>
          </CardHeader>
          <CardContent className="mt-auto pt-2">
            <Button asChild className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2">
              <Link href={`/courses/${course.slug}?learn=true`}>
                <Play className="size-4 fill-current" />
                <span>মেইন ক্লাসরুমে প্রবেশ করুন</span>
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* Archive Class (Second, side-by-side) */}
        <Card className="flex flex-col border-indigo-500/35 bg-indigo-500/5 overflow-hidden">
          <div className="aspect-video w-full bg-muted overflow-hidden border-b border-border/50">
            {archiveList[0]?.thumbnailUrl ? (
              <img
                src={archiveList[0].thumbnailUrl}
                alt={archiveList[0]?.title || "আর্কাইভ ক্লাস"}
                className="w-full h-full object-cover block"
              />
            ) : (
              <div className="flex size-full flex-col items-center justify-center bg-gradient-to-br from-indigo-600 via-violet-600 to-emerald-600 p-4 text-center text-white">
                <span className="text-2xl sm:text-3xl font-black tracking-tight drop-shadow-xs">
                  আর্কাইভ কোর্স
                </span>
                <span className="mt-1 text-xs font-medium text-white/85 line-clamp-1">
                  {archiveList[0]?.title || "পূর্ববর্তী ব্যাচের সম্পূর্ণ ক্লাস ও নোট"}
                </span>
              </div>
            )}
          </div>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <Badge className="bg-indigo-600 text-white text-[10px]">আর্কাইভ ক্লাস</Badge>
              <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                সংযুক্ত ({archiveList.length}টি)
              </span>
            </div>
            <CardTitle className="text-base leading-snug pt-1">
              {archiveList.length === 1 ? archiveList[0].title : "আর্কাইভ ক্লাসসমূহ"}
            </CardTitle>
            <CardDescription className="text-xs">
              এই কোর্সের সাথে সংযুক্ত পূর্ববর্তী ব্যাচের আর্কাইভ ক্লাসসমূহ এখান থেকে সরাসরি দেখতে পারবেন।
            </CardDescription>
          </CardHeader>
          <CardContent className="mt-auto pt-2 space-y-2">
            {archiveList.length > 0 ? (
              archiveList.map((arch) => (
                <Button
                  key={arch.id}
                  asChild
                  variant="outline"
                  className="w-full justify-between text-xs font-bold border-indigo-500/40 bg-background/80 hover:bg-indigo-500/15 h-10"
                >
                  <Link href={`/courses/${arch.slug}?learn=true`}>
                    <span className="flex items-center gap-2 min-w-0">
                      <Archive className="size-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="truncate">{arch.title}</span>
                    </span>
                    <ExternalLink className="size-3.5 shrink-0 ml-2 text-indigo-600 dark:text-indigo-400" />
                  </Link>
                </Button>
              ))
            ) : (
              <p className="text-xs text-muted-foreground rounded-lg border border-dashed border-border/70 p-3 text-center">
                এই কোর্সে এখনো কোনো আর্কাইভ কোর্স যুক্ত করা হয়নি।
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      </div>

      {/* Waitroom Notice (Markdown + LaTeX) */}
      {course.waitroomNotice && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm sm:text-base">কোর্স নোটিশ ও গুরুত্বপূর্ণ নির্দেশনা</CardTitle>
          </CardHeader>
          <CardContent>
            <SafeCourseContent content={course.waitroomNotice} />
          </CardContent>
        </Card>
      )}

      {/* Dialog 1: Facebook Group Join Request (Copyable UTM Code + Name Only) */}
      <Dialog open={fbDialogOpen} onOpenChange={setFbDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-sky-500" />
              <span>ফেসবুক প্রাইভেট গ্রুপ জয়েন রিকোয়েস্ট</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              নিচের কোডটি কপি করে ফেসবুক গ্রুপের জয়েন প্রশ্নে আপনার নাম ও এই কোডটি দিন, তারপর নিচে শুধু আপনার ফেসবুক আইডির নাম লিখে সাবমিট করুন।
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Copyable UTM Verification Code */}
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  আপনার ইউনিক ভেরিফিকেশন কোড
                </span>
                <span className="text-[10px] text-muted-foreground">গ্রুপ রিকোয়েস্টে ব্যবহার করুন</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-background px-3 py-2">
                <code className="text-base sm:text-lg font-mono font-bold tracking-wider text-foreground select-all">
                  {fbVerificationCode || "UTM-000000"}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleCopyCode}
                  className="h-8 px-3 text-xs font-semibold gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedCode ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  <span>{copiedCode ? "কপি হয়েছে" : "কপি করুন"}</span>
                </Button>
              </div>
            </div>

            {course.facebookGroupUrl && (
              <a
                href={course.facebookGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-500/15 transition-colors"
              >
                <span>ফেসবুক প্রাইভেট গ্রুপে ভিজিট করুন</span>
                <ExternalLink className="size-4 shrink-0" />
              </a>
            )}

            <form onSubmit={handleSubmitFb} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="fb-name" className="text-xs font-semibold">
                  আপনার ফেসবুক আইডির নাম *
                </Label>
                <Input
                  id="fb-name"
                  placeholder="যেমন: MD Delowar Hossain"
                  value={fbName}
                  onChange={(e) => setFbName(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <Button type="submit" disabled={savingFb} className="w-full gap-2 cursor-pointer">
                {savingFb ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                <span>নাম ও কোড দিয়ে রিকোয়েস্ট সাবমিট করুন</span>
              </Button>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog 2: Detailed Material Delivery Address (All 64 Districts in Bengali) */}
      <Dialog open={addrDialogOpen} onOpenChange={setAddrDialogOpen}>
        <DialogContent className="sm:max-w-xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <MapPin className="size-4 text-rose-500" />
              <span>বিস্তারিত মেটেরিয়াল ডেলিভারি ঠিকানা (বাংলাদেশ)</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              কুরিয়ারে প্রিন্টেড বুক ও লেকচার শিট দ্রুত পৌঁছে দেওয়ার জন্য আপনার বিস্তারিত ঠিকানা দিন।
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitAddress} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">বিভাগ *</Label>
                <select
                  value={division}
                  onChange={(e) => {
                    const nextDiv = BD_DIVISIONS.find((d) => d.name === e.target.value) || BD_DIVISIONS[0]
                    setDivision(nextDiv.name)
                    setDistrict(nextDiv.districts[0].name)
                    setUpazila(nextDiv.districts[0].upazilas[0])
                  }}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs"
                >
                  {BD_DIVISIONS.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">জেলা (৬৪ জেলা) *</Label>
                <select
                  value={district}
                  onChange={(e) => {
                    const nextDist =
                      currentDivision.districts.find((x) => x.name === e.target.value) ||
                      currentDivision.districts[0]
                    setDistrict(nextDist.name)
                    setUpazila(nextDist.upazilas[0])
                  }}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs"
                >
                  {currentDivision.districts.map((dist) => (
                    <option key={dist.name} value={dist.name}>
                      {dist.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">উপজেলা / থানা *</Label>
                <select
                  value={upazila}
                  onChange={(e) => setUpazila(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs"
                >
                  {currentDistrict.upazilas.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="del-union" className="text-xs font-semibold">
                  ইউনিয়ন / পৌরসভা / ওয়ার্ড / এলাকা
                </Label>
                <Input
                  id="del-union"
                  placeholder="যেমন: মিরপুর-১০ / সদর ইউনিয়ন, ওয়ার্ড-৪"
                  value={unionOrArea}
                  onChange={(e) => setUnionOrArea(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="del-post" className="text-xs font-semibold">
                  ডাকঘর (পোস্ট অফিস) ও পোস্ট কোড
                </Label>
                <Input
                  id="del-post"
                  placeholder="যেমন: মিরপুর - ১২১৬"
                  value={postOffice}
                  onChange={(e) => setPostOffice(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="del-house" className="text-xs font-semibold">
                বাড়ি / হোল্ডিং নং, রোড, গ্রাম / মহল্লা *
              </Label>
              <Input
                id="del-house"
                placeholder="যেমন: বাড়ি-১২, রোড-০৫, ব্লক-সি / পূর্বপাড়া গ্রাম"
                value={houseRoad}
                onChange={(e) => setHouseRoad(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="del-landmark" className="text-xs font-semibold">
                নিকটস্থ পরিচিত স্থান (ল্যান্ডমার্ক)
              </Label>
              <Input
                id="del-landmark"
                placeholder="যেমন: সরকারি হাই স্কুল / জামে মসজিদ / বাজারের পাশে"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="del-phone" className="text-xs font-semibold">
                  যোগাযোগের মোবাইল নম্বর *
                </Label>
                <Input
                  id="del-phone"
                  type="tel"
                  placeholder="01XXXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="del-alt-phone" className="text-xs font-semibold">
                  বিকল্প মোবাইল নম্বর (ঐচ্ছিক)
                </Label>
                <Input
                  id="del-alt-phone"
                  type="tel"
                  placeholder="01XXXXXXXXX (অভিভাবক/বিকল্প)"
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="del-addr" className="text-xs font-semibold">
                অতিরিক্ত নির্দেশনা (ঐচ্ছিক)
              </Label>
              <Textarea
                id="del-addr"
                rows={2}
                placeholder="কুরিয়ার রিসিভ করার সময় বা বিশেষ কোনো নির্দেশনা থাকলে লিখুন..."
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
              />
            </div>

            <Button
              type="submit"
              disabled={savingAddr}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 cursor-pointer"
            >
              {savingAddr ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
              <span>বিস্তারিত ডেলিভারি ঠিকানা সেভ করুন</span>
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
