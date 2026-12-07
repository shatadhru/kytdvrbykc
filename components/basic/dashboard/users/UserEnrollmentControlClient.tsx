"use client"

import React, { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
  UserRoundedBoldDuotone,
  ShieldCheckBoldDuotone,
  BookBookmarkBoldDuotone,
  BellBoldDuotone,
} from "solar-icon-set"
import {
  Search,
  Ban,
  CheckCircle2,
  Plus,
  Trash2,
  PauseCircle,
  PlayCircle,
  Loader2,
  RefreshCw,
  Smartphone,
  GraduationCap,
  UserCog,
  KeyRound,
  Download,
  FileSpreadsheet,
  FileText,
} from "lucide-react"
import { Toaster, toast } from "sonner"
import { downloadCsv, downloadJson, printColorfulPdfReport } from "@/lib/exportUtils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface UserEnrollment {
  enrollmentId: string
  courseId: string
  courseTitle: string
  courseSlug: string
  status: string
  enrolledAt: string
  completedCount: number
  totalLessons: number
  progressPercent: number
}

interface ManagedUser {
  id: string
  name: string
  email: string
  phone: string
  sscBatch?: string
  hscBatch?: string
  emailVerified?: boolean
  role: string
  isBanned: boolean
  banReason: string
  createdAt: string
  enrollments: UserEnrollment[]
}

interface CourseOption {
  id: string
  title: string
}

