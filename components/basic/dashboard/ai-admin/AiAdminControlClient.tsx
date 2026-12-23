"use client"

import React, { useState, useEffect, useCallback } from "react"
import {
  Search,
  MessageSquare,
  ShieldBan,
  ShieldCheck,
  Settings,
  Eye,
  Trash2,
  Loader2,
  Lock,
  Clock,
  Save,
  CheckCircle2,
  RefreshCw,
  Smartphone,
  Send,
  Cpu,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { SafeCourseContent } from "@/components/basic/courses/SafeCourseContent"
import { AiModelControlPanel } from "./AiModelControlPanel"

interface ChatMessageItem {
  id: string
  role: "user" | "assistant"
  content: string
  timestamp?: string
  modelTag?: string
  attachmentNames?: string[]
  generatedImageUrl?: string
}

interface AdminSessionRow {
  id: string
  title: string
  utcDay: string
  userMessageCount: number
  isLocked: boolean
  updatedAt: string
  messages: ChatMessageItem[]
  student: {
    id: string
    name: string
    email: string
    phone: string
    aiBanned: boolean
    aiBlockedUntil: string | null
    aiBlockReason: string
  }
}

interface AdminAiUserRow {
  id: string
  name: string
  email: string
  phone: string
  role: string
  aiBanned: boolean
  aiBlockedUntil: string | null
  aiBlockReason: string
}

interface AdminAiSettings {
  enabled: boolean
  botName: string
  customInstruction: string
  dailyChatPagesLimit: number
  maxMessagesPerChat: number
  dailyImageUploadLimit: number
  nudityBlockHours: number
  limitReachedMessage: string
  whatsappNumber: string
  technicalWhatsapp: string
  nonTechnicalWhatsapp: string
  missingMaterialWhatsapp: string
  messengerLink: string
  smsDigestEnabled: boolean
  smsDigestPhone: string
  smsDigestIntervalDays: number
  smsDigestIncludeSales: boolean
  smsDigestIncludeOrders: boolean
  smsDigestIncludeUsers: boolean
  smsDigestIncludeCourses: boolean
  smsDigestCustomNote: string
  smsDigestLastSentAt?: string | null
}

export function AiAdminControlClient() {
  const [activeTab, setActiveTab] = useState("chats")

  // Chats state
  const [sessions, setSessions] = useState<AdminSessionRow[]>([])
  const [chatSearch, setChatSearch] = useState("")
  const [chatFilter, setChatFilter] = useState<"all" | "locked">("all")
  const [loadingChats, setLoadingChats] = useState(false)
  const [selectedSession, setSelectedSession] = useState<AdminSessionRow | null>(null)

  // Users / Ban state
  const [users, setUsers] = useState<AdminAiUserRow[]>([])
  const [userSearch, setUserSearch] = useState("")
  const [userFilter, setUserFilter] = useState<"all" | "ai_banned" | "temp_blocked">("all")
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [actingUserId, setActingUserId] = useState<string | null>(null)

  // Settings state
  const [settings, setSettings] = useState<AdminAiSettings>({
    enabled: true,
    botName: "Nexa AI",
    customInstruction: "",
    dailyChatPagesLimit: 4,
    maxMessagesPerChat: 5,
    dailyImageUploadLimit: 3,
    nudityBlockHours: 5,
    limitReachedMessage: "",
    whatsappNumber: "",
    technicalWhatsapp: "8801883961956",
    nonTechnicalWhatsapp: "8801700000000",
    missingMaterialWhatsapp: "01892935949",
    messengerLink: "",
    smsDigestEnabled: false,
    smsDigestPhone: "",
    smsDigestIntervalDays: 3,
    smsDigestIncludeSales: true,
    smsDigestIncludeOrders: true,
    smsDigestIncludeUsers: true,
    smsDigestIncludeCourses: true,
    smsDigestCustomNote: "",
    smsDigestLastSentAt: null,
  })
  const [sendingTestSms, setSendingTestSms] = useState(false)
  const [loadingSettings, setLoadingSettings] = useState(false)
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsSaved, setSettingsSaved] = useState(false)

  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const fetchSessions = useCallback(async () => {
    setLoadingChats(true)
    try {
      const qs = new URLSearchParams({
        search: chatSearch.trim(),
        filter: chatFilter,
        limit: "30",
      })
      const res = await fetch(`/api/admin/ai/sessions?${qs}`, { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        setSessions(Array.isArray(data.sessions) ? data.sessions : [])
      }
    } finally {
      setLoadingChats(false)
    }
  }, [chatSearch, chatFilter])

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true)
    try {
      const qs = new URLSearchParams({
        search: userSearch.trim(),
        filter: userFilter,
        limit: "30",
      })
      const res = await fetch(`/api/admin/ai/users?${qs}`, { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        setUsers(Array.isArray(data.users) ? data.users : [])
      }
    } finally {
      setLoadingUsers(false)
    }
  }, [userSearch, userFilter])

  const fetchSettings = useCallback(async () => {
    setLoadingSettings(true)
    try {
      const res = await fetch("/api/admin/ai/settings", { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success && data.settings) {
        setSettings(data.settings)
      }
    } finally {
      setLoadingSettings(false)
    }
  }, [])

  useEffect(() => {
    fetchSessions()
  }, [fetchSessions])

  useEffect(() => {
    if (activeTab === "users") fetchUsers()
    if (activeTab === "settings" || activeTab === "sms") fetchSettings()
  }, [activeTab, fetchUsers, fetchSettings])

  const handleSendTestSms = async () => {
    setSendingTestSms(true)
    setStatusMsg(null)
    try {
      const res = await fetch("/api/cron/sms-digest", { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.sent) {
        setStatusMsg(`টেস্ট SMS পাঠানো হয়েছে (${data.to}): ${data.message}`)
        fetchSettings()
      } else {
        setStatusMsg(data.error || data.reason || "SMS পাঠানো যায়নি। আগে সেটিংস সেভ করুন।")
      }
    } finally {
      setSendingTestSms(false)
    }
  }

  const handleUserAction = async (
    userId: string,
    action: "ban_ai" | "unban_ai" | "clear_block",
    reason?: string
  ) => {
    setActingUserId(userId)
    setStatusMsg(null)
    try {
      const res = await fetch("/api/admin/ai/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, action, reason }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        setStatusMsg(
          action === "ban_ai"
            ? "শিক্ষার্থীকে Nexa AI থেকে ব্যান করা হয়েছে।"
            : "ব্যান / ব্লক সফলভাবে সরানো হয়েছে।"
        )
        await Promise.all([fetchUsers(), fetchSessions()])
        if (selectedSession && selectedSession.student.id === userId) {
          setSelectedSession((prev) =>
            prev
              ? {
                  ...prev,
                  student: {
                    ...prev.student,
                    aiBanned: action === "ban_ai",
                    aiBlockedUntil: action === "ban_ai" ? prev.student.aiBlockedUntil : null,
                  },
                }
              : null
          )
        }
      } else {
        setStatusMsg(data.error || "অ্যাকশন সম্পন্ন করা যায়নি।")
      }
    } finally {
      setActingUserId(null)
    }
  }

  const handleDeleteSession = async (sessionId: string) => {
    const res = await fetch(`/api/admin/ai/sessions?id=${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    })
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== sessionId))
      if (selectedSession?.id === sessionId) setSelectedSession(null)
    }
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSettings(true)
    setSettingsSaved(false)
    try {
      const res = await fetch("/api/admin/ai/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      })
      if (res.ok) {
        setSettingsSaved(true)
        setTimeout(() => setSettingsSaved(false), 3000)
      }
    } finally {
      setSavingSettings(false)
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            Nexa AI অ্যাডমিন কন্ট্রোল
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            শিক্ষার্থীদের প্রশ্ন ও চ্যাট হিস্ট্রি দেখুন, ব্যান/আনব্যান করুন এবং কাস্টম ইনস্ট্রাকশন ও লিমিট নিয়ন্ত্রণ করুন।
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 self-start sm:self-auto gap-2"
          onClick={() => {
            if (activeTab === "chats") fetchSessions()
            else if (activeTab === "users") fetchUsers()
            else fetchSettings()
          }}
        >
          <RefreshCw className="w-4 h-4" />
          রিফ্রেশ
        </Button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{statusMsg}</span>
          <Button variant="ghost" size="sm" onClick={() => setStatusMsg(null)}>
            বন্ধ
          </Button>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex h-auto p-1 gap-1">
          <TabsTrigger value="chats" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span>চ্যাট ও প্রশ্ন</span>
          </TabsTrigger>
          <TabsTrigger value="users" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <ShieldBan className="w-4 h-4 shrink-0" />
            <span>ব্যান / ব্লক</span>
          </TabsTrigger>
          <TabsTrigger value="models" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <Cpu className="w-4 h-4 shrink-0" />
            <span>মডেল ও API</span>
          </TabsTrigger>
          <TabsTrigger value="settings" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <Settings className="w-4 h-4 shrink-0" />
            <span>কাস্টম ইনস্ট্রাকশন</span>
          </TabsTrigger>
          <TabsTrigger value="sms" className="min-h-10 gap-1.5 text-xs sm:text-sm">
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>SMS রিপোর্ট</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="models">
          <AiModelControlPanel />
        </TabsContent>

        {/* TAB 1: STUDENT CHATS & QUERIES */}
        <TabsContent value="chats" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="শিক্ষার্থীর নাম, ইমেইল বা চ্যাটের টপিক খুঁজুন..."
                className="pl-9 min-h-11"
              />
            </div>
            <div className="flex gap-2">
              <Button
                variant={chatFilter === "all" ? "default" : "outline"}
                className="min-h-11"
                onClick={() => setChatFilter("all")}
              >
                সব চ্যাট
              </Button>
              <Button
                variant={chatFilter === "locked" ? "default" : "outline"}
                className="min-h-11 gap-1.5"
                onClick={() => setChatFilter("locked")}
              >
                <Lock className="w-3.5 h-3.5" />
                লকড (৫/৫)
              </Button>
            </div>
          </div>

          {loadingChats ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>চ্যাট লোড হচ্ছে...</span>
            </div>
          ) : sessions.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              কোনো চ্যাট সেশন পাওয়া যায়নি।
            </div>
          ) : (
            <>
              {/* Desktop Semantic Table */}
              <div
                tabIndex={0}
                role="region"
                aria-label="শিক্ষার্থীদের AI চ্যাট তালিকা"
                className="hidden md:block overflow-auto max-h-[65vh] rounded-xl border border-border bg-card"
              >
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur border-b border-border text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="py-3 px-4 font-semibold">শিক্ষার্থী</th>
                      <th className="py-3 px-4 font-semibold">টপিক / প্রশ্ন</th>
                      <th className="py-3 px-4 font-semibold">মেসেজ</th>
                      <th className="py-3 px-4 font-semibold">স্ট্যাটাস</th>
                      <th className="py-3 px-4 font-semibold text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sessions.map((s) => (
                      <tr key={s.id} className="hover:bg-muted/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-medium text-foreground">{s.student.name}</div>
                          <div className="text-xs text-muted-foreground">{s.student.email || s.student.phone}</div>
                        </td>
                        <td className="py-3 px-4 max-w-[260px]">
                          <div className="font-medium truncate">{s.title}</div>
                          <div className="text-xs text-muted-foreground">
                            {new Date(s.updatedAt).toLocaleString("bn-BD")}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs">
                          {s.userMessageCount} প্রশ্ন
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1">
                            {s.isLocked && <Badge variant="secondary">লকড</Badge>}
                            {s.student.aiBanned && <Badge variant="destructive">AI ব্যানড</Badge>}
                            {s.student.aiBlockedUntil &&
                              new Date(s.student.aiBlockedUntil).getTime() > Date.now() && (
                                <Badge variant="outline" className="border-amber-500 text-amber-600">
                                  ৫ ঘণ্টা ব্লক
                                </Badge>
                              )}
                            {!s.isLocked && !s.student.aiBanned && (
                              <Badge variant="outline">সক্রিয়</Badge>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1.5"
                              onClick={() => setSelectedSession(s)}
                            >
                              <Eye className="w-3.5 h-3.5" />
                              দেখুন
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              aria-label="চ্যাট মুছুন"
                              onClick={() => handleDeleteSession(s.id)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {sessions.map((s) => (
                  <div key={s.id} className="rounded-xl border border-border bg-card p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-foreground truncate">{s.title}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {s.student.name} ({s.student.email || s.student.phone})
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0 font-mono text-xs">
                        {s.userMessageCount} প্রশ্ন
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {s.isLocked && <Badge variant="secondary">লকড</Badge>}
                      {s.student.aiBanned && <Badge variant="destructive">AI ব্যানড</Badge>}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        className="flex-1 min-h-11 gap-1.5"
                        onClick={() => setSelectedSession(s)}
                      >
                        <Eye className="w-4 h-4" />
                        সম্পূর্ণ চ্যাট দেখুন
                      </Button>
                      <Button
                        size="icon"
                        variant="outline"
                        className="min-h-11 min-w-11 text-destructive"
                        aria-label="চ্যাট মুছুন"
                        onClick={() => handleDeleteSession(s.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </TabsContent>

        {/* TAB 2: BAN / UNBAN & 5-HOUR NUDITY BLOCKS */}
        <TabsContent value="users" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="নাম, ইমেইল বা ফোন দিয়ে শিক্ষার্থী খুঁজুন..."
                className="pl-9 min-h-11"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={userFilter === "all" ? "default" : "outline"}
                className="min-h-11"
                onClick={() => setUserFilter("all")}
              >
                সকল
              </Button>
              <Button
                variant={userFilter === "ai_banned" ? "default" : "outline"}
                className="min-h-11"
                onClick={() => setUserFilter("ai_banned")}
              >
                ব্যানড
              </Button>
              <Button
                variant={userFilter === "temp_blocked" ? "default" : "outline"}
                className="min-h-11 gap-1.5"
                onClick={() => setUserFilter("temp_blocked")}
              >
                <Clock className="w-3.5 h-3.5" />
                ৫-ঘণ্টা ব্লক
              </Button>
            </div>
          </div>

          {loadingUsers ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>ইউজার তালিকা লোড হচ্ছে...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {users.map((u) => {
                const isTempBlocked = Boolean(
                  u.aiBlockedUntil && new Date(u.aiBlockedUntil).getTime() > Date.now()
                )
                return (
                  <div
                    key={u.id}
                    className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-foreground">{u.name}</span>
                        <div className="flex gap-1.5">
                          {u.aiBanned && <Badge variant="destructive">AI ব্যানড</Badge>}
                          {isTempBlocked && (
                            <Badge variant="outline" className="border-amber-500 text-amber-600">
                              সাময়িক ব্লক
                            </Badge>
                          )}
                          {!u.aiBanned && !isTempBlocked && (
                            <Badge variant="outline" className="text-emerald-600 border-emerald-500/40">
                              সক্রিয়
                            </Badge>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {u.email} {u.phone ? `• ${u.phone}` : ""}
                      </p>
                      {u.aiBlockReason && (
                        <p className="text-xs text-destructive pt-1">কারণ: {u.aiBlockReason}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {u.aiBanned || isTempBlocked ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={actingUserId === u.id}
                          className="min-h-11 flex-1 gap-1.5 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                          onClick={() => handleUserAction(u.id, "unban_ai")}
                        >
                          <ShieldCheck className="w-4 h-4" />
                          আনব্যান / ব্লক সরান
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={actingUserId === u.id || u.role === "admin"}
                          className="min-h-11 flex-1 gap-1.5"
                          onClick={() =>
                            handleUserAction(u.id, "ban_ai", "অ্যাডমিন কর্তৃক AI ব্যবহার নিষিদ্ধ")
                          }
                        >
                          <ShieldBan className="w-4 h-4" />
                          Nexa AI ব্যান করুন
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: SETTINGS & CUSTOM INSTRUCTION */}
        <TabsContent value="settings">
          {loadingSettings ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>সেটিংস লোড হচ্ছে...</span>
            </div>
          ) : (
            <form onSubmit={handleSaveSettings} className="rounded-xl border border-border bg-card p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-border">
                <div>
                  <h2 className="text-base font-semibold text-foreground">Nexa AI সক্রিয় রাখুন</h2>
                  <p className="text-xs text-muted-foreground">বন্ধ করলে কোনো শিক্ষার্থী AI ব্যবহার করতে পারবে না।</p>
                </div>
                <Switch
                  checked={settings.enabled}
                  onCheckedChange={(val) => setSettings((p) => ({ ...p, enabled: val }))}
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="customInstruction" className="text-sm font-semibold text-foreground block">
                  কাস্টম ইনস্ট্রাকশন (Admin Custom Instruction)
                </label>
                <p className="text-xs text-muted-foreground">
                  এখানে যা লিখবেন তা প্রতিটি AI উত্তরের সাথে সিস্টেম নির্দেশনা হিসেবে যুক্ত হবে (যেমন: নির্দিষ্ট নিয়ম, ভাষা, বা শিক্ষাদান পদ্ধতি)।
                </p>
                <Textarea
                  id="customInstruction"
                  rows={5}
                  value={settings.customInstruction}
                  onChange={(e) => setSettings((p) => ({ ...p, customInstruction: e.target.value }))}
                  placeholder="যেমন: প্রতিটি উত্তরের শেষে ১টি ছোট প্র্যাকটিস প্রশ্ন দেবে। কখনো অপ্রাসঙ্গিক বিষয়ে উত্তর দেবে না।"
                  className="text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">দৈনিক চ্যাট পেজ (Daily Pages)</label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    className="min-h-11"
                    value={settings.dailyChatPagesLimit}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, dailyChatPagesLimit: Number(e.target.value || 5) }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">প্রতি চ্যাটে মেসেজ (Msgs/Chat)</label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    className="min-h-11"
                    value={settings.maxMessagesPerChat}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, maxMessagesPerChat: Number(e.target.value || 5) }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">দৈনিক ছবি আপলোড (Image Upload/Day)</label>
                  <Input
                    type="number"
                    min={0}
                    max={20}
                    className="min-h-11"
                    value={settings.dailyImageUploadLimit}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, dailyImageUploadLimit: Number(e.target.value || 3) }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">Nudity অটো-ব্লক (ঘণ্টা)</label>
                  <Input
                    type="number"
                    min={1}
                    max={168}
                    className="min-h-11"
                    value={settings.nudityBlockHours}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, nudityBlockHours: Number(e.target.value || 5) }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">টেকনিক্যাল WhatsApp নম্বর</label>
                  <Input
                    className="min-h-11"
                    value={settings.technicalWhatsapp}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, technicalWhatsapp: e.target.value }))
                    }
                    placeholder="88018XXXXXXXX"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">সাধারণ / নন-টেকনিক্যাল WhatsApp নম্বর</label>
                  <Input
                    className="min-h-11"
                    value={settings.nonTechnicalWhatsapp}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, nonTechnicalWhatsapp: e.target.value }))
                    }
                    placeholder="88017XXXXXXXX"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">মিসিং ক্লাস / স্লাইড রিপোর্ট WhatsApp নম্বর</label>
                  <Input
                    className="min-h-11"
                    value={settings.missingMaterialWhatsapp}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, missingMaterialWhatsapp: e.target.value }))
                    }
                    placeholder="01892935949"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <Button type="submit" disabled={savingSettings} className="min-h-11 gap-2">
                  {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  সেটিংস সংরক্ষণ করুন
                </Button>
                {settingsSaved && (
                  <span className="inline-flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    সংরক্ষিত হয়েছে!
                  </span>
                )}
              </div>
            </form>
          )}
        </TabsContent>

        {/* TAB 4: AUTHOR SMS AUTO-DIGEST */}
        <TabsContent value="sms">
          {loadingSettings ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>SMS সেটিংস লোড হচ্ছে...</span>
            </div>
          ) : (
            <form onSubmit={handleSaveSettings} className="rounded-xl border border-border bg-card p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-border">
                <div>
                  <h2 className="text-base font-semibold text-foreground">অথর অটো SMS রিপোর্ট</h2>
                  <p className="text-xs text-muted-foreground">
                    প্রতি নির্দিষ্ট দিন পর পর নন-ব্লকিং ব্যাকগ্রাউন্ডে LMS অথরের নম্বরে সেলস ও শিক্ষার্থী সামারি SMS যাবে।
                  </p>
                </div>
                <Switch
                  checked={settings.smsDigestEnabled}
                  onCheckedChange={(val) => setSettings((p) => ({ ...p, smsDigestEnabled: val }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">অথর মোবাইল নম্বর (017XXXXXXXX)</label>
                  <Input
                    value={settings.smsDigestPhone}
                    onChange={(e) => setSettings((p) => ({ ...p, smsDigestPhone: e.target.value }))}
                    placeholder="017XXXXXXXX"
                    className="min-h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground block">কত দিন পর পর SMS যাবে (Interval Days)</label>
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    className="min-h-11"
                    value={settings.smsDigestIntervalDays}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, smsDigestIntervalDays: Number(e.target.value || 3) }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground block">কাস্টম SMS হেডার / নোট (ঐচ্ছিক)</label>
                <Input
                  value={settings.smsDigestCustomNote}
                  onChange={(e) => setSettings((p) => ({ ...p, smsDigestCustomNote: e.target.value }))}
                  placeholder="যেমন: DelowarSir LMS Report:"
                  className="min-h-11"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center justify-between rounded-lg border border-border p-3 cursor-pointer">
                  <span className="text-xs font-medium">মোট বিক্রি / রেভিনিউ (Sales BDT)</span>
                  <Switch
                    checked={settings.smsDigestIncludeSales}
                    onCheckedChange={(val) => setSettings((p) => ({ ...p, smsDigestIncludeSales: val }))}
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-border p-3 cursor-pointer">
                  <span className="text-xs font-medium">পেইড অর্ডার সংখ্যা (Orders)</span>
                  <Switch
                    checked={settings.smsDigestIncludeOrders}
                    onCheckedChange={(val) => setSettings((p) => ({ ...p, smsDigestIncludeOrders: val }))}
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-border p-3 cursor-pointer">
                  <span className="text-xs font-medium">নতুন শিক্ষার্থী সংখ্যা (New Students)</span>
                  <Switch
                    checked={settings.smsDigestIncludeUsers}
                    onCheckedChange={(val) => setSettings((p) => ({ ...p, smsDigestIncludeUsers: val }))}
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-border p-3 cursor-pointer">
                  <span className="text-xs font-medium">সক্রিয় কোর্স সংখ্যা (Active Courses)</span>
                  <Switch
                    checked={settings.smsDigestIncludeCourses}
                    onCheckedChange={(val) => setSettings((p) => ({ ...p, smsDigestIncludeCourses: val }))}
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button type="submit" disabled={savingSettings} className="min-h-11 gap-2">
                  {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  SMS সেটিংস সেভ করুন
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={sendingTestSms}
                  onClick={handleSendTestSms}
                  className="min-h-11 gap-2"
                >
                  {sendingTestSms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  এখনই টেস্ট SMS পাঠান
                </Button>
                {settings.smsDigestLastSentAt && (
                  <span className="text-xs text-muted-foreground">
                    সর্বশেষ পাঠানো হয়েছে: {new Date(settings.smsDigestLastSentAt).toLocaleString("bn-BD")}
                  </span>
                )}
              </div>
            </form>
          )}
        </TabsContent>
      </Tabs>

      {/* FULL CHAT VIEWER SHEET */}
      <Sheet open={Boolean(selectedSession)} onOpenChange={(open) => !open && setSelectedSession(null)}>
        <SheetContent side="right" className="w-full sm:max-w-xl flex flex-col p-0">
          {selectedSession && (
            <>
              <SheetHeader className="p-4 border-b border-border space-y-2 text-left">
                <SheetTitle className="text-base font-bold pr-8">{selectedSession.title}</SheetTitle>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {selectedSession.student.name} ({selectedSession.student.email || selectedSession.student.phone})
                  </span>
                  {selectedSession.student.aiBanned ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1 text-emerald-600"
                      onClick={() => handleUserAction(selectedSession.student.id, "unban_ai")}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      আনব্যান করুন
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="destructive"
                      className="h-8 gap-1"
                      onClick={() =>
                        handleUserAction(selectedSession.student.id, "ban_ai", "চ্যাট পর্যালোচনা করে ব্যান করা হয়েছে")
                      }
                    >
                      <ShieldBan className="w-3.5 h-3.5" />
                      শিক্ষার্থীকে ব্যান করুন
                    </Button>
                  )}
                </div>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {selectedSession.messages.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">কোনো মেসেজ নেই।</p>
                ) : (
                  selectedSession.messages.map((m, idx) => (
                    <div
                      key={m.id || idx}
                      className={`rounded-xl p-3 text-sm ${
                        m.role === "user"
                          ? "bg-primary/10 border border-primary/20 ml-6"
                          : "bg-muted/60 border border-border mr-6"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1 text-[11px] text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {m.role === "user" ? selectedSession.student.name : "Nexa AI"}
                        </span>
                        <span>{m.timestamp || ""}</span>
                      </div>
                      {m.attachmentNames && m.attachmentNames.length > 0 && (
                        <div className="text-[11px] text-muted-foreground mb-1">
                          ফাইল: {m.attachmentNames.join(", ")}
                        </div>
                      )}
                      {m.generatedImageUrl && (
                        <img
                          src={m.generatedImageUrl}
                          alt="Generated illustration"
                          className="rounded-lg max-h-64 w-auto mb-2 border border-border"
                        />
                      )}
                      <SafeCourseContent
                        content={m.content}
                        className="text-sm leading-relaxed prose prose-sm dark:prose-invert max-w-none"
                      />
                      {m.modelTag && (
                        <div className="mt-1.5 font-mono text-[10px] text-muted-foreground">
                          {m.modelTag}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
