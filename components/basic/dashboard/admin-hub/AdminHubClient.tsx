"use client"

import React, { useState, useEffect, useCallback } from "react"
import {
  BellBoldDuotone,
  SettingsBoldDuotone,
  ShieldCheckBoldDuotone,
  BookBookmarkBoldDuotone,
  QuestionCircleBoldDuotone,
} from "solar-icon-set"
import {
  CheckCircle2,
  Trash2,
  Send,
  ShieldAlert,
  MessageSquare,
  Flag,
  Home,
  Smartphone,
  Loader2,
  RefreshCw,
  Eye,
  TicketPercent,
  Plus,
  Image as ImageIcon,
  Wallet,
  XCircle,
  Users,
  MapPin,
  Download,
  SlidersHorizontal,
} from "lucide-react"
import { downloadCsv, printColorfulPdfReport } from "@/lib/exportUtils"
import { Toaster, toast } from "sonner"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { MediaUploadField } from "../manage-courses/MediaUploadField"

interface ReportItem {
  id: string
  lessonTitle: string
  courseTitle: string
  studentName: string
  studentEmail: string
  issueType: string
  description: string
  status: string
  createdAt: string
}

interface CommentItem {
  id: string
  content: string
  courseTitle: string
  authorName: string
  status: string
  createdAt: string
}

interface HomepageCourseItem {
  id: string
  title: string
  slug: string
  price: number
  status: string
  showOnHomepage: boolean
  homepageOrder: number
}

interface BroadcastItem {
  id: string
  title: string
  message: string
  priority: string
  sentAt: string
}

interface CouponItem {
  id: string
  code: string
  type: string
  value: number
  minOrderAmount: number
  maxDiscountAmount: number
  usageCount: number
  maxUses: number
  expiresAt: string | null
  active: boolean
  applicableProducts: Array<{ id: string; title: string }>
}

