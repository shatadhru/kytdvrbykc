"use client"

import React, { useState, useRef, useEffect, useCallback } from "react"
import {
  Send,
  Bot,
  User,
  Loader2,
  BookOpen,
  Calculator,
  GraduationCap,
  Copy,
  Check,
  Paperclip,
  Image as ImageIcon,
  FileText,
  Film,
  X,
  Zap,
  Plus,
  History,
  Lock,
  Trash2,
  MessageSquare,
  ShieldAlert,
  MessageCircle,
  Wrench,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SafeCourseContent } from "@/components/basic/courses/SafeCourseContent"
import { authClient } from "@/payload/auth/client"
import {
  BENGALI_LOADING_STEPS,
  MOOD_VISUALS,
  normalizeBdWhatsapp,
  parseAssistantReply,
  type DelowarMood,
} from "@/lib/ai/parseReplyTags"
import { AdminClassBuilderPanel } from "@/components/basic/dashboard/ai/AdminClassBuilderPanel"
import { parseAdminClassBlocks, type AdminParsedClassItem } from "@/payload/lib/ai/parseAdminClassInput"

interface RagSubjectOption {
  key: string
  label: string
  chapters: Array<{ number: number; name: string; count: number }>
}

interface ChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  timestamp: string
  attachmentNames?: string[]
  modelTag?: string
  mood?: DelowarMood | null
}

interface SavedSessionItem {
  id: string
  title: string
  userMessageCount: number
  isLocked: boolean
  updatedAt: string
}

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "video/mp4",
  "video/webm",
  "video/quicktime",
])

const MAX_BYTES = {
  image: 5 * 1024 * 1024,
  pdf: 15 * 1024 * 1024,
  video: 50 * 1024 * 1024,
}