export function UserEnrollmentControlClient() {
  const [users, setUsers] = useState<ManagedUser[]>([])
  const [courses, setCourses] = useState<CourseOption[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalDocs, setTotalDocs] = useState(0)

  const [enrollingUserId, setEnrollingUserId] = useState<string | null>(null)
  const [selectedCourseByUser, setSelectedCourseByUser] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [exportingKey, setExportingKey] = useState<string | null>(null)

  const handleExport = async (
    type: "users" | "enrollments" | "transactions",
    format: "pdf" | "csv" | "json",
  ) => {
    const key = `${type}-${format}`
    setExportingKey(key)
    try {
      const res = await fetch(`/api/v1/manage/exports?type=${type}`, { cache: "no-store" })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "এক্সপোর্ট ব্যর্থ হয়েছে।")
      const rows = Array.isArray(data.rows) ? data.rows : []

      if (format === "json") {
        downloadJson(`utm-${type}-${new Date().toISOString().slice(0, 10)}`, rows)
        toast.success("JSON ফাইল ডাউনলোড হয়েছে।")
        return
      }

      if (type === "users") {
        const headers = ["নাম", "ইমেইল", "মোবাইল", "SSC ব্যাচ", "HSC ব্যাচ", "স্ট্যাটাস", "এনরোল্ড কোর্সসমূহ"]
        const tableRows = rows.map((r: any) => [
          r.name,
          r.email,
          r.phone || "—",
          r.sscBatch || "—",
          r.hscBatch || "—",
          r.isBanned ? "ব্যানড" : "সক্রিয়",
          r.courses,
        ])
        if (format === "csv") {
          downloadCsv(`utm-users-${new Date().toISOString().slice(0, 10)}`, headers, tableRows)
          toast.success("শিক্ষার্থী CSV ডাউনলোড হয়েছে।")
        } else {
          printColorfulPdfReport({
            title: "শিক্ষার্থী ও ব্যাচ তালিকা (User Management Report)",
            subtitle: "SSC, HSC ব্যাচ ও এনরোল্ড কোর্সের পূর্ণাঙ্গ তালিকা",
            accentGradient: "linear-gradient(135deg, #4f46e5 0%, #0284c7 100%)",
            summaryCards: [
              { label: "মোট শিক্ষার্থী", value: String(rows.length), color: "#4f46e5" },
              {
                label: "এনরোল্ড শিক্ষার্থী",
                value: String(rows.filter((r: any) => r.courseCount > 0).length),
                color: "#059669",
              },
              {
                label: "ব্যানড অ্যাকাউন্ট",
                value: String(rows.filter((r: any) => r.isBanned).length),
                color: "#dc2626",
              },
            ],
            columns: headers,
            rows: tableRows,
          })
        }
      } else if (type === "enrollments") {
        const headers = ["শিক্ষার্থী", "ইমেইল", "মোবাইল", "SSC / HSC", "কোর্সের নাম", "স্ট্যাটাস", "অগ্রগতি", "তারিখ"]
        const tableRows = rows.map((r: any) => [
          r.studentName,
          r.studentEmail,
          r.phone || "—",
          `${r.sscBatch || "—"} / ${r.hscBatch || "—"}`,
          r.courseTitle,
          r.status,
          `${r.progressPercent}%`,
          r.enrolledAt ? new Date(r.enrolledAt).toLocaleDateString("bn-BD") : "—",
        ])
        if (format === "csv") {
          downloadCsv(`utm-enrollments-${new Date().toISOString().slice(0, 10)}`, headers, tableRows)
          toast.success("এনরোলমেন্ট CSV ডাউনলোড হয়েছে।")
        } else {
          printColorfulPdfReport({
            title: "কোর্স এনরোলমেন্ট রিপোর্ট",
            subtitle: "সকল শিক্ষার্থীর কোর্স ভর্তি ও অগ্রগতির তথ্য",
            accentGradient: "linear-gradient(135deg, #059669 0%, #10b981 100%)",
            summaryCards: [
              { label: "মোট এনরোলমেন্ট", value: String(rows.length), color: "#059669" },
              {
                label: "সক্রিয়",
                value: String(rows.filter((r: any) => r.status === "active").length),
                color: "#0284c7",
              },
            ],
            columns: headers,
            rows: tableRows,
          })
        }
      } else {
        const headers = ["ইনভয়েস", "শিক্ষার্থী", "ইমেইল", "মোবাইল", "কোর্স", "পরিমাণ (BDT)", "মাধ্যম", "স্ট্যাটাস", "TrxID", "তারিখ"]
        const tableRows = rows.map((r: any) => [
          r.invoiceNo,
          r.customerName,
          r.customerEmail,
          r.phone || "—",
          r.courses || "—",
          `৳${Number(r.amount || 0).toLocaleString("en-IN")}`,
          String(r.paymentMethod || "").toUpperCase(),
          r.paymentStatus,
          r.trxId || "—",
          r.createdAt ? new Date(r.createdAt).toLocaleDateString("bn-BD") : "—",
        ])
        const totalPaid = rows
          .filter((r: any) => r.paymentStatus === "paid")
          .reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0)
        if (format === "csv") {
          downloadCsv(`utm-transactions-${new Date().toISOString().slice(0, 10)}`, headers, tableRows)
          toast.success("ট্রানজেকশন CSV ডাউনলোড হয়েছে।")
        } else {
          printColorfulPdfReport({
            title: "ক্যাশ ও পেমেন্ট ট্রানজেকশন রিপোর্ট",
            subtitle: "সকল সফল, অপেক্ষমাণ ও ব্যর্থ লেনদেনের রঙিন হিসাব বিবরণী",
            accentGradient: "linear-gradient(135deg, #0f766e 0%, #059669 100%)",
            summaryCards: [
              { label: "মোট লেনদেন", value: String(rows.length), color: "#0284c7" },
              { label: "মোট প্রাপ্ত ক্যাশ", value: `৳${totalPaid.toLocaleString("en-IN")}`, color: "#059669" },
              {
                label: "সফল পেমেন্ট",
                value: String(rows.filter((r: any) => r.paymentStatus === "paid").length),
                color: "#16a34a",
              },
            ],
            columns: headers,
            rows: tableRows,
          })
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "ডাউনলোড করতে সমস্যা হয়েছে।")
    } finally {
      setExportingKey(null)
    }
  }

  // Profile & Password Edit Modal State
  const [editUser, setEditUser] = useState<ManagedUser | null>(null)
  const [editName, setEditName] = useState("")
  const [editPhone, setEditPhone] = useState("")
  const [editSsc, setEditSsc] = useState("")
  const [editHsc, setEditHsc] = useState("")
  const [editRole, setEditRole] = useState("user")
  const [editVerified, setEditVerified] = useState(false)
  const [editPassword, setEditPassword] = useState("")
  const [savingProfile, setSavingProfile] = useState(false)

  const openEditModal = (u: ManagedUser) => {
    setEditUser(u)
    setEditName(u.name || "")
    setEditPhone(u.phone || "")
    setEditSsc(u.sscBatch || "")
    setEditHsc(u.hscBatch || "")
    setEditRole(u.role || "user")
    setEditVerified(Boolean(u.emailVerified))
    setEditPassword("")
  }

  const handleSaveUserProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editUser) return
    setSavingProfile(true)
    try {
      const res = await fetch("/api/v1/manage/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editUser.id,
          name: editName,
          phone: editPhone,
          sscBatch: editSsc,
          hscBatch: editHsc,
          role: editRole,
          emailVerified: editVerified,
          ...(editPassword.trim() ? { newPassword: editPassword.trim() } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "আপডেট ব্যর্থ হয়েছে।")
      toast.success(
        editPassword.trim()
          ? "প্রোফাইল ও নতুন পাসওয়ার্ড সংরক্ষিত হয়েছে।"
          : "শিক্ষার্থীর প্রোফাইল আপডেট হয়েছে।"
      )
      setEditUser(null)
      fetchUsers()
    } catch (err: any) {
      toast.error(err?.message || "সংরক্ষণ করতে সমস্যা হয়েছে।")
    } finally {
      setSavingProfile(false)
    }
  }

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        filter,
      })
      if (search.trim()) params.set("search", search.trim())
      const res = await fetch(`/api/v1/manage/users?${params.toString()}`)
      const data = await res.json()
      if (data.success) {
        setUsers(data.users || [])
        setTotalPages(data.totalPages || 1)
        setTotalDocs(data.totalDocs || 0)
      }
    } catch {
      toast.error("ইউজার তালিকা লোড করতে সমস্যা হয়েছে।")
    } finally {
      setLoading(false)
    }
  }, [page, filter, search])

  useEffect(() => {
    const t = setTimeout(fetchUsers, 250)
    return () => clearTimeout(t)
  }, [fetchUsers])

  useEffect(() => {
    fetch("/api/v1/manage/courses?limit=100")
      .then((r) => r.json())
      .then((d) => {
        if (d.success && Array.isArray(d.courses)) {
          setCourses(d.courses.map((c: any) => ({ id: c.id, title: c.title })))
        }
      })
      .catch(() => {})
  }, [])

  const handleToggleBan = async (user: ManagedUser) => {
    setBusyId(user.id)
    const nextBan = !user.isBanned
    try {
      const res = await fetch("/api/v1/manage/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          isBanned: nextBan,
          banReason: nextBan ? "অ্যাডমিন কর্তৃক স্থগিত" : "",
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "Failed")
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, isBanned: nextBan } : u))
      )
      toast.success(nextBan ? `${user.name}-কে ব্যান করা হয়েছে।` : `${user.name}-কে আনব্যান করা হয়েছে।`)
    } catch (err: any) {
      toast.error(err?.message || "অপারেশন ব্যর্থ হয়েছে।")
    } finally {
      setBusyId(null)
    }
  }

  const handleEnrollCourse = async (userId: string) => {
    const courseId = selectedCourseByUser[userId]
    if (!courseId) {
      toast.error("একটি কোর্স নির্বাচন করুন।")
      return
    }
    setEnrollingUserId(userId)
    try {
      const res = await fetch("/api/v1/manage/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enroll", userId, courseId }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || "Failed")
      toast.success("কোর্সে এনরোলমেন্ট সম্পন্ন হয়েছে।")
      fetchUsers()
    } catch (err: any) {
      toast.error(err?.message || "এনরোল করতে সমস্যা হয়েছে।")
    } finally {
      setEnrollingUserId(null)
    }
  }

  const handleEnrollmentStatus = async (enrollmentId: string, status: "active" | "suspended") => {
    setBusyId(enrollmentId)
    try {
      const res = await fetch("/api/v1/manage/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_enrollment", enrollmentId, status }),
      })
      if (!res.ok) throw new Error()
      toast.success(status === "active" ? "এনরোলমেন্ট সক্রিয় করা হয়েছে।" : "এনরোলমেন্ট স্থগিত করা হয়েছে।")
      fetchUsers()
    } catch {
      toast.error("স্ট্যাটাস আপডেট ব্যর্থ হয়েছে।")
    } finally {
      setBusyId(null)
    }
  }

  const handleRemoveEnrollment = async (enrollmentId: string) => {
    setBusyId(enrollmentId)
    try {
      const res = await fetch("/api/v1/manage/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove_enrollment", enrollmentId }),
      })
      if (!res.ok) throw new Error()
      toast.success("এনরোলমেন্ট মুছে ফেলা হয়েছে।")
      fetchUsers()
    } catch {
      toast.error("মুছে ফেলতে সমস্যা হয়েছে।")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-5 max-w-6xl mx-auto w-full pb-10">
      <Toaster richColors position="bottom-right" />

      {/* Header matching /dashboard theme */}
      <div className="rounded-xl sm:rounded-2xl border border-sky-500/25 bg-gradient-to-r from-sky-500/10 via-card to-emerald-500/10 p-3.5 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex size-10 sm:size-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <UserRoundedBoldDuotone size={24} color="#0ea5e9" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-xl font-bold tracking-tight text-foreground">
                  ইউজার ও এনরোলমেন্ট কন্ট্রোল
                </h1>
                <Badge variant="outline" className="text-[11px] font-bold border-sky-500/40 text-sky-600 dark:text-sky-400 tabular-nums">
                  {totalDocs} জন শিক্ষার্থী
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                শিক্ষার্থী ব্যান/আনব্যান, কোর্স এনরোলমেন্ট নিয়ন্ত্রণ এবং প্রতিটি কোর্সের প্রগ্রেস দেখুন।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs cursor-pointer">
              <Link href="/dashboard/admin-hub?tab=notifications">
                <BellBoldDuotone size={14} />
                <span>নোটিফিকেশন</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs cursor-pointer">
              <Link href="/dashboard/admin-hub?tab=sms">
                <Smartphone className="size-3.5" />
                <span>টেস্ট SMS</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Export & Colorful PDF Bar */}
      <div className="rounded-xl border border-border/80 bg-card p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <Download className="size-3.5 text-primary" />
            ডাটা এক্সপোর্ট ও রঙিন PDF রিপোর্ট
          </span>
          <span className="text-[11px] text-muted-foreground hidden sm:inline">CSV, JSON ও প্রিন্ট-সেফ PDF</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            { type: "users" as const, label: "শিক্ষার্থী ও ব্যাচ" },
            { type: "enrollments" as const, label: "এনরোলমেন্ট" },
            { type: "transactions" as const, label: "ক্যাশ ও ট্রানজেকশন" },
          ].map((group) => (
            <div key={group.type} className="flex items-center justify-between gap-1.5 rounded-lg border border-border/60 bg-muted/20 px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-foreground truncate">{group.label}</span>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={exportingKey !== null}
                  onClick={() => handleExport(group.type, "pdf")}
                  className="h-7 px-2 text-[11px] font-bold text-rose-600 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/10 gap-1 cursor-pointer"
                >
                  <FileText className="size-3" />
                  PDF
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={exportingKey !== null}
                  onClick={() => handleExport(group.type, "csv")}
                  className="h-7 px-2 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10 gap-1 cursor-pointer"
                >
                  <FileSpreadsheet className="size-3" />
                  CSV
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={exportingKey !== null}
                  onClick={() => handleExport(group.type, "json")}
                  className="h-7 px-2 text-[11px] font-semibold cursor-pointer"
                >
                  JSON
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="নাম, ইমেইল, মোবাইল বা SSC/HSC ব্যাচ দিয়ে খুঁজুন..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="pl-9 h-10"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: "all", label: "সকল ইউজার" },
            { id: "enrolled", label: "এনরোল্ড" },
            { id: "unassigned", label: "এনরোল্ড নেই" },
            { id: "banned", label: "ব্যানড" },
          ].map((f) => (
            <Button
              key={f.id}
              type="button"
              size="sm"
              variant={filter === f.id ? "default" : "outline"}
              onClick={() => {
                setFilter(f.id)
                setPage(1)
              }}
              className="rounded-full text-xs shrink-0 cursor-pointer"
            >
              {f.label}
            </Button>
          ))}
          <Button variant="outline" size="icon" onClick={fetchUsers} disabled={loading} className="shrink-0 cursor-pointer" title="রিফ্রেশ">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* Users List */}
      {loading && users.length === 0 ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="size-7 animate-spin text-muted-foreground" />
        </div>
      ) : users.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            কোনো শিক্ষার্থী পাওয়া যায়নি।
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {users.map((u) => (
            <Card
              key={u.id}
              style={{ contentVisibility: "auto" }}
              className={u.isBanned ? "border-destructive/40 bg-destructive/5" : "border-border/80"}
            >
              <CardHeader className="pb-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-sm sm:text-base font-bold">{u.name}</CardTitle>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {u.role}
                    </Badge>
                    {u.isBanned ? (
                      <Badge variant="destructive" className="text-[10px]">
                        ব্যানড
                      </Badge>
                    ) : (
                      <Badge className="bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[10px]">
                        সক্রিয়
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    {u.email} {u.phone ? `• ${u.phone}` : ""}
                  </p>
                  {(u.sscBatch || u.hscBatch) && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {u.sscBatch && (
                        <Badge variant="secondary" className="text-[10px] py-0 px-1.5 bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20">
                          SSC: {u.sscBatch}
                        </Badge>
                      )}
                      {u.hscBatch && (
                        <Badge variant="secondary" className="text-[10px] py-0 px-1.5 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                          HSC: {u.hscBatch}
                        </Badge>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openEditModal(u)}
                    className="gap-1.5 text-xs cursor-pointer"
                  >
                    <UserCog className="size-3.5" />
                    <span>এডিট / পাসওয়ার্ড</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={u.isBanned ? "outline" : "destructive"}
                    disabled={busyId === u.id}
                    onClick={() => handleToggleBan(u)}
                    className="gap-1.5 text-xs cursor-pointer"
                  >
                    {u.isBanned ? (
                      <>
                        <CheckCircle2 className="size-3.5 text-emerald-500" />
                        <span>আনব্যান</span>
                      </>
                    ) : (
                      <>
                        <Ban className="size-3.5" />
                        <span>ব্যান</span>
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 pt-0">
                {/* Enrolled Courses & Progress Checker */}
                {u.enrollments.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
                    <GraduationCap className="size-4 shrink-0 text-muted-foreground/70" />
                    <span>কোনো কোর্সে এনরোল্ড নেই</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                      <BookBookmarkBoldDuotone size={14} color="#10b981" />
                      ভর্তিকৃত কোর্স ও প্রগ্রেস ({u.enrollments.length}টি):
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {u.enrollments.map((enr) => (
                        <div
                          key={enr.enrollmentId}
                          className="rounded-lg border border-border/70 bg-muted/20 p-2.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-foreground truncate">{enr.courseTitle}</p>
                              <p className="text-[11px] text-muted-foreground tabular-nums">
                                সম্পন্ন: {enr.completedCount}/{enr.totalLessons} ক্লাস ({enr.progressPercent}%)
                              </p>
                            </div>
                            <Badge variant={enr.status === "active" ? "default" : "secondary"} className="text-[10px] shrink-0">
                              {enr.status === "active" ? "সক্রিয়" : "স্থগিত"}
                            </Badge>
                          </div>
                          <Progress value={enr.progressPercent} className="h-1.5" />
                          <div className="flex items-center gap-1.5 pt-0.5">
                            {enr.status === "active" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === enr.enrollmentId}
                                onClick={() => handleEnrollmentStatus(enr.enrollmentId, "suspended")}
                                className="h-7 text-[11px] gap-1 cursor-pointer"
                              >
                                <PauseCircle className="size-3" />
                                স্থগিত
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === enr.enrollmentId}
                                onClick={() => handleEnrollmentStatus(enr.enrollmentId, "active")}
                                className="h-7 text-[11px] gap-1 text-emerald-600 cursor-pointer"
                              >
                                <PlayCircle className="size-3" />
                                চালু করুন
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={busyId === enr.enrollmentId}
                              onClick={() => handleRemoveEnrollment(enr.enrollmentId)}
                              className="h-7 text-[11px] text-destructive hover:bg-destructive/10 ml-auto cursor-pointer"
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Manual Course Enroll Row */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-border/50">
                  <Select
                    value={selectedCourseByUser[u.id] || ""}
                    onValueChange={(val) =>
                      setSelectedCourseByUser((prev) => ({ ...prev, [u.id]: String(val) }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs flex-1">
                      <SelectValue placeholder="নতুন কোর্সে এনরোল করতে কোর্স বাছুন..." />
                    </SelectTrigger>
                    <SelectContent>
                      {courses.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          {c.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={enrollingUserId === u.id || !selectedCourseByUser[u.id]}
                    onClick={() => handleEnrollCourse(u.id)}
                    className="h-9 gap-1.5 text-xs shrink-0 cursor-pointer"
                  >
                    {enrollingUserId === u.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Plus className="size-3.5" />
                    )}
                    <span>কোর্স যুক্ত করুন</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="cursor-pointer"
          >
            পূর্ববর্তী
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums">
            পৃষ্ঠা {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="cursor-pointer"
          >
            পরবর্তী
          </Button>
        </div>
      )}

      {/* Full Profile & Password Reset Modal */}
      <Dialog open={Boolean(editUser)} onOpenChange={(open) => !open && setEditUser(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <UserCog className="size-4 text-primary" />
              <span>প্রোফাইল ও পাসওয়ার্ড পরিবর্তন</span>
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveUserProfile} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">পূর্ণ নাম</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">মোবাইল নম্বর</Label>
                <Input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="017XXXXXXXX" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">ভূমিকা (Role)</Label>
                <Select value={editRole} onValueChange={(v) => setEditRole(String(v))}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">শিক্ষার্থী (User)</SelectItem>
                    <SelectItem value="teacher">শিক্ষক (Teacher)</SelectItem>
                    <SelectItem value="coordinator">কো-অর্ডিনেটর</SelectItem>
                    <SelectItem value="admin">অ্যাডমিন (Admin)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">SSC ব্যাচ</Label>
                <Input value={editSsc} onChange={(e) => setEditSsc(e.target.value)} placeholder="SSC 2027" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">HSC ব্যাচ</Label>
                <Input value={editHsc} onChange={(e) => setEditHsc(e.target.value)} placeholder="HSC 2029" />
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="edit-verified"
                checked={editVerified}
                onCheckedChange={(v) => setEditVerified(Boolean(v))}
              />
              <Label htmlFor="edit-verified" className="text-xs cursor-pointer">
                ইমেইল ভেরিফাইড (Email Verified)
              </Label>
            </div>
            <div className="space-y-1 pt-2 border-t border-border/60">
              <Label className="text-xs flex items-center gap-1.5">
                <KeyRound className="size-3.5 text-amber-500" />
                <span>নতুন পাসওয়ার্ড সেট করুন (পরিবর্তন না করলে খালি রাখুন)</span>
              </Label>
              <Input
                type="password"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড..."
              />
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setEditUser(null)} className="cursor-pointer">
                বাতিল
              </Button>
              <Button type="submit" disabled={savingProfile} className="cursor-pointer">
                {savingProfile && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
                সংরক্ষণ করুন
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