export function AdminHubClient() {
  const [activeTab, setActiveTab] = useState("homepage")

  // Homepage Courses State
  const [courses, setCourses] = useState<HomepageCourseItem[]>([])
  const [loadingCourses, setLoadingCourses] = useState(false)
  const [coursesLoaded, setCoursesLoaded] = useState(false)
  const [savingCourseId, setSavingCourseId] = useState<string | null>(null)

  // Reports State
  const [reports, setReports] = useState<ReportItem[]>([])
  const [loadingReports, setLoadingReports] = useState(false)
  const [reportsLoaded, setReportsLoaded] = useState(false)

  // Comments State
  const [comments, setComments] = useState<CommentItem[]>([])
  const [loadingComments, setLoadingComments] = useState(false)
  const [commentsLoaded, setCommentsLoaded] = useState(false)

  // Notifications State
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([])
  const [loadingNotifs, setLoadingNotifs] = useState(false)
  const [notifsLoaded, setNotifsLoaded] = useState(false)
  const [notifTarget, setNotifTarget] = useState<"all" | "specific" | "bulk" | "course">("all")
  const [notifSpecificEmail, setNotifSpecificEmail] = useState("")
  const [notifBulkEmails, setNotifBulkEmails] = useState("")
  const [notifCourseId, setNotifCourseId] = useState("")
  const [notifChannels, setNotifChannels] = useState<Array<"in_app" | "email" | "sms">>(["in_app"])
  const [notifTitle, setNotifTitle] = useState("")
  const [notifMsg, setNotifMsg] = useState("")
  const [sendingNotif, setSendingNotif] = useState(false)

  // Coupons State
  const [coupons, setCoupons] = useState<CouponItem[]>([])
  const [loadingCoupons, setLoadingCoupons] = useState(false)
  const [couponsLoaded, setCouponsLoaded] = useState(false)
  const [couponCode, setCouponCode] = useState("")
  const [couponType, setCouponType] = useState<"percentage" | "fixed">("percentage")
  const [couponValue, setCouponValue] = useState("")
  const [couponMinOrder, setCouponMinOrder] = useState("")
  const [couponMaxUses, setCouponMaxUses] = useState("")
  const [couponExpires, setCouponExpires] = useState("")
  const [couponScope, setCouponScope] = useState<"all" | "specific">("all")
  const [couponCourseIds, setCouponCourseIds] = useState<string[]>([])
  const [creatingCoupon, setCreatingCoupon] = useState(false)

  // SMS State (No 5-SMS cap, supports custom numbers or course students)
  const [smsTargetMode, setSmsTargetMode] = useState<"manual" | "course">("manual")
  const [smsCourseId, setSmsCourseId] = useState("")
  const [smsRecipients, setSmsRecipients] = useState("")
  const [smsMessage, setSmsMessage] = useState("")
  const [smsConfirm, setSmsConfirm] = useState(false)
  const [smsPreview, setSmsPreview] = useState<any>(null)
  const [sendingSms, setSendingSms] = useState(false)

  // Image Popup State
  const [popupImageUrl, setPopupImageUrl] = useState("")
  const [popupLinkUrl, setPopupLinkUrl] = useState("")
  const [popupActive, setPopupActive] = useState(false)
  const [savingPopup, setSavingPopup] = useState(false)
  const [popupLoaded, setPopupLoaded] = useState(false)

  // Nagad Manual Approval State
  const [nagadOrders, setNagadOrders] = useState<any[]>([])
  const [loadingNagad, setLoadingNagad] = useState(false)
  const [nagadLoaded, setNagadLoaded] = useState(false)
  const [nagadBusyId, setNagadBusyId] = useState<string | null>(null)

  const fetchNagadOrders = useCallback(async () => {
    setLoadingNagad(true)
    try {
      const res = await fetch("/api/v1/manage/nagad", { cache: "no-store" })
      const data = await res.json()
      if (res.ok && data.success) {
        setNagadOrders(data.orders || [])
      }
      setNagadLoaded(true)
    } catch {
      toast.error("নগদ পেমেন্ট তালিকা লোড করা যায়নি।")
    } finally {
      setLoadingNagad(false)
    }
  }, [])

  const handleNagadAction = async (orderId: string, action: "approve" | "reject") => {
    setNagadBusyId(orderId)
    try {
      const res = await fetch("/api/v1/manage/nagad", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, action }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "অপারেশন ব্যর্থ হয়েছে।")
      toast.success(data.message)
      fetchNagadOrders()
    } catch (err: any) {
      toast.error(err?.message || "সমস্যা হয়েছে।")
    } finally {
      setNagadBusyId(null)
    }
  }

  // Waitroom (Facebook Group Requests & Material Delivery Addresses)
  const [waitroomItems, setWaitroomItems] = useState<any[]>([])
  const [loadingWaitroom, setLoadingWaitroom] = useState(false)
  const [waitroomLoaded, setWaitroomLoaded] = useState(false)
  const [waitroomBusyId, setWaitroomBusyId] = useState<string | null>(null)

  const fetchWaitroom = useCallback(async () => {
    setLoadingWaitroom(true)
    try {
      const res = await fetch("/api/v1/manage/waitroom", { cache: "no-store" })
      const data = await res.json()
      if (res.ok && data.success) {
        setWaitroomItems(data.items || [])
      }
      setWaitroomLoaded(true)
    } catch {
      toast.error("ওয়েটরুম তথ্য লোড করা যায়নি।")
    } finally {
      setLoadingWaitroom(false)
    }
  }, [])

  const handleWaitroomAction = async (id: string, status: "approved" | "rejected") => {
    setWaitroomBusyId(id)
    try {
      const res = await fetch("/api/v1/manage/waitroom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error)
      toast.success(data.message)
      fetchWaitroom()
    } catch (err: any) {
      toast.error(err?.message || "আপডেট ব্যর্থ হয়েছে।")
    } finally {
      setWaitroomBusyId(null)
    }
  }

  // Others / Smart Study Admin Settings
  const [ssEnabled, setSsEnabled] = useState(true)
  const [ssExamLabel, setSsExamLabel] = useState("SSC 2027 সম্ভাব্য বোর্ড পরীক্ষা")
  const [ssExamDate, setSsExamDate] = useState("2027-02-15")
  const [ssDailyTarget, setSsDailyTarget] = useState("2")
  const [ssPriorityOrder, setSsPriorityOrder] = useState("গণিত, উচ্চতর গণিত, পদার্থবিজ্ঞান, রসায়ন")
  const [ssStudyTip, setSsStudyTip] = useState("")
  const [ssTotalPlans, setSsTotalPlans] = useState(0)
  const [ssLoaded, setSsLoaded] = useState(false)
  const [savingSs, setSavingSs] = useState(false)

  const fetchSmartStudySettings = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/manage/smart-study", { cache: "no-store" })
      const data = await res.json()
      if (res.ok && data.success && data.settings) {
        setSsEnabled(data.settings.enabled !== false)
        setSsExamLabel(data.settings.defaultExamLabel || "")
        setSsExamDate(data.settings.defaultExamDate || "2027-02-15")
        setSsDailyTarget(String(data.settings.defaultDailyTarget || 2))
        setSsPriorityOrder(data.settings.priorityOrder || "")
        setSsStudyTip(data.settings.studyTip || "")
        setSsTotalPlans(Number(data.totalPlans || 0))
        setSsLoaded(true)
      }
    } catch {
      toast.error("স্মার্ট স্টাডি সেটিংস লোড করা যায়নি।")
    }
  }, [])

  const handleSaveSmartStudy = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSs(true)
    try {
      const res = await fetch("/api/v1/manage/smart-study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: ssEnabled,
          defaultExamLabel: ssExamLabel.trim(),
          defaultExamDate: ssExamDate.trim(),
          defaultDailyTarget: Number(ssDailyTarget || 2),
          priorityOrder: ssPriorityOrder.trim(),
          studyTip: ssStudyTip.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error)
      toast.success(data.message)
    } catch (err: any) {
      toast.error(err?.message || "সেভ করা যায়নি।")
    } finally {
      setSavingSs(false)
    }
  }

  const fetchPopup = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/manage/popup", { cache: "no-store" })
      const data = await res.json()
      if (res.ok && data.success && data.popup) {
        setPopupImageUrl(data.popup.imageUrl || "")
        setPopupLinkUrl(data.popup.linkUrl || "")
        setPopupActive(Boolean(data.popup.isActive))
      }
      setPopupLoaded(true)
    } catch {
      // ignore
    }
  }, [])

  const handleSavePopup = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingPopup(true)
    try {
      const res = await fetch("/api/v1/manage/popup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl: popupImageUrl.trim(),
          linkUrl: popupLinkUrl.trim(),
          isActive: popupActive,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "সেভ করা যায়নি।")
      toast.success("ইমেজ পপআপ সেটিংস সংরক্ষণ করা হয়েছে!")
    } catch (err: any) {
      toast.error(err?.message || "সমস্যা হয়েছে।")
    } finally {
      setSavingPopup(false)
    }
  }

  const fetchCourses = useCallback(async () => {
    setLoadingCourses(true)
    try {
      const res = await fetch("/api/v1/manage/courses?limit=100")
      const data = await res.json()
      if (data.success && Array.isArray(data.courses)) {
        setCourses(data.courses)
        setCoursesLoaded(true)
      }
    } catch {
      toast.error("কোর্স তালিকা লোড করতে সমস্যা হয়েছে।")
    } finally {
      setLoadingCourses(false)
    }
  }, [])

  const fetchReports = useCallback(async () => {
    setLoadingReports(true)
    try {
      const res = await fetch("/api/v1/manage/reports?limit=50")
      const data = await res.json()
      if (data.success && Array.isArray(data.reports)) {
        setReports(data.reports)
        setReportsLoaded(true)
      }
    } catch {
      toast.error("রিপোর্ট লোড করতে সমস্যা হয়েছে।")
    } finally {
      setLoadingReports(false)
    }
  }, [])

  const fetchComments = useCallback(async () => {
    setLoadingComments(true)
    try {
      const res = await fetch("/api/v1/manage/comments?limit=50")
      const data = await res.json()
      if (data.success && Array.isArray(data.comments)) {
        setComments(data.comments)
        setCommentsLoaded(true)
      }
    } catch {
      toast.error("কমেন্ট লোড করতে সমস্যা হয়েছে।")
    } finally {
      setLoadingComments(false)
    }
  }, [])

  const fetchBroadcasts = useCallback(async () => {
    setLoadingNotifs(true)
    try {
      const res = await fetch("/api/admin/notifications/send")
      const data = await res.json()
      if (data.success && Array.isArray(data.broadcasts)) {
        setBroadcasts(data.broadcasts.slice(0, 10))
        setNotifsLoaded(true)
      }
    } catch {
      toast.error("নোটিফিকেশন ইতিহাস লোড করতে সমস্যা হয়েছে।")
    } finally {
      setLoadingNotifs(false)
    }
  }, [])

  const fetchCoupons = useCallback(async () => {
    setLoadingCoupons(true)
    try {
      const res = await fetch("/api/v1/manage/coupons")
      const data = await res.json()
      if (data.success && Array.isArray(data.coupons)) {
        setCoupons(data.coupons)
        setCouponsLoaded(true)
      }
    } catch {
      toast.error("কুপন তালিকা লোড করতে সমস্যা হয়েছে।")
    } finally {
      setLoadingCoupons(false)
    }
  }, [])

  // Lazy-load only the active tab for instant speed
  useEffect(() => {
    if (activeTab === "homepage" && !coursesLoaded) fetchCourses()
    if (activeTab === "reports" && !reportsLoaded) fetchReports()
    if (activeTab === "comments" && !commentsLoaded) fetchComments()
    if (activeTab === "notifications" && !notifsLoaded) fetchBroadcasts()
    if (activeTab === "coupons") {
      if (!couponsLoaded) fetchCoupons()
      if (!coursesLoaded) fetchCourses()
    }
  }, [activeTab, coursesLoaded, reportsLoaded, commentsLoaded, notifsLoaded, couponsLoaded, fetchCourses, fetchReports, fetchComments, fetchBroadcasts, fetchCoupons])

  // Toggle course on homepage
  const handleToggleHomepage = async (course: HomepageCourseItem, checked: boolean) => {
    setSavingCourseId(course.id)
    setCourses((prev) =>
      prev.map((c) => (c.id === course.id ? { ...c, showOnHomepage: checked } : c))
    )
    try {
      const res = await fetch(`/api/v1/manage/courses/${course.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ showOnHomepage: checked }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "Update failed")
      toast.success(checked ? `"${course.title}" হোমপেজে যুক্ত হয়েছে।` : `"${course.title}" হোমপেজ থেকে সরানো হয়েছে।`)
    } catch (err: any) {
      setCourses((prev) =>
        prev.map((c) => (c.id === course.id ? { ...c, showOnHomepage: !checked } : c))
      )
      toast.error(err?.message || "আপডেট ব্যর্থ হয়েছে।")
    } finally {
      setSavingCourseId(null)
    }
  }

  const handleOrderChange = async (course: HomepageCourseItem, newOrder: number) => {
    setCourses((prev) =>
      prev.map((c) => (c.id === course.id ? { ...c, homepageOrder: newOrder } : c))
    )
    try {
      await fetch(`/api/v1/manage/courses/${course.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homepageOrder: newOrder }),
      })
      toast.success("অর্ডার সংরক্ষিত হয়েছে।")
    } catch {
      toast.error("অর্ডার আপডেট করতে সমস্যা হয়েছে।")
    }
  }

  // Report Actions
  const handleReportStatus = async (id: string, status: string) => {
    setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)))
    try {
      const res = await fetch("/api/v1/manage/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      })
      if (!res.ok) throw new Error()
      toast.success("রিপোর্ট স্ট্যাটাস আপডেট হয়েছে।")
    } catch {
      toast.error("রিপোর্ট আপডেট করা যায়নি।")
    }
  }

  const handleDeleteReport = async (id: string) => {
    setReports((prev) => prev.filter((r) => r.id !== id))
    try {
      await fetch(`/api/v1/manage/reports?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      toast.success("রিপোর্ট মুছে ফেলা হয়েছে।")
    } catch {
      toast.error("মুছে ফেলতে সমস্যা হয়েছে।")
    }
  }

  // Comment Actions
  const handleCommentStatus = async (id: string, status: string) => {
    setComments((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)))
    try {
      const res = await fetch("/api/v1/manage/comments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      })
      if (!res.ok) throw new Error()
      toast.success("কমেন্ট স্ট্যাটাস আপডেট হয়েছে।")
    } catch {
      toast.error("কমেন্ট আপডেট করা যায়নি।")
    }
  }

  const handleDeleteComment = async (id: string) => {
    setComments((prev) => prev.filter((c) => c.id !== id))
    try {
      await fetch(`/api/v1/manage/comments?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      toast.success("কমেন্ট মুছে ফেলা হয়েছে।")
    } catch {
      toast.error("মুছে ফেলতে সমস্যা হয়েছে।")
    }
  }

  // Notification Broadcast
  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!notifTitle.trim() || !notifMsg.trim()) return
    if (notifTarget === "specific" && !notifSpecificEmail.trim()) {
      toast.error("নির্দিষ্ট শিক্ষার্থীর ইমেইল লিখুন।")
      return
    }
    if (notifTarget === "bulk" && !notifBulkEmails.trim()) {
      toast.error("শিক্ষার্থীদের ইমেইল তালিকা লিখুন।")
      return
    }
    if (notifTarget === "course" && !notifCourseId) {
      toast.error("নির্দিষ্ট কোর্স নির্বাচন করুন।")
      return
    }
    if (notifChannels.length === 0) {
      toast.error("কমপক্ষে ১টি মাধ্যম (In-App / Email / SMS) নির্বাচন করুন।")
      return
    }
    setSendingNotif(true)
    try {
      const res = await fetch("/api/admin/notifications/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: notifTarget,
          specificEmail: notifTarget === "specific" ? notifSpecificEmail.trim() : undefined,
          bulkEmails: notifTarget === "bulk" ? notifBulkEmails.trim() : undefined,
          courseId: notifTarget === "course" ? notifCourseId : undefined,
          title: notifTitle.trim(),
          message: notifMsg.trim(),
          priority: "announcement",
          channels: notifChannels,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "Failed")
      toast.success("নোটিফিকেশন সফলভাবে পাঠানো হয়েছে।")
      setNotifTitle("")
      setNotifMsg("")
      setNotifSpecificEmail("")
      setNotifBulkEmails("")
      fetchBroadcasts()
    } catch (err: any) {
      toast.error(err?.message || "নোটিফিকেশন পাঠানো যায়নি।")
    } finally {
      setSendingNotif(false)
    }
  }

  const handleDeleteNotification = async (id: string) => {
    setBroadcasts((prev) => prev.filter((b) => b.id !== id))
    try {
      const res = await fetch(`/api/admin/notifications/send?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error()
      toast.success("নোটিফিকেশন মুছে ফেলা হয়েছে।")
    } catch {
      toast.error("নোটিফিকেশন মুছতে সমস্যা হয়েছে।")
      fetchBroadcasts()
    }
  }

  // Coupon Actions
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!couponCode.trim() || !couponValue) return
    if (couponScope === "specific" && couponCourseIds.length === 0) {
      toast.error("কমপক্ষে ১টি কোর্স নির্বাচন করুন অথবা 'সকল কোর্স' বাছুন।")
      return
    }
    setCreatingCoupon(true)
    try {
      const res = await fetch("/api/v1/manage/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponCode.trim().toUpperCase(),
          type: couponType,
          value: Number(couponValue) || 0,
          minOrderAmount: Number(couponMinOrder) || 0,
          maxUses: Number(couponMaxUses) || 0,
          expiresAt: couponExpires || null,
          active: true,
          applicableProducts: couponScope === "specific" ? couponCourseIds : [],
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "কুপন তৈরি করা যায়নি।")
      toast.success(`"${data.coupon.code}" কুপন কোড তৈরি হয়েছে!`)
      setCouponCode("")
      setCouponValue("")
      setCouponMinOrder("")
      setCouponMaxUses("")
      setCouponExpires("")
      setCouponCourseIds([])
      setCouponScope("all")
      fetchCoupons()
    } catch (err: any) {
      toast.error(err?.message || "কুপন তৈরিতে সমস্যা হয়েছে।")
    } finally {
      setCreatingCoupon(false)
    }
  }

  const handleToggleCoupon = async (c: CouponItem, checked: boolean) => {
    setCoupons((prev) => prev.map((item) => (item.id === c.id ? { ...item, active: checked } : item)))
    try {
      const res = await fetch("/api/v1/manage/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id, active: checked }),
      })
      if (!res.ok) throw new Error()
      toast.success(checked ? `"${c.code}" চালু করা হয়েছে।` : `"${c.code}" বন্ধ করা হয়েছে।`)
    } catch {
      toast.error("কুপন আপডেট ব্যর্থ হয়েছে।")
      fetchCoupons()
    }
  }

  const handleDeleteCoupon = async (id: string) => {
    setCoupons((prev) => prev.filter((c) => c.id !== id))
    try {
      await fetch(`/api/v1/manage/coupons?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      toast.success("কুপন মুছে ফেলা হয়েছে।")
    } catch {
      toast.error("কুপন মুছতে সমস্যা হয়েছে।")
      fetchCoupons()
    }
  }

  // Safe SMS Preview & Send (Max 5)
  const parsedSmsNumbers = smsRecipients
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)

  const handleSmsRequest = async (dryRun: boolean) => {
    if (smsTargetMode === "manual" && parsedSmsNumbers.length === 0) {
      toast.error("কমপক্ষে ১টি মোবাইল নম্বর দিন।")
      return
    }
    if (smsTargetMode === "course" && !smsCourseId) {
      toast.error("কোর্স নির্বাচন করুন।")
      return
    }
    if (!smsMessage.trim()) {
      toast.error("SMS বার্তা লিখুন।")
      return
    }
    if (!dryRun && !smsConfirm) {
      toast.error("পাঠানোর আগে নিশ্চিতকরণ চেকবক্সে টিক দিন।")
      return
    }
    setSendingSms(true)
    try {
      const res = await fetch("/api/v1/manage/sms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipients: smsTargetMode === "manual" ? parsedSmsNumbers : [],
          courseId: smsTargetMode === "course" ? smsCourseId : undefined,
          message: smsMessage.trim(),
          dryRun,
          confirmSend: !dryRun && smsConfirm,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "SMS error")
      if (data.dryRun) {
        setSmsPreview(data)
        toast.info(`প্রিভিউ প্রস্তুত: ${data.recipientCount}টি নম্বরে পাঠানো হবে (কোনো খরচ হয়নি)।`)
      } else {
        setSmsPreview(null)
        setSmsConfirm(false)
        toast.success(`${data.sentCount}/${data.total}টি নম্বরে SMS পাঠানো হয়েছে।`)
      }
    } catch (err: any) {
      toast.error(err?.message || "SMS প্রক্রিয়ায় সমস্যা হয়েছে।")
    } finally {
      setSendingSms(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-5 max-w-6xl mx-auto w-full pb-10">
      <Toaster richColors position="bottom-right" />

      {/* Header matching /dashboard theme */}
      <div className="rounded-xl sm:rounded-2xl border border-amber-500/25 bg-gradient-to-r from-amber-500/10 via-card to-emerald-500/10 p-3.5 sm:p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex size-10 sm:size-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <SettingsBoldDuotone size={24} color="#f59e0b" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-xl font-bold tracking-tight text-foreground">
                অ্যাডমিন কন্ট্রোল হাব
              </h1>
              <Badge variant="outline" className="text-[11px] font-bold border-amber-500/40 text-amber-600 dark:text-amber-400">
                Admin Only
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              এক জায়গা থেকেই হোমপেজ কোর্স, রিপোর্ট, কমেন্ট, নোটিফিকেশন এবং নিরাপদ টেস্ট SMS নিয়ন্ত্রণ করুন।
            </p>
          </div>
        </div>
      </div>

      {/* Unified Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          if (typeof v === "string") {
            setActiveTab(v)
            if (v === "popup" && !popupLoaded) fetchPopup()
            if (v === "nagad" && !nagadLoaded) fetchNagadOrders()
            if (v === "waitroom" && !waitroomLoaded) fetchWaitroom()
            if (v === "others" && !ssLoaded) fetchSmartStudySettings()
          }
        }}
        className="w-full space-y-4"
      >
        <TabsList className="w-full flex overflow-x-auto justify-start sm:grid sm:grid-cols-10 h-auto p-1 gap-1 rounded-xl">
          <TabsTrigger value="homepage" className="gap-1.5 shrink-0">
            <Home className="size-3.5" />
            <span>হোমপেজ কোর্স</span>
          </TabsTrigger>
          <TabsTrigger value="nagad" className="gap-1.5 shrink-0">
            <Wallet className="size-3.5 text-orange-500" />
            <span>নগদ পেমেন্ট</span>
          </TabsTrigger>
          <TabsTrigger value="waitroom" className="gap-1.5 shrink-0">
            <Users className="size-3.5 text-sky-500" />
            <span>ওয়েটরুম ও FB</span>
          </TabsTrigger>
          <TabsTrigger value="popup" className="gap-1.5 shrink-0">
            <ImageIcon className="size-3.5" />
            <span>ইমেজ পপআপ</span>
          </TabsTrigger>
          <TabsTrigger value="coupons" className="gap-1.5 shrink-0">
            <TicketPercent className="size-3.5" />
            <span>কুপন কোড</span>
          </TabsTrigger>
          <TabsTrigger value="reports" className="gap-1.5 shrink-0">
            <Flag className="size-3.5" />
            <span>রিপোর্ট</span>
          </TabsTrigger>
          <TabsTrigger value="comments" className="gap-1.5 shrink-0">
            <MessageSquare className="size-3.5" />
            <span>কমেন্ট</span>
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-1.5 shrink-0">
            <BellBoldDuotone size={15} />
            <span>নোটিফিকেশন</span>
          </TabsTrigger>
          <TabsTrigger value="sms" className="gap-1.5 shrink-0">
            <Smartphone className="size-3.5" />
            <span>SMS প্যানেল</span>
          </TabsTrigger>
          <TabsTrigger value="others" className="gap-1.5 shrink-0">
            <SlidersHorizontal className="size-3.5 text-emerald-500" />
            <span>অন্যান্য</span>
          </TabsTrigger>
        </TabsList>

        {/* Tab: Others (Smart Study Controls) */}
        <TabsContent value="others" className="mt-0 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <SlidersHorizontal className="size-4 text-emerald-500" />
                  অন্যান্য ও স্মার্ট স্টাডি কন্ট্রোল
                </CardTitle>
                <CardDescription className="text-xs">
                  শিক্ষার্থীদের স্মার্ট স্টাডি কাউন্টডাউন, ডিফল্ট পরীক্ষার তারিখ এবং বিষয়ভিত্তিক প্রায়োরিটি নিয়ন্ত্রণ করুন।
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-xs">
                সক্রিয় প্ল্যান: {ssTotalPlans}টি
              </Badge>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveSmartStudy} className="space-y-4">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ssEnabled}
                    onChange={(e) => setSsEnabled(e.target.checked)}
                    className="size-4 rounded border-border"
                  />
                  <span>স্মার্ট স্টাডি ফিচার চালু রাখুন</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">ডিফল্ট পরীক্ষার নাম</Label>
                    <Input
                      value={ssExamLabel}
                      onChange={(e) => setSsExamLabel(e.target.value)}
                      placeholder="SSC 2027 সম্ভাব্য বোর্ড পরীক্ষা"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">ডিফল্ট পরীক্ষার তারিখ</Label>
                    <Input
                      type="date"
                      value={ssExamDate}
                      onChange={(e) => setSsExamDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold">ডিফল্ট দৈনিক ক্লাস টার্গেট</Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={ssDailyTarget}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => setSsDailyTarget(e.target.value.replace(/[^\d]/g, ""))}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">প্রায়োরিটি বিষয়ের ক্রম (কমা দিয়ে)</Label>
                  <Input
                    value={ssPriorityOrder}
                    onChange={(e) => setSsPriorityOrder(e.target.value)}
                    placeholder="গণিত, উচ্চতর গণিত, পদার্থবিজ্ঞান, রসায়ন"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">স্টুডেন্ট গাইডলাইন / টিপস</Label>
                  <Textarea
                    rows={2}
                    value={ssStudyTip}
                    onChange={(e) => setSsStudyTip(e.target.value)}
                    placeholder="স্মার্ট স্টাডি পেজে প্রদর্শিত টিপস..."
                  />
                </div>

                <Button type="submit" disabled={savingSs} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5 cursor-pointer">
                  {savingSs ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                  <span>অন্যান্য সেটিংস সেভ করুন</span>
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Waitroom Facebook Requests & Material Delivery Addresses */}
        <TabsContent value="waitroom" className="mt-0 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="size-4 text-sky-500" />
                  ফেসবুক গ্রুপ রিকোয়েস্ট ও ডেলিভারি ঠিকানা
                </CardTitle>
                <CardDescription className="text-xs">
                  কোর্স ওয়েটরুম থেকে আসা সব ফেসবুক জয়েন রিকোয়েস্ট ও মেটেরিয়াল ডেলিভারি ঠিকানা।
                </CardDescription>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const addrs = waitroomItems.filter((x) => x.requestType === "delivery_address")
                    const headers = ["শিক্ষার্থী", "মোবাইল", "বিকল্প মোবাইল", "কোর্স", "বিভাগ", "জেলা", "উপজেলা", "বিস্তারিত ঠিকানা"]
                    const rows = addrs.map((a) => [
                      a.studentName,
                      a.studentPhone,
                      a.altPhone || "",
                      a.courseTitle,
                      a.division,
                      a.district,
                      a.upazila,
                      a.fullAddress,
                    ])
                    printColorfulPdfReport({
                      title: "মেটেরিয়াল ডেলিভারি ঠিকানা তালিকা",
                      subtitle: "কোর্স ওয়েটরুম থেকে সংগৃহীত ডেলিভারি ঠিকানা",
                      columns: headers,
                      rows,
                    })
                  }}
                  className="h-8 text-xs gap-1 cursor-pointer"
                >
                  <Download className="size-3.5" /> PDF
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const addrs = waitroomItems.filter((x) => x.requestType === "delivery_address")
                    const headers = ["শিক্ষার্থী", "মোবাইল", "বিকল্প মোবাইল", "কোর্স", "বিভাগ", "জেলা", "উপজেলা", "বিস্তারিত ঠিকানা"]
                    const rows = addrs.map((a) => [
                      a.studentName,
                      a.studentPhone,
                      a.altPhone || "",
                      a.courseTitle,
                      a.division,
                      a.district,
                      a.upazila,
                      a.fullAddress,
                    ])
                    downloadCsv(`utm-delivery-addresses-${new Date().toISOString().slice(0, 10)}`, headers, rows)
                  }}
                  className="h-8 text-xs gap-1 cursor-pointer"
                >
                  <Download className="size-3.5" /> CSV
                </Button>
                <Button variant="outline" size="icon-sm" onClick={fetchWaitroom} disabled={loadingWaitroom} className="cursor-pointer">
                  <RefreshCw className={`size-3.5 ${loadingWaitroom ? "animate-spin" : ""}`} />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingWaitroom && waitroomItems.length === 0 ? (
                <div className="py-10 flex justify-center">
                  <Loader2 className="size-6 animate-spin text-muted-foreground" />
                </div>
              ) : waitroomItems.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">এখনো কোনো রিকোয়েস্ট পাওয়া যায়নি।</p>
              ) : (
                waitroomItems.map((item) => (
                  <div key={item.id} className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {item.requestType === "facebook_group" ? (
                          <Badge className="bg-sky-500/15 text-sky-600 border-sky-500/30 text-[10px]">ফেসবুক গ্রুপ</Badge>
                        ) : (
                          <Badge className="bg-rose-500/15 text-rose-600 border-rose-500/30 text-[10px] gap-1">
                            <MapPin className="size-3" /> ডেলিভারি ঠিকানা
                          </Badge>
                        )}
                        <span className="text-xs font-bold text-foreground">{item.studentName}</span>
                        <span className="text-[11px] text-muted-foreground">({item.studentEmail})</span>
                      </div>
                      <Badge variant="outline" className="text-[10px]">{item.courseTitle}</Badge>
                    </div>

                    {item.requestType === "facebook_group" ? (
                      <div className="text-xs space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p>FB নাম: <strong>{item.facebookName}</strong></p>
                          {item.verificationCode && (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-mono text-[11px]">
                              {item.verificationCode}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <Badge variant="outline" className="text-[10px]">{item.status}</Badge>
                          {item.status !== "approved" && (
                            <Button
                              size="sm"
                              disabled={waitroomBusyId === item.id}
                              onClick={() => handleWaitroomAction(item.id, "approved")}
                              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                            >
                              Approve
                            </Button>
                          )}
                          {item.status !== "rejected" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={waitroomBusyId === item.id}
                              onClick={() => handleWaitroomAction(item.id, "rejected")}
                              className="h-7 text-xs text-rose-600 cursor-pointer"
                            >
                              Reject
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        <strong className="text-foreground">{item.division}, {item.district}, {item.upazila}</strong> — {item.fullAddress} (মোবাইল: {item.studentPhone}{item.altPhone ? `, বিকল্প: ${item.altPhone}` : ""})
                      </p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Nagad Payment Approval (Auto-Enrolls Courses on Approve) */}
        <TabsContent value="nagad" className="mt-0">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Wallet className="size-4 text-orange-500" />
                  নগদ (Nagad) পেমেন্ট অনুমোদন
                </CardTitle>
                <CardDescription className="text-xs">
                  Approve করলে শিক্ষার্থীর অর্ডারকৃত কোর্সগুলোতে স্বয়ংক্রিয়ভাবে অ্যাক্সেস যুক্ত হয়ে যাবে।
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={fetchNagadOrders} disabled={loadingNagad} className="gap-1.5 cursor-pointer">
                <RefreshCw className={`size-3.5 ${loadingNagad ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">রিফ্রেশ</span>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingNagad && nagadOrders.length === 0 ? (
                <div className="py-10 flex justify-center">
                  <Loader2 className="size-6 animate-spin text-muted-foreground" />
                </div>
              ) : nagadOrders.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">কোনো নগদ পেমেন্ট অর্ডার পাওয়া যায়নি।</p>
              ) : (
                nagadOrders.map((o) => {
                  const isPending = o.paymentStatus === "pending"
                  const isPaid = o.paymentStatus === "paid"
                  return (
                    <div
                      key={o.id}
                      className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-foreground">{o.invoiceNo}</span>
                            <Badge
                              className={
                                isPaid
                                  ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30 text-[10px]"
                                  : isPending
                                  ? "bg-amber-500/15 text-amber-600 border-amber-500/30 text-[10px]"
                                  : "bg-rose-500/15 text-rose-600 border-rose-500/30 text-[10px]"
                              }
                            >
                              {isPaid ? "অনুমোদিত (Paid)" : isPending ? "অপেক্ষমাণ (Pending)" : "বাতিল (Failed)"}
                            </Badge>
                          </div>
                          <p className="text-xs font-semibold text-foreground mt-1">
                            {o.customerName} <span className="text-muted-foreground font-normal">({o.customerEmail})</span>
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            প্রেরক নম্বর: <strong className="text-foreground font-mono">{o.senderNumber}</strong> • TrxID: <strong className="text-foreground font-mono">{o.manualTrxId}</strong>
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            কোর্স: {o.courses?.join(", ") || "—"}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                            ৳{Number(o.amount || 0).toLocaleString("en-IN")}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            {o.createdAt ? new Date(o.createdAt).toLocaleDateString("bn-BD") : ""}
                          </div>
                        </div>
                      </div>

                      {!isPaid && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            disabled={nagadBusyId === o.id}
                            onClick={() => handleNagadAction(o.id, "approve")}
                            className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 cursor-pointer"
                          >
                            {nagadBusyId === o.id ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCircle2 className="size-3.5" />}
                            <span>Approve ও কোর্স চালু করুন</span>
                          </Button>
                          {isPending && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={nagadBusyId === o.id}
                              onClick={() => handleNagadAction(o.id, "reject")}
                              className="h-8 text-xs text-rose-600 border-rose-500/30 hover:bg-rose-500/10 gap-1.5 cursor-pointer"
                            >
                              <XCircle className="size-3.5" />
                              <span>বাতিল করুন</span>
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Image-Only Popup Setting */}
        <TabsContent value="popup" className="mt-0">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ImageIcon className="size-4 text-sky-500" />
                হোমপেজ ইমেজ পপআপ সেটিংস (Image-Only Popup)
              </CardTitle>
              <CardDescription className="text-xs">
                শুধুমাত্র ইমেজ দিয়ে প্রফেশনাল অ্যানাউন্সমেন্ট পপআপ চালু বা বন্ধ করুন।
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSavePopup} className="space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/20 p-3">
                  <div>
                    <p className="text-xs font-bold text-foreground">পপআপ চালু করুন (Active)</p>
                    <p className="text-[11px] text-muted-foreground">চালু থাকলে হোমপেজ ভিজিটররা এই ইমেজ পপআপ দেখবে।</p>
                  </div>
                  <Switch checked={popupActive} onCheckedChange={setPopupActive} />
                </div>

                <MediaUploadField
                  label="পপআপ ইমেজ আপলোড বা URL"
                  accept="image/*"
                  mode="image"
                  url={popupImageUrl}
                  placeholder="https://res.cloudinary.com/... বা /media/offer.webp"
                  onUploaded={(res) => setPopupImageUrl(res.url)}
                  onUrlChange={setPopupImageUrl}
                  onClear={() => setPopupImageUrl("")}
                />

                <div className="space-y-1.5">
                  <Label htmlFor="popup-link-url" className="text-xs font-semibold">
                    ক্লিক করলে কোথায় যাবে (ঐচ্ছিক লিংক URL)
                  </Label>
                  <Input
                    id="popup-link-url"
                    placeholder="https://delowarsir.io/courses/..."
                    value={popupLinkUrl}
                    onChange={(e) => setPopupLinkUrl(e.target.value)}
                  />
                </div>

                {popupImageUrl.trim() && (
                  <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-1.5">
                    <span className="text-[11px] font-semibold text-muted-foreground block">প্রিভিউ:</span>
                    <img
                      src={popupImageUrl.trim()}
                      alt="Popup Preview"
                      className="max-h-52 w-auto rounded-lg border border-border object-contain"
                    />
                  </div>
                )}

                <Button type="submit" disabled={savingPopup} className="gap-2 cursor-pointer">
                  {savingPopup ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                  <span>পপআপ সেটিংস সেভ করুন</span>
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 1: Homepage Featured Courses */}
        <TabsContent value="homepage" className="mt-0">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <BookBookmarkBoldDuotone size={18} color="#10b981" />
                  হোমপেজে কোন কোন কোর্স দেখাবে
                </CardTitle>
                <CardDescription className="text-xs">
                  সুইচ অন করলে কোর্সটি হোমপেজে দেখাবে; অর্ডার নম্বর দিয়ে অবস্থান ঠিক করুন।
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={fetchCourses} disabled={loadingCourses} className="gap-1.5 cursor-pointer">
                <RefreshCw className={`size-3.5 ${loadingCourses ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">রিফ্রেশ</span>
              </Button>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {loadingCourses && courses.length === 0 ? (
                <div className="py-10 flex justify-center">
                  <Loader2 className="size-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
                courses.map((course) => (
                  <div
                    key={course.id}
                    style={{ contentVisibility: "auto" }}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-foreground truncate">{course.title}</p>
                        <Badge variant={course.status === "published" ? "default" : "secondary"} className="text-[10px]">
                          {course.status === "published" ? "Published" : "Draft"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                        ফি: {course.price === 0 ? "ফ্রি" : `৳${course.price}`}
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <Label htmlFor={`order-${course.id}`} className="text-xs text-muted-foreground">
                          ক্রম:
                        </Label>
                        <Input
                          id={`order-${course.id}`}
                          type="number"
                          defaultValue={course.homepageOrder}
                          onBlur={(e) => {
                            const val = parseInt(e.target.value || "0", 10)
                            if (val !== course.homepageOrder) handleOrderChange(course, val)
                          }}
                          className="w-16 h-8 text-xs text-center tabular-nums"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={course.showOnHomepage}
                          disabled={savingCourseId === course.id}
                          onCheckedChange={(checked) => handleToggleHomepage(course, checked)}
                        />
                        <span className="text-xs font-medium w-16">
                          {course.showOnHomepage ? "হোমপেজে" : "লুকানো"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Reports */}
        <TabsContent value="reports" className="mt-0">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <QuestionCircleBoldDuotone size={18} color="#f43f5e" />
                  শিক্ষার্থীদের লেকচার রিপোর্ট
                </CardTitle>
                <CardDescription className="text-xs">
                  ভিডিও, অডিও বা নোট সংক্রান্ত রিপোর্টগুলো দ্রুত সমাধান করুন।
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={fetchReports} disabled={loadingReports} className="gap-1.5 cursor-pointer">
                <RefreshCw className={`size-3.5 ${loadingReports ? "animate-spin" : ""}`} />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingReports && reports.length === 0 ? (
                <div className="py-10 flex justify-center">
                  <Loader2 className="size-6 animate-spin text-muted-foreground" />
                </div>
              ) : reports.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">কোনো রিপোর্ট পাওয়া যায়নি।</p>
              ) : (
                reports.map((r) => (
                  <div
                    key={r.id}
                    style={{ contentVisibility: "auto" }}
                    className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-foreground">{r.lessonTitle}</p>
                        <p className="text-xs text-muted-foreground">
                          {r.courseTitle} • {r.studentName} ({r.studentEmail})
                        </p>
                      </div>
                      <Badge variant={r.status === "resolved" ? "default" : "outline"} className="text-[11px]">
                        {r.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-foreground/90 bg-background/70 rounded-lg p-2.5 border border-border/50">
                      {r.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button size="sm" variant="outline" onClick={() => handleReportStatus(r.id, "resolved")} className="h-8 text-xs gap-1 text-emerald-600 cursor-pointer">
                        <CheckCircle2 className="size-3.5" />
                        সমাধান হয়েছে
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleReportStatus(r.id, "in-progress")} className="h-8 text-xs cursor-pointer">
                        চলমান
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDeleteReport(r.id)} className="h-8 text-xs text-destructive hover:bg-destructive/10 ml-auto cursor-pointer">
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Comments */}
        <TabsContent value="comments" className="mt-0">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base">লেকচার কমেন্ট মডারেশন</CardTitle>
                <CardDescription className="text-xs">সব ক্লাসের কমেন্ট দেখুন ও নিয়ন্ত্রণ করুন।</CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={fetchComments} disabled={loadingComments} className="gap-1.5 cursor-pointer">
                <RefreshCw className={`size-3.5 ${loadingComments ? "animate-spin" : ""}`} />
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingComments && comments.length === 0 ? (
                <div className="py-10 flex justify-center">
                  <Loader2 className="size-6 animate-spin text-muted-foreground" />
                </div>
              ) : comments.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">কোনো কমেন্ট পাওয়া যায়নি।</p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    style={{ contentVisibility: "auto" }}
                    className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground">
                        {c.authorName} <span className="text-muted-foreground font-normal">• {c.courseTitle}</span>
                      </p>
                      <Badge variant="outline" className="text-[10px]">
                        {c.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-foreground/90">{c.content}</p>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleCommentStatus(c.id, "approved")} className="h-7 text-xs cursor-pointer">
                        Approve
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleCommentStatus(c.id, "flagged")} className="h-7 text-xs cursor-pointer">
                        Flag
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDeleteComment(c.id)} className="h-7 text-xs text-destructive hover:bg-destructive/10 ml-auto cursor-pointer">
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 4: Notifications (All, Specific Student, Bulk + Delete) */}
        <TabsContent value="notifications" className="mt-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <BellBoldDuotone size={18} color="#3b82f6" />
                শিক্ষার্থীদের নোটিফিকেশন পাঠান
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSendNotification} className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "all", label: "সকল শিক্ষার্থী" },
                    { id: "course", label: "নির্দিষ্ট কোর্সের শিক্ষার্থী" },
                    { id: "specific", label: "নির্দিষ্ট শিক্ষার্থী (১ জন)" },
                    { id: "bulk", label: "একাধিক ইমেইল" },
                  ].map((t) => (
                    <Button
                      key={t.id}
                      type="button"
                      size="sm"
                      variant={notifTarget === t.id ? "default" : "outline"}
                      onClick={() => {
                        setNotifTarget(t.id as "all" | "specific" | "bulk" | "course")
                        if (t.id === "course" && !coursesLoaded) fetchCourses()
                      }}
                      className="rounded-full text-xs cursor-pointer"
                    >
                      {t.label}
                    </Button>
                  ))}
                </div>

                {notifTarget === "course" && (
                  <select
                    value={notifCourseId}
                    onChange={(e) => setNotifCourseId(e.target.value)}
                    required
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="">কোর্স নির্বাচন করুন...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-xs">
                  <span className="font-semibold text-foreground">মাধ্যম:</span>
                  {(
                    [
                      { id: "in_app", label: "ড্যাশবোর্ড নোটিফিকেশন" },
                      { id: "email", label: "ইমেইল (Email)" },
                      { id: "sms", label: "SMS" },
                    ] as const
                  ).map((ch) => (
                    <label key={ch.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <Checkbox
                        checked={notifChannels.includes(ch.id)}
                        onCheckedChange={(checked) => {
                          setNotifChannels((prev) =>
                            checked ? [...prev, ch.id] : prev.filter((x) => x !== ch.id),
                          )
                        }}
                      />
                      <span>{ch.label}</span>
                    </label>
                  ))}
                </div>

                {notifTarget === "specific" && (
                  <Input
                    type="email"
                    placeholder="নির্দিষ্ট শিক্ষার্থীর ইমেইল (যেমন: student@gmail.com)..."
                    value={notifSpecificEmail}
                    onChange={(e) => setNotifSpecificEmail(e.target.value)}
                    required
                  />
                )}

                {notifTarget === "bulk" && (
                  <Textarea
                    rows={2}
                    placeholder="কমা বা নতুন লাইনে ইমেইলগুলো লিখুন..."
                    value={notifBulkEmails}
                    onChange={(e) => setNotifBulkEmails(e.target.value)}
                    required
                  />
                )}

                <Input
                  placeholder="নোটিফিকেশনের শিরোনাম..."
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  required
                />
                <Textarea
                  placeholder="বিস্তারিত বার্তা লিখুন..."
                  rows={3}
                  value={notifMsg}
                  onChange={(e) => setNotifMsg(e.target.value)}
                  required
                />
                <Button type="submit" disabled={sendingNotif} className="gap-2 cursor-pointer">
                  {sendingNotif ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  <span>নোটিফিকেশন পাঠান</span>
                </Button>
              </form>
            </CardContent>
          </Card>

          {broadcasts.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">সাম্প্রতিক নোটিফিকেশন ({broadcasts.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {broadcasts.map((b) => (
                  <div key={b.id} className="flex items-start justify-between gap-2 rounded-lg border border-border/60 p-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">{b.title}</p>
                      <p className="text-muted-foreground mt-0.5">{b.message}</p>
                    </div>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => handleDeleteNotification(b.id)}
                      className="text-destructive hover:bg-destructive/10 shrink-0 cursor-pointer"
                      title="নোটিফিকেশন মুছুন"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Tab 6: Coupons (Single Course / All Courses) */}
        <TabsContent value="coupons" className="mt-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <TicketPercent className="size-4 text-emerald-500" />
                নতুন কুপন কোড তৈরি করুন
              </CardTitle>
              <CardDescription className="text-xs">
                একটি নির্দিষ্ট কোর্স অথবা সকল কোর্সের জন্য ডিসকাউন্ট কুপন তৈরি করুন।
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCoupon} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-xs">কুপন কোড</Label>
                    <Input
                      placeholder="যেমন: EID20"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      className="uppercase font-mono"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">ডিসকাউন্টের ধরন</Label>
                    <div className="flex gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={couponType === "percentage" ? "default" : "outline"}
                        onClick={() => setCouponType("percentage")}
                        className="flex-1 h-9 text-xs cursor-pointer"
                      >
                        শতাংশ (%)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={couponType === "fixed" ? "default" : "outline"}
                        onClick={() => setCouponType("fixed")}
                        className="flex-1 h-9 text-xs cursor-pointer"
                      >
                        নির্দিষ্ট (৳)
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">পরিমাণ ({couponType === "percentage" ? "%" : "৳"})</Label>
                    <Input
                      type="number"
                      min="1"
                      placeholder={couponType === "percentage" ? "20" : "500"}
                      value={couponValue}
                      onChange={(e) => setCouponValue(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-xs">সর্বনিম্ন অর্ডার (৳, ঐচ্ছিক)</Label>
                    <Input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={couponMinOrder}
                      onChange={(e) => setCouponMinOrder(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">সর্বোচ্চ ব্যবহার (0 = সীমাহীন)</Label>
                    <Input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={couponMaxUses}
                      onChange={(e) => setCouponMaxUses(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">মেয়াদ শেষের তারিখ (ঐচ্ছিক)</Label>
                    <Input
                      type="date"
                      value={couponExpires}
                      onChange={(e) => setCouponExpires(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <Label className="text-xs font-semibold">কোন কোর্সে প্রযোজ্য হবে?</Label>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={couponScope === "all" ? "default" : "outline"}
                      onClick={() => setCouponScope("all")}
                      className="rounded-full text-xs cursor-pointer"
                    >
                      সকল কোর্সের জন্য
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={couponScope === "specific" ? "default" : "outline"}
                      onClick={() => setCouponScope("specific")}
                      className="rounded-full text-xs cursor-pointer"
                    >
                      নির্দিষ্ট কোর্স বেছে নিন
                    </Button>
                  </div>
                  {couponScope === "specific" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto rounded-lg border border-border/70 p-2.5 bg-muted/20">
                      {courses.map((c) => {
                        const checked = couponCourseIds.includes(c.id)
                        return (
                          <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer py-0.5">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) =>
                                setCouponCourseIds((prev) =>
                                  v ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                                )
                              }
                            />
                            <span className="truncate">{c.title}</span>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>

                <Button type="submit" disabled={creatingCoupon} className="gap-1.5 cursor-pointer">
                  {creatingCoupon ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                  <span>কুপন তৈরি করুন</span>
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="text-sm">সকল কুপন ({coupons.length})</CardTitle>
              <Button variant="outline" size="sm" onClick={fetchCoupons} disabled={loadingCoupons} className="cursor-pointer">
                <RefreshCw className={`size-3.5 ${loadingCoupons ? "animate-spin" : ""}`} />
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {coupons.length === 0 ? (
                <p className="text-xs text-muted-foreground py-6 text-center">কোনো কুপন পাওয়া যায়নি।</p>
              ) : (
                coupons.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 p-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-foreground">{c.code}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {c.type === "percentage" ? `${c.value}% ছাড়` : `৳${c.value} ছাড়`}
                        </Badge>
                        <Badge variant={c.active ? "default" : "secondary"} className="text-[10px]">
                          {c.active ? "সক্রিয়" : "বন্ধ"}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground">
                        ব্যবহার: {c.usageCount}/{c.maxUses || "∞"} •{" "}
                        {c.applicableProducts.length > 0
                          ? `${c.applicableProducts.length}টি নির্দিষ্ট কোর্স`
                          : "সকল কোর্স"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 self-end sm:self-center">
                      <Switch checked={c.active} onCheckedChange={(v) => handleToggleCoupon(c, v)} />
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => handleDeleteCoupon(c.id)}
                        className="text-destructive hover:bg-destructive/10 cursor-pointer"
                        title="কুপন মুছুন"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 5: SMS Panel (Per-Number or Course-Wide, Preview before send) */}
        <TabsContent value="sms" className="mt-0">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheckBoldDuotone size={18} color="#10b981" />
                শিক্ষার্থী ও কোর্স ভিত্তিক SMS প্যানেল
              </CardTitle>
              <CardDescription className="text-xs">
                নির্দিষ্ট মোবাইল নম্বর অথবা নির্দিষ্ট কোর্সের সব এনরোল্ড শিক্ষার্থীকে নিরাপদে SMS পাঠান।
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={smsTargetMode === "manual" ? "default" : "outline"}
                  onClick={() => {
                    setSmsTargetMode("manual")
                    setSmsPreview(null)
                  }}
                  className="rounded-full text-xs cursor-pointer"
                >
                  নির্দিষ্ট নম্বরসমূহ
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={smsTargetMode === "course" ? "default" : "outline"}
                  onClick={() => {
                    setSmsTargetMode("course")
                    setSmsPreview(null)
                    if (!coursesLoaded) fetchCourses()
                  }}
                  className="rounded-full text-xs cursor-pointer"
                >
                  নির্দিষ্ট কোর্সের শিক্ষার্থী
                </Button>
              </div>

              {smsTargetMode === "course" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="sms-course-select" className="text-xs font-semibold">
                    কোর্স নির্বাচন করুন
                  </Label>
                  <select
                    id="sms-course-select"
                    value={smsCourseId}
                    onChange={(e) => {
                      setSmsCourseId(e.target.value)
                      setSmsPreview(null)
                    }}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm"
                  >
                    <option value="">কোর্স নির্বাচন করুন...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="sms-recipients" className="text-xs font-semibold">
                      প্রাপকের মোবাইল নম্বর (কমা বা স্পেস দিয়ে আলাদা করুন)
                    </Label>
                    <Badge variant="outline" className="text-[11px] tabular-nums">
                      {parsedSmsNumbers.length} নম্বর
                    </Badge>
                  </div>
                  <Input
                    id="sms-recipients"
                    placeholder="017XXXXXXXX, 018XXXXXXXX"
                    value={smsRecipients}
                    onChange={(e) => {
                      setSmsRecipients(e.target.value)
                      setSmsPreview(null)
                    }}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="sms-msg" className="text-xs font-semibold">
                    SMS বার্তা
                  </Label>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {smsMessage.length} / 320
                  </span>
                </div>
                <Textarea
                  id="sms-msg"
                  rows={3}
                  maxLength={320}
                  placeholder="আপনার SMS বার্তা লিখুন..."
                  value={smsMessage}
                  onChange={(e) => setSmsMessage(e.target.value)}
                />
              </div>

              {smsPreview && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                  <p className="font-semibold">প্রিভিউ (কোনো SMS পাঠানো হয়নি):</p>
                  <p>নম্বরসমূহ ({smsPreview.recipientCount}): {smsPreview.recipients?.join(", ")}</p>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <Checkbox
                  id="sms-confirm"
                  checked={smsConfirm}
                  onCheckedChange={(v) => setSmsConfirm(Boolean(v))}
                />
                <Label htmlFor="sms-confirm" className="text-xs cursor-pointer">
                  আমি নিশ্চিত যে নির্বাচিত প্রাপকদের কাছে SMS পাঠাতে চাই।
                </Label>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleSmsRequest(true)}
                  disabled={
                    sendingSms ||
                    !smsMessage.trim() ||
                    (smsTargetMode === "manual" ? parsedSmsNumbers.length === 0 : !smsCourseId)
                  }
                  className="gap-1.5 cursor-pointer"
                >
                  <Eye className="size-4" />
                  <span>প্রিভিউ (0 Cost)</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => handleSmsRequest(false)}
                  disabled={
                    sendingSms ||
                    !smsConfirm ||
                    !smsMessage.trim() ||
                    (smsTargetMode === "manual" ? parsedSmsNumbers.length === 0 : !smsCourseId)
                  }
                  className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                >
                  {sendingSms ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  <span>SMS পাঠান</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