const QUICK_PROMPTS = [
  { label: "দ্বিঘাত সমীকরণের সূত্র ব্যাখ্যা করো", icon: Calculator },
  { label: "নিউটনের ৩টি সূত্র ছোট করে বুঝিয়ে দাও", icon: BookOpen },
  { label: "পর্যায় সারণি মনে রাখার সহজ উপায় বলো", icon: GraduationCap },
]

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function DashboardAIPage() {
  const { data: session } = authClient.useSession()
  const studentName = session?.user?.name || "শিক্ষার্থী"
  const isAdminUser = (session?.user as { role?: string } | undefined)?.role === "admin"
  const [adminClassBuilderOpen, setAdminClassBuilderOpen] = useState(false)
  const [adminAutoClassItems, setAdminAutoClassItems] = useState<AdminParsedClassItem[] | undefined>(undefined)

  const makeWelcomeMessage = (): ChatMessage => ({
    id: `welcome-${Date.now()}`,
    role: "assistant",
    mood: "happy",
    content: `[[mood:happy]]\nআসসালামু আলাইকুম ${studentName}! আমি **দেলোয়ার স্যার (Nexa AI · Unique Teaching Method)**।\n\nউপর থেকে তোমার **বিষয় ও অধ্যায়** সিলেক্ট করো অথবা সরাসরি প্রশ্ন লেখো — মূল পাঠ্যবই ও বোর্ড প্রশ্নব্যাংক থেকে গল্পে গল্পে, চিত্রসহ একদম পানির মতো সহজ করে বুঝিয়ে দেব ইনশাআল্লাহ!`,
    timestamp: new Date().toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" }),
  })

  const [messages, setMessages] = useState<ChatMessage[]>([makeWelcomeMessage()])
  const [ragCatalog, setRagCatalog] = useState<RagSubjectOption[]>([])
  const [ragSubject, setRagSubject] = useState<string>("")
  const [ragChapter, setRagChapter] = useState<string>("")
  const [chapterPickerExpanded, setChapterPickerExpanded] = useState<boolean>(false)
  const isChapterSelected = Boolean(ragSubject && ragChapter)
  const [sessions, setSessions] = useState<SavedSessionItem[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [userMessageCount, setUserMessageCount] = useState(0)
  const [isLocked, setIsLocked] = useState(false)
  const [loadingSession, setLoadingSession] = useState(false)
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false)

  const [input, setInput] = useState("")
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const [mode, setMode] = useState<"auto" | "auto:fast">("auto")
  const [loading, setLoading] = useState(false)
  const [loadingStepIdx, setLoadingStepIdx] = useState(0)
  const [contacts, setContacts] = useState<{
    whatsapp: string
    technicalWhatsapp?: string
    nonTechnicalWhatsapp?: string
    missingMaterialWhatsapp?: string
  }>({
    whatsapp: "8801883961956",
    technicalWhatsapp: "8801883961956",
    nonTechnicalWhatsapp: "8801883961956",
    missingMaterialWhatsapp: "01892935949",
  })
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Quota & block state (20 questions/day across all chat windows)
  const [unlimited, setUnlimited] = useState(false)
  const [tokensRemaining, setTokensRemaining] = useState<number | null>(20)
  const [dailyTokenLimit, setDailyTokenLimit] = useState<number | null>(20)
  const [imagesRemaining, setImagesRemaining] = useState<number | null>(3)
  const [imagesLimit, setImagesLimit] = useState<number | null>(3)
  const [blockInfo, setBlockInfo] = useState<{
    isBlocked: boolean
    reason?: string
    blockedUntil?: string | null
  }>({ isBlocked: false })

  const scrollRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchSessionsAndQuota = useCallback(async () => {
    try {
      const res = await fetch("/api/ai/sessions", { cache: "no-store" })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d?.success) return
      setSessions(Array.isArray(d.sessions) ? d.sessions : [])
      if (d.quota) {
        if (d.quota.unlimited) {
          setUnlimited(true)
          setImagesRemaining(null)
          setImagesLimit(null)
        } else {
          setUnlimited(false)
          if (typeof d.quota.imagesRemaining === "number") {
            setImagesRemaining(d.quota.imagesRemaining)
          }
          if (typeof d.quota.tokensRemaining === "number") {
            setTokensRemaining(d.quota.tokensRemaining)
          }
          if (typeof d.quota.dailyLimit === "number") {
            setDailyTokenLimit(d.quota.dailyLimit)
          }
          if (typeof d.quota.imagesLimit === "number") {
            setImagesLimit(d.quota.imagesLimit)
          }
        }
      }
      if (d.blockStatus) {
        setBlockInfo({
          isBlocked: Boolean(d.blockStatus.isBlocked),
          reason: d.blockStatus.reason || "",
          blockedUntil: d.blockStatus.blockedUntil || null,
        })
      }
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    fetchSessionsAndQuota()
    fetch("/api/ai/chat")
      .then((r) => r.json())
      .then((d) => {
        if (d?.contacts) setContacts(d.contacts)
      })
      .catch(() => {})
    fetch("/api/ai/rag-catalog")
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.subjects)) {
          setRagCatalog(d.subjects)
        }
      })
      .catch(() => {})
  }, [fetchSessionsAndQuota])

  useEffect(() => {
    if (!loading) {
      setLoadingStepIdx(0)
      return
    }
    const timer = window.setInterval(() => {
      setLoadingStepIdx((prev) => (prev + 1) % BENGALI_LOADING_STEPS.length)
    }, 1600)
    return () => window.clearInterval(timer)
  }, [loading])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
  }, [messages, loading])

  const handleOpenSession = async (sessId: string) => {
    setLoadingSession(true)
    setMobileHistoryOpen(false)
    setFileError(null)
    try {
      const res = await fetch(`/api/ai/sessions/${encodeURIComponent(sessId)}`, { cache: "no-store" })
      const d = await res.json().catch(() => ({}))
      if (res.ok && d?.success && d.session) {
        setActiveSessionId(d.session.id)
        setUserMessageCount(Number(d.session.userMessageCount || 0))
        setIsLocked(Boolean(d.session.isLocked))
        setMessages(
          Array.isArray(d.session.messages) && d.session.messages.length > 0
            ? d.session.messages
            : [makeWelcomeMessage()],
        )
      }
    } finally {
      setLoadingSession(false)
    }
  }

  const handleDeleteSession = async (e: React.MouseEvent, sessId: string) => {
    e.stopPropagation()
    try {
      await fetch(`/api/ai/sessions/${encodeURIComponent(sessId)}`, { method: "DELETE" })
      setSessions((prev) => prev.filter((s) => s.id !== sessId))
      if (activeSessionId === sessId) {
        handleNewChat()
      }
    } catch {
      // ignore
    }
  }

  const handleNewChat = () => {
    setActiveSessionId(null)
    setUserMessageCount(0)
    setIsLocked(false)
    setFiles([])
    setFileError(null)
    setMobileHistoryOpen(false)
    setMessages([makeWelcomeMessage()])
  }

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1500)
    } catch {
      // ignore
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null)
    const selected = Array.from(e.target.files || [])
    if (selected.length === 0) return

    const validToAdd: File[] = []
    for (const f of selected) {
      const mime = (f.type || "").toLowerCase()
      if (!ALLOWED_MIME_TYPES.has(mime)) {
        setFileError(`"${f.name}" অনুমোদিত নয়। শুধু JPG, PNG, WEBP, PDF, MP4, WEBM বা MOV ফাইল দিন।`)
        continue
      }
      if (f.size === 0) {
        setFileError(`"${f.name}" খালি (0 byte) ফাইল।`)
        continue
      }
      const limit = mime.startsWith("image/")
        ? MAX_BYTES.image
        : mime === "application/pdf"
        ? MAX_BYTES.pdf
        : MAX_BYTES.video
      if (f.size > limit) {
        setFileError(`"${f.name}" ফাইলটি সর্বোচ্চ সীমা (${formatBytes(limit)}) অতিক্রম করেছে।`)
        continue
      }
      validToAdd.push(f)
    }

    if (validToAdd.length > 0) {
      setFiles((prev) => [...prev, ...validToAdd].slice(0, 4))
    }
    e.target.value = ""
  }

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx))
    setFileError(null)
  }

  const sendMessage = async (textOverride?: string) => {
    const query = (textOverride ?? input).trim()
    const attachedNow = textOverride ? [] : files
    if ((!query && attachedNow.length === 0) || loading || (!unlimited && blockInfo.isBlocked)) return

    // Admin Chat Intercept: if admin pastes YouTube/Slide class links directly in chat, auto-fill the form + preview
    if (isAdminUser && attachedNow.length === 0 && /(youtube\.com|youtu\.be)/i.test(query)) {
      const parsed = parseAdminClassBlocks(query)
      if (parsed.length > 0) {
        setAdminAutoClassItems(parsed)
        setAdminClassBuilderOpen(true)
        const nowTime = new Date().toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" })
        setMessages((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, role: "user", content: query, timestamp: nowTime },
          {
            id: `a-${Date.now() + 1}`,
            role: "assistant",
            content: `${parsed.length}টি ক্লাস ও YouTube লিংক যাচাই করে নিচের/উপরের অটো-ফর্ম পূরণ করা হয়েছে। ক্লাস প্রিভিউ দেখে সাবজেক্ট ও কোর্স নির্বাচন করে পাবলিশ করুন।`,
            timestamp: nowTime,
          },
        ])
        if (!textOverride) setInput("")
        return
      }
    }

    // Mandatory subject & chapter check before chatting
    if (!isChapterSelected) {
      setFileError("চ্যাট শুরু করতে অবশ্যই উপর থেকে বিষয় ও অধ্যায় নির্বাচন করুন।")
      return
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: query || "ফাইলটি সহজ ভাষায় বুঝিয়ে দাও।",
      timestamp: new Date().toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" }),
      attachmentNames: attachedNow.map((f) => f.name),
    }
    setMessages((prev) => [...prev, userMsg])
    if (!textOverride) {
      setInput("")
      setFiles([])
      setFileError(null)
    }
    setLoading(true)

    try {
      const historyPayload = messages.slice(-6).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        text: m.content,
      }))

      let res: Response
      if (attachedNow.length > 0) {
        const formData = new FormData()
        formData.append("message", query)
        formData.append("model", mode)
        formData.append("persistSession", "true")
        if (ragSubject) formData.append("ragSubject", ragSubject)
        if (ragChapter) formData.append("ragChapter", ragChapter)
        if (activeSessionId) formData.append("sessionId", activeSessionId)
        formData.append("history", JSON.stringify(historyPayload))
        for (const f of attachedNow) {
          formData.append("files", f)
        }
        res = await fetch("/api/ai/chat", {
          method: "POST",
          body: formData,
        })
      } else {
        res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: query,
            model: mode,
            persistSession: true,
            ragSubject: ragSubject || undefined,
            ragChapter: ragChapter ? Number(ragChapter) : undefined,
            sessionId: activeSessionId || undefined,
            history: historyPayload,
          }),
        })
      }

      const data = await res.json().catch(() => ({}))

      if (data?.aiBlocked) {
        setBlockInfo({
          isBlocked: true,
          reason: data.error,
          blockedUntil: data.blockedUntil || null,
        })
      }

      if (data?.sessionId) {
        setActiveSessionId(data.sessionId)
        if (typeof data.userMessageCount === "number") setUserMessageCount(data.userMessageCount)
        setIsLocked(Boolean(data.isLocked))
        fetchSessionsAndQuota()
      }
      if (data?.chatLocked) {
        setIsLocked(true)
      }
      if (data?.unlimited) {
        setUnlimited(true)
      } else {
        if (typeof data?.tokensRemaining === "number") {
          setTokensRemaining(data.tokensRemaining)
        } else if (typeof data?.remaining === "number") {
          setTokensRemaining(data.remaining)
        }
        if (typeof data?.dailyLimit === "number") {
          setDailyTokenLimit(data.dailyLimit)
        }
        if (typeof data?.imagesRemaining === "number") {
          setImagesRemaining(data.imagesRemaining)
        }
      }

      const reply =
        data?.reply ||
        data?.response ||
        data?.error ||
        "দুঃখিত, এই মুহূর্তে উত্তর তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করো।"

      const modelTag =
        data?.model === "primary · cached"
          ? "primary · cached"
          : data?.provider === "primary"
          ? "primary"
          : data?.provider === "secondary" || data?.provider === "gemini-backup"
          ? "secondary"
          : undefined

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: reply,
          timestamp: new Date().toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" }),
          modelTag,
          mood: (data?.mood as DelowarMood | undefined) || null,
        },
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: "নেটওয়ার্ক সমস্যার কারণে উত্তর পাওয়া যায়নি। কিছুক্ষণ পর আবার চেষ্টা করো।",
          timestamp: new Date().toLocaleTimeString("bn-BD", { hour: "2-digit", minute: "2-digit" }),
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const renderHistoryList = () => (
    <div className="flex flex-col h-full gap-2.5">
      <Button
        type="button"
        onClick={handleNewChat}
        className="w-full h-9 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold gap-1.5 cursor-pointer shrink-0"
      >
        <Plus className="size-4" />
        <span>নতুন চ্যাট</span>
      </Button>

      <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
        {sessions.length === 0 ? (
          <p className="text-[11px] text-muted-foreground text-center py-6">
            এখনো কোনো সেভ করা চ্যাট নেই।
          </p>
        ) : (
          sessions.map((s) => {
            const isActive = activeSessionId === s.id
            return (
              <div
                key={s.id}
                onClick={() => handleOpenSession(s.id)}
                className={`group flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  isActive
                    ? "border-indigo-500/50 bg-indigo-500/12 text-foreground"
                    : "border-border/60 bg-background/60 hover:bg-muted/60 text-muted-foreground hover:text-foreground"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <MessageSquare className="size-3 shrink-0 text-indigo-500" />
                    <span className="text-xs font-semibold truncate">{s.title}</span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-muted-foreground">
                    <span>{s.userMessageCount}টি প্রশ্ন</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteSession(e, s.id)}
                  className="opacity-70 hover:opacity-100 text-muted-foreground hover:text-destructive p-1 cursor-pointer shrink-0"
                  aria-label="Delete chat"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            )
          })
        )}
      </div>
    </div>
  )

  return (
    <div className="max-w-6xl mx-auto w-full min-w-0 flex h-[calc(100dvh-5rem)] sm:h-[calc(100dvh-7.5rem)] gap-3 overflow-hidden">
      {/* Desktop ChatGPT-style History Sidebar */}
      <aside className="hidden lg:flex lg:w-64 shrink-0 flex-col rounded-2xl border border-border/80 bg-card p-3">
        <div className="flex items-center gap-2 pb-2.5 mb-2 border-b border-border/60">
          <History className="size-4 text-indigo-500" />
          <span className="text-xs font-bold text-foreground">চ্যাট হিস্ট্রি</span>
        </div>
        {renderHistoryList()}
      </aside>

      {/* Mobile History Sheet */}
      <Sheet open={mobileHistoryOpen} onOpenChange={setMobileHistoryOpen}>
        <SheetContent side="left" className="w-72 p-4">
          <SheetHeader className="pb-3 border-b border-border/60 mb-3">
            <SheetTitle className="text-sm font-bold flex items-center gap-2">
              <History className="size-4 text-indigo-500" />
              <span>সেভ করা চ্যাট হিস্ট্রি</span>
            </SheetTitle>
          </SheetHeader>
          {renderHistoryList()}
        </SheetContent>
      </Sheet>

      {/* Main Chat Workspace */}
      <div className="flex-1 min-w-0 flex flex-col gap-2 sm:gap-3 overflow-hidden">
        {/* Compact Header */}
        <div className="rounded-xl sm:rounded-2xl border border-indigo-500/25 bg-gradient-to-r from-indigo-500/10 via-card to-sky-500/10 px-3 py-2.5 sm:p-3.5 flex flex-wrap items-center justify-between gap-2 shrink-0 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => setMobileHistoryOpen(true)}
              className="lg:hidden shrink-0 cursor-pointer"
              aria-label="চ্যাট হিস্ট্রি"
            >
              <History className="size-4" />
            </Button>
            <div className="size-8 sm:size-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Bot className="size-4.5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-foreground truncate">Nexa AI · দেলোয়ার স্যার</h1>
              <p className="text-[11px] text-muted-foreground truncate">
                {unlimited
                  ? "অ্যাডমিন মোড • আনলিমিটেড"
                  : `দৈনিক সব চ্যাট মিলিয়ে ${tokensRemaining ?? dailyTokenLimit ?? 20}/${dailyTokenLimit ?? 20}টি প্রশ্ন বাকি`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {unlimited ? (
              <Badge
                variant="outline"
                className="h-8 px-2.5 text-[11px] font-bold border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 tabular-nums"
              >
                ∞ Unlimited
              </Badge>
            ) : (
              <>
                <Badge
                  variant="outline"
                  className="h-8 px-2.5 text-[10px] sm:text-[11px] font-bold border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 tabular-nums"
                  title="সব চ্যাট উইন্ডো মিলিয়ে আজকের বাকি প্রশ্ন"
                >
                  আজকের প্রশ্ন {tokensRemaining ?? dailyTokenLimit ?? 20}/{dailyTokenLimit ?? 20}
                </Badge>
                <Badge
                  variant="outline"
                  className="h-8 px-2 text-[10px] sm:text-[11px] font-bold border-border bg-muted/50 text-foreground tabular-nums"
                  title="আজকের ছবি আপলোড বাকি"
                >
                  ছবি {imagesRemaining ?? 3}/{imagesLimit ?? 3}
                </Badge>
              </>
            )}

            <Button
              type="button"
              variant={mode === "auto:fast" ? "default" : "outline"}
              size="sm"
              onClick={() => setMode((prev) => (prev === "auto" ? "auto:fast" : "auto"))}
              className={`h-8 px-2.5 text-xs gap-1 cursor-pointer ${
                mode === "auto:fast" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : ""
              }`}
              title="AI স্পিড মোড পরিবর্তন করুন"
            >
              <Zap className="size-3.5" />
              <span>{mode === "auto:fast" ? "Fast" : "Auto"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleNewChat}
              className="h-8 px-2.5 text-xs gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span className="hidden sm:inline">নতুন চ্যাট</span>
            </Button>
            {isAdminUser && (
              <Button
                type="button"
                size="sm"
                onClick={() => setAdminClassBuilderOpen((v) => !v)}
                className="h-8 px-2.5 text-xs gap-1 shrink-0 bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>ক্লাস ও স্লাইড অ্যাড</span>
              </Button>
            )}
          </div>
        </div>

        {isAdminUser && adminClassBuilderOpen && (
          <AdminClassBuilderPanel
            initialItems={adminAutoClassItems}
            onClose={() => {
              setAdminClassBuilderOpen(false)
              setAdminAutoClassItems(undefined)
            }}
          />
        )}

        {/* Mandatory Syllabus Subject & Chapter RAG Selector Bar (Mobile-First) */}
        {(() => {
          const activeSubjObj = ragCatalog.find((s) => s.key === ragSubject)
          const activeChapObj = activeSubjObj?.chapters.find((c) => String(c.number) === ragChapter)
          const showCompactMobile = isChapterSelected && !chapterPickerExpanded

          return (
            <div
              className={`rounded-xl border px-3 py-2.5 shrink-0 transition-colors ${
                isChapterSelected
                  ? "border-emerald-500/35 bg-emerald-500/5"
                  : "border-amber-500/50 bg-amber-500/10"
              }`}
            >
              {/* Compact summary bar on mobile when both subject & chapter are selected */}
              {showCompactMobile && (
                <div className="flex sm:hidden items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-foreground truncate">
                        {activeSubjObj?.label || ragSubject}
                      </p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        অধ্যায় {ragChapter}{activeChapObj?.name ? `: ${activeChapObj.name}` : ""}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setChapterPickerExpanded(true)}
                    className="min-h-9 px-2.5 text-xs shrink-0"
                  >
                    পরিবর্তন
                  </Button>
                </div>
              )}

              {/* Full responsive grid (always shown on sm+, or on mobile when not selected / expanded) */}
              <div className={showCompactMobile ? "hidden sm:block space-y-2" : "space-y-2.5"}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <label
                      htmlFor="rag-subject-select"
                      className="block text-[11px] font-bold text-foreground"
                    >
                      বিষয় <span className="text-destructive">*</span>
                    </label>
                    <Select
                      value={ragSubject}
                      onValueChange={(val) => {
                        if (!val) return
                        setRagSubject(val)
                        setRagChapter("")
                        setFileError(null)
                      }}
                    >
                      <SelectTrigger
                        id="rag-subject-select"
                        className="w-full min-h-11 sm:min-h-9 text-xs sm:text-sm bg-background"
                      >
                        <SelectValue placeholder="বিষয় নির্বাচন করুন..." />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {ragCatalog.map((s) => (
                          <SelectItem key={s.key} value={s.key} className="min-h-10 sm:min-h-8 text-xs sm:text-sm">
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <label
                      htmlFor="rag-chapter-select"
                      className="block text-[11px] font-bold text-foreground"
                    >
                      অধ্যায় <span className="text-destructive">*</span>
                    </label>
                    <Select
                      value={ragChapter}
                      disabled={!ragSubject}
                      onValueChange={(v) => {
                        if (!v) return
                        setRagChapter(v)
                        setChapterPickerExpanded(false)
                        setFileError(null)
                      }}
                    >
                      <SelectTrigger
                        id="rag-chapter-select"
                        className="w-full min-h-11 sm:min-h-9 text-xs sm:text-sm bg-background"
                      >
                        <SelectValue placeholder={ragSubject ? "অধ্যায় নির্বাচন করুন..." : "আগে বিষয় বেছে নিন"} />
                      </SelectTrigger>
                      <SelectContent className="max-h-72 max-w-[calc(100vw-2rem)]">
                        {(activeSubjObj?.chapters || []).map((ch) => (
                          <SelectItem
                            key={ch.number}
                            value={String(ch.number)}
                            className="min-h-10 sm:min-h-8 text-xs sm:text-sm"
                          >
                            অধ্যায় {ch.number}: {ch.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {!isChapterSelected ? (
                  <p className="text-[11px] sm:text-xs font-semibold text-amber-800 dark:text-amber-300 leading-snug">
                    চ্যাট করতে বিষয় ও অধ্যায় সিলেক্ট করা বাধ্যতামূলক
                  </p>
                ) : (
                  <div className="flex sm:hidden justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setChapterPickerExpanded(false)}
                      className="h-8 text-xs text-emerald-700 dark:text-emerald-300"
                    >
                      সম্পন্ন
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )
        })()}

        {/* Chat Messages Area */}
        <div
          ref={scrollRef}
          className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden rounded-xl sm:rounded-2xl border border-border/80 bg-card p-3 sm:p-5 space-y-3 sm:space-y-4 overscroll-contain"
        >
          {loadingSession ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="size-6 animate-spin text-indigo-500" />
            </div>
          ) : (
            messages.map((m) => {
              const parsedAssistant = m.role === "assistant" ? parseAssistantReply(m.content) : null
              const activeMood: DelowarMood =
                (m.mood || parsedAssistant?.mood || "happy") as DelowarMood
              const moodMeta = MOOD_VISUALS[activeMood] || MOOD_VISUALS.happy

              return (
              <div
                key={m.id}
                className={`flex items-start gap-2 sm:gap-3 min-w-0 ${m.role === "user" ? "flex-row-reverse" : ""}`}
              >
                <div
                  className={`size-8 sm:size-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : `bg-background border border-border/80 ring-2 ${moodMeta.ringClass} ${
                          moodMeta.shake ? "motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-safe:scale-105" : ""
                        }`
                  }`}
                  title={m.role === "assistant" ? `দেলোয়ার স্যার — ${moodMeta.labelBn}` : undefined}
                >
                  {m.role === "user" ? (
                    <User className="size-3.5 sm:size-4" />
                  ) : (
                    <span className="text-base sm:text-lg leading-none select-none" role="img" aria-label={moodMeta.labelBn}>
                      {moodMeta.emoji}
                    </span>
                  )}
                </div>

                <div
                  className={`min-w-0 max-w-[calc(100%-2.5rem)] sm:max-w-[82%] rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 text-sm break-words ${
                    m.role === "user"
                      ? "bg-primary text-primary-foreground rounded-tr-sm"
                      : "bg-muted/35 border border-border/60 text-foreground rounded-tl-sm"
                  }`}
                >
                  {m.role === "assistant" && (
                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="text-xs font-bold text-foreground">দেলোয়ার স্যার</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${moodMeta.toneClass}`}
                      >
                        <span aria-hidden="true">{moodMeta.emoji}</span>
                        <span>{moodMeta.labelBn}</span>
                      </span>
                    </div>
                  )}
                  {m.attachmentNames && m.attachmentNames.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-1.5">
                      {m.attachmentNames.map((fname, i) => (
                        <Badge
                          key={`${fname}-${i}`}
                          variant="secondary"
                          className="text-[10px] bg-white/15 text-primary-foreground border-0"
                        >
                          {fname}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {m.role === "assistant" && parsedAssistant ? (
                    <>
                      <SafeCourseContent content={parsedAssistant.cleanText} className="text-foreground text-[13px] sm:text-sm" />
                      {parsedAssistant.options.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-border/60 flex flex-wrap gap-1.5">
                          {parsedAssistant.options.map((opt, optIdx) => (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={loading}
                              onClick={() => sendMessage(opt)}
                              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 transition cursor-pointer text-left"
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                      {!m.id.startsWith("welcome-") && !isLocked && (
                        <div className="mt-2.5 pt-2 border-t border-border/50 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => sendMessage("স্যার, এটা আরেকটু সহজ করে বুঝিয়ে দেন, বুঝিনি!")}
                            className="text-[11px] font-medium px-2.5 py-1 rounded-md border border-border/80 bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition cursor-pointer"
                          >
                            😅 বুঝিনি, আবার বুঝান
                          </button>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => sendMessage("বুঝেছি স্যার! এখন এই টপিক থেকে একটা বোর্ড MCQ টেস্ট নেন।")}
                            className="text-[11px] font-medium px-2.5 py-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 transition cursor-pointer"
                          >
                            ✅ বুঝেছি, MCQ টেস্ট নেন
                          </button>
                        </div>
                      )}
                      {parsedAssistant.missingReport && (
                        <div className="mt-2.5 pt-2 border-t border-rose-500/25">
                          <a
                            href={`https://wa.me/${normalizeBdWhatsapp(contacts.missingMaterialWhatsapp, "8801892935949")}?text=${encodeURIComponent(
                              `আসসালামু আলাইকুম, "${parsedAssistant.missingReport.course}" কোর্সে "${parsedAssistant.missingReport.item}" মিসিং আছে (Nexa AI যাচাইকৃত)। অনুগ্রহ করে যুক্ত করে দিন।`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-2xs"
                          >
                            <MessageCircle className="size-3.5" />
                            মিসিং ক্লাস/স্লাইড রিপোর্ট করুন (WhatsApp)
                          </a>
                        </div>
                      )}
                      {parsedAssistant.showWhatsappHelp && (
                        <div className="mt-2.5 pt-2 border-t border-border/60 flex flex-wrap gap-2">
                          <a
                            href={`https://wa.me/${(contacts.technicalWhatsapp || contacts.whatsapp).replace(/[^0-9]/g, "")}?text=${encodeURIComponent("আসসালামু আলাইকুম, আমার টেকনিক্যাল/কোর্স বিষয়ে সরাসরি সহায়তা প্রয়োজন।")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-2xs"
                          >
                            <Wrench className="size-3.5" />
                            টেকনিক্যাল WhatsApp
                          </a>
                          <a
                            href={`https://wa.me/${(contacts.nonTechnicalWhatsapp || contacts.whatsapp).replace(/[^0-9]/g, "")}?text=${encodeURIComponent("আসসালামু আলাইকুম, আমি কোর্স/রুটিন সম্পর্কে জানতে চাই।")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-2xs"
                          >
                            <MessageCircle className="size-3.5" />
                            সাধারণ WhatsApp
                          </a>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="whitespace-pre-wrap leading-relaxed break-words text-[13px] sm:text-sm">{m.content}</p>
                  )}

                  <div
                    className={`flex items-center gap-2 mt-1.5 text-[10px] ${
                      m.role === "user" ? "justify-end text-primary-foreground/75" : "justify-between text-muted-foreground"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span>{m.timestamp}</span>
                      {m.role === "assistant" && m.modelTag && (
                        <code className="rounded bg-muted/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground border border-border/50 truncate max-w-[190px]">
                          {m.modelTag}
                        </code>
                      )}
                    </div>
                    {m.role === "assistant" && (
                      <button
                        type="button"
                        onClick={() => handleCopy(m.id, parsedAssistant?.cleanText || m.content)}
                        className="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer shrink-0"
                        aria-label="Copy response"
                      >
                        {copiedId === m.id ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
                        <span>{copiedId === m.id ? "কপি হয়েছে" : "কপি"}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
              )
            })
          )}

          {loading && (
            <div className="flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2 w-fit">
              <div className="size-6 rounded-lg bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                <Loader2 className="size-3.5 animate-spin" />
              </div>
              <span className="font-medium">{BENGALI_LOADING_STEPS[loadingStepIdx]}</span>
            </div>
          )}
        </div>

        {/* Quick Prompts */}
        {messages.length <= 2 && !isLocked && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0 no-scrollbar">
            {QUICK_PROMPTS.map((q) => {
              const Icon = q.icon
              return (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => sendMessage(q.label)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card hover:bg-muted/60 px-3 py-1.5 text-[11px] font-medium text-foreground transition-colors cursor-pointer shrink-0"
                >
                  <Icon className="size-3.5 text-indigo-500 shrink-0" />
                  <span className="whitespace-nowrap">{q.label}</span>
                </button>
              )
            })}
          </div>
        )}

        {/* Selected Attachments Preview + Error */}
        {(files.length > 0 || fileError) && (
          <div className="space-y-1.5 shrink-0">
            {fileError && <p className="text-[11px] font-medium text-destructive px-1">{fileError}</p>}
            {files.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-1">
                {files.map((f, idx) => {
                  const isImg = f.type.startsWith("image/")
                  const isPdf = f.type === "application/pdf"
                  return (
                    <div
                      key={`${f.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-foreground"
                    >
                      {isImg ? (
                        <ImageIcon className="size-3.5 text-emerald-500 shrink-0" />
                      ) : isPdf ? (
                        <FileText className="size-3.5 text-rose-500 shrink-0" />
                      ) : (
                        <Film className="size-3.5 text-sky-500 shrink-0" />
                      )}
                      <span className="max-w-[140px] truncate">{f.name}</span>
                      <span className="text-[10px] text-muted-foreground">({formatBytes(f.size)})</span>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="text-muted-foreground hover:text-destructive cursor-pointer ml-0.5"
                        aria-label="Remove attachment"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Block Banner OR 5-Message Thread Lock Banner OR Input Composer */}
        {!unlimited && blockInfo.isBlocked ? (
          <div className="rounded-xl sm:rounded-2xl border border-destructive/40 bg-destructive/10 p-3.5 flex items-center gap-2.5 shrink-0 text-xs font-semibold text-destructive">
            <ShieldAlert className="size-4.5 shrink-0" />
            <span>
              {blockInfo.reason || "অনুপযুক্ত কনটেন্ট বা অ্যাডমিন নিষেধাজ্ঞার কারণে Nexa AI সাময়িকভাবে বন্ধ রয়েছে।"}
            </span>
          </div>
        ) : !unlimited && isLocked ? (
          <div className="rounded-xl sm:rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Lock className="size-4 shrink-0" />
              <span>এই চ্যাটে ৫টি মেসেজ সম্পন্ন হয়েছে। নতুন টপিকে আলোচনা করতে নতুন চ্যাট শুরু করুন।</span>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleNewChat}
              className="h-8 px-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold gap-1.5 cursor-pointer"
            >
              <Plus className="size-3.5" />
              <span>নতুন চ্যাট শুরু করুন</span>
            </Button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
            className="rounded-xl sm:rounded-2xl border border-border/80 bg-card p-1.5 sm:p-2 flex items-end gap-1.5 sm:gap-2 shrink-0 min-w-0"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,video/webm,video/quicktime"
              onChange={handleFileSelect}
              className="hidden"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              className="size-10 rounded-xl text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
              title="ছবি, PDF বা ভিডিও যুক্ত করুন"
              aria-label="ছবি, PDF বা ভিডিও যুক্ত করুন"
            >
              <Paperclip className="size-4.5" />
            </Button>

            <Textarea
              value={input}
              disabled={!isChapterSelected && !isAdminUser}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  sendMessage()
                }
              }}
              rows={1}
              placeholder={
                isChapterSelected
                  ? "প্রশ্ন লিখো অথবা ছবি/PDF/ভিডিও দাও..."
                  : "চ্যাট শুরু করতে আগে উপর থেকে বিষয় ও অধ্যায় নির্বাচন করো..."
              }
              className="min-h-10 max-h-28 resize-none border-0 bg-transparent focus-visible:ring-0 text-sm px-2 py-2"
            />
            <Button
              type="submit"
              disabled={loading || (!isChapterSelected && !isAdminUser) || (!input.trim() && files.length === 0)}
              className="h-10 px-3 sm:px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold gap-1.5 shrink-0 cursor-pointer"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              <span className="hidden sm:inline">পাঠান</span>
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
