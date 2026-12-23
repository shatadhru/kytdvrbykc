"use client"

import React, { useState, useEffect, useRef } from "react"
import Link from "next/link"
import katex from "katex"
import "katex/dist/katex.min.css"
import {
  Bot,
  Send,
  X,
  Minus,
  MessageCircle,
  Phone,
  ArrowRight,
  Loader2,
  HelpCircle,
  RefreshCw,
  ExternalLink,
  GraduationCap,
  BookOpen,
  ArrowLeft,
  KeyRound,
  Wrench,
  Maximize2,
  Minimize2,
  GripVertical,
} from "lucide-react"
import { SafeCourseContent } from "@/components/basic/courses/SafeCourseContent"
import { CloudflareTurnstile } from "@/components/ui/CloudflareTurnstile"
import { authClient } from "@/payload/auth/client"
import {
  BENGALI_LOADING_STEPS,
  normalizeBdWhatsapp,
  parseAssistantReply,
} from "@/lib/ai/parseReplyTags"

interface CourseCardItem {
  title: string
  slug: string
  image?: string
  price?: string | number
}

function parseCourseCardsAndText(rawText: string): { cleanText: string; cards: CourseCardItem[] } {
  const cards: CourseCardItem[] = []
  const cardRegex = /\[COURSE_CARD:\s*(\{.*?\})\s*\]/gi

  let match: RegExpExecArray | null
  while ((match = cardRegex.exec(rawText)) !== null) {
    try {
      const parsed = JSON.parse(match[1])
      if (parsed && (parsed.slug || parsed.title)) {
        cards.push({
          title: parsed.title || "কোর্স",
          slug: parsed.slug || "",
          image: parsed.image || "",
          price: parsed.price || "",
        })
      }
    } catch {
      // Ignore JSON parsing errors
    }
  }

  const cleanText = rawText.replace(cardRegex, "").trim()
  return { cleanText, cards }
}

function renderLatexSegment(expr: string, displayMode: boolean, key: number) {
  try {
    const html = katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    })
    if (displayMode) {
      return (
        <div
          key={key}
          className="my-2 overflow-x-auto py-1 text-center"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )
    }
    return (
      <span
        key={key}
        className="inline align-baseline [&_.katex]:text-[0.95em]"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    )
  } catch {
    return <span key={key}>{expr}</span>
  }
}

function renderFormattedMessageText(text: string) {
  // Support fenced code blocks, display/inline LaTeX ($$...$$, \[...\], $...$, \(...\)), inline code, bold, italic, and links
  const tokenRegex =
    /(```[\s\S]*?```|\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$[^$\n]+?\$|\\\([^\n]+?\\\)|`[^`\n]+`|\[.*?\]\(.*?\)|\*\*.*?\*\*)/g
  const segments = text.split(tokenRegex)

  return segments.map((seg, idx) => {
    if (!seg) return null
    if (seg.startsWith("```") && seg.endsWith("```") && seg.length > 6) {
      const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, "")
      return (
        <pre
          key={idx}
          className="my-2 overflow-x-auto rounded-lg border border-border bg-muted/80 p-2.5 text-[11px] font-mono text-foreground"
        >
          <code>{inner}</code>
        </pre>
      )
    }
    if (seg.startsWith("$$") && seg.endsWith("$$") && seg.length > 4) {
      return renderLatexSegment(seg.slice(2, -2), true, idx)
    }
    if (seg.startsWith("\\[") && seg.endsWith("\\]") && seg.length > 4) {
      return renderLatexSegment(seg.slice(2, -2), true, idx)
    }
    if (seg.startsWith("$") && seg.endsWith("$") && seg.length > 2) {
      return renderLatexSegment(seg.slice(1, -1), false, idx)
    }
    if (seg.startsWith("\\(") && seg.endsWith("\\)") && seg.length > 4) {
      return renderLatexSegment(seg.slice(2, -2), false, idx)
    }
    if (seg.startsWith("`") && seg.endsWith("`") && seg.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground"
        >
          {seg.slice(1, -1)}
        </code>
      )
    }
    if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {seg.slice(2, -2)}
        </strong>
      )
    }
    const linkMatch = seg.match(/^\[(.*?)\]\((.*?)\)$/)
    if (linkMatch) {
      const [, label, href] = linkMatch
      return (
        <Link
          key={idx}
          href={href}
          className="text-primary underline hover:opacity-80 font-medium transition"
        >
          {label}
        </Link>
      )
    }
    return <span key={idx}>{seg}</span>
  })
}

interface Message {
  id: string
  sender: "user" | "bot"
  text: string
  time: string
}

interface AIStatus {
  enabled: boolean
  botName: string
  botSubtitle: string
  remaining: number
  dailyLimit: number
  isEnrolled: boolean
  contacts: {
    whatsapp: string
    technicalWhatsapp?: string
    nonTechnicalWhatsapp?: string
    missingMaterialWhatsapp?: string
    messenger: string
  }
  limitReachedMessage: string
}

const DEFAULT_SUGGESTIONS = [
  "আমার ক্লাস রুটিন ও লেকচার-স্লাইড স্ট্যাটাস দেখাও 📅",
  "আমাদের কি কি কোর্স আছে? 🎓",
  "আমি কোন কোন কোর্সে ভর্তি আছি? 📚",
  "কোর্স ফি ও ভর্তি প্রক্রিয়া কী? 💳",
]

export default function PuchuAIChat() {
  const { data: session } = authClient.useSession()
  const isLoggedIn = Boolean(session?.user?.id)
  const [isOpen, setIsOpen] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [loadingStepIdx, setLoadingStepIdx] = useState(0)
  const [chatWidth, setChatWidth] = useState(410)
  const [chatHeight, setChatHeight] = useState(550)
  const isResizingRef = useRef(false)
  const resizeStartRef = useRef({ x: 0, width: 410 })
  const [status, setStatus] = useState<AIStatus>({
    enabled: true,
    botName: "Nexa AI",
    botSubtitle: "ইউনিক টিচিং মেথডের স্মার্ট অ্যাসিস্ট্যান্ট",
    remaining: 3,
    dailyLimit: 3,
    isEnrolled: false,
    contacts: {
      whatsapp: "8801883961956",
      technicalWhatsapp: "8801883961956",
      nonTechnicalWhatsapp: "8801700000000",
      missingMaterialWhatsapp: "01892935949",
      messenger: "https://m.me/uniqueteachingmethod",
    },
    limitReachedMessage: "আজ তোমার প্রশ্ন করার দৈনিক কোটা শেষ হয়ে গেছে!",
  })

  // In-chat Password Reset Panel state
  const [resetOpen, setResetOpen] = useState(false)
  const [resetStep, setResetStep] = useState<"email" | "otp" | "password" | "done">("email")
  const [resetEmail, setResetEmail] = useState("")
  const [resetOtp, setResetOtp] = useState("")
  const [resetToken, setResetToken] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [turnstileToken, setTurnstileToken] = useState("")
  const [resetLoading, setResetLoading] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  const [resetMsg, setResetMsg] = useState<string | null>(null)

  // Draggable state for floating button
  const [btnPos, setBtnPos] = useState({ x: 0, y: 0 })
  const isDraggingRef = useRef(false)
  const hasMovedRef = useRef(false)
  const dragStartRef = useRef({ x: 0, y: 0, btnX: 0, btnY: 0 })
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Initialize position to bottom-right corner safely on client mount
  useEffect(() => {
    setIsMounted(true)
    const initX = Math.max(16, window.innerWidth - 90)
    const initY = Math.max(16, window.innerHeight - 100)

    try {
      const savedPos = localStorage.getItem("puchu_ai_pos")
      if (savedPos) {
        const parsed = JSON.parse(savedPos)
        if (
          typeof parsed.x === "number" &&
          typeof parsed.y === "number" &&
          parsed.x > 0 &&
          parsed.x < window.innerWidth - 40 &&
          parsed.y > 0 &&
          parsed.y < window.innerHeight - 40
        ) {
          setBtnPos(parsed)
          return
        }
      }
    } catch {
      // ignore localStorage errors
    }
    setBtnPos({ x: initX, y: initY })
  }, [])

  // Fetch status on load
  useEffect(() => {
    fetchStatus()
  }, [])

  const fetchStatus = async () => {
    try {
      const res = await fetch("/api/ai/chat")
      if (res.ok) {
        const data = await res.json()
        if (data.success) {
          setStatus({
            enabled: data.enabled !== false,
            botName: data.botName || "Nexa AI",
            botSubtitle: data.botSubtitle || "ইউনিক টিচিং মেথডের স্মার্ট অ্যাসিস্ট্যান্ট",
            remaining: typeof data.remaining === "number" ? data.remaining : 3,
            dailyLimit: typeof data.dailyLimit === "number" ? data.dailyLimit : 3,
            isEnrolled: Boolean(data.isEnrolled),
            contacts: data.contacts || {
              whatsapp: "8801883961956",
              messenger: "https://m.me/uniqueteachingmethod",
            },
            limitReachedMessage:
              data.limitReachedMessage || "আজ তোমার প্রশ্ন করার দৈনিক কোটা শেষ হয়ে গেছে!",
          })

          // Setup initial welcome greeting if empty
          if (messages.length === 0) {
            setMessages([
              {
                id: "initial-greeting",
                sender: "bot",
                text: `স্বাগতম! আমি ${data.botName || "Nexa AI"}, দেলোয়ার স্যারের ইউনিক টিচিং মেথডের ডিজিটাল অ্যাসিস্ট্যান্ট। কোর্স, সিলেবাস বা যেকোনো তথ্যের জন্য আমাকে জিজ্ঞেস করতে পারেন।`,
                time: new Date().toLocaleTimeString("bn-BD", {
                  hour: "2-digit",
                  minute: "2-digit",
                }),
              },
            ])
          }
        }
      }
    } catch (err) {
      console.warn("Could not fetch Puchu AI status:", err)
    }
  }

  // Rotate Bengali Claude-style loading text while generating
  useEffect(() => {
    if (!isLoading) {
      setLoadingStepIdx(0)
      return
    }
    const timer = window.setInterval(() => {
      setLoadingStepIdx((prev) => (prev + 1) % BENGALI_LOADING_STEPS.length)
    }, 1600)
    return () => window.clearInterval(timer)
  }, [isLoading])

  // Auto scroll to bottom
  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [messages, isOpen, isLoading])

  // Dragging event handlers for the toggle button
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = true
    hasMovedRef.current = false
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      btnX: btnPos.x,
      btnY: btnPos.y,
    }
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return
    const dx = e.clientX - dragStartRef.current.x
    const dy = e.clientY - dragStartRef.current.y

    if (Math.hypot(dx, dy) > 6) {
      hasMovedRef.current = true
    }

    const newX = Math.min(Math.max(12, dragStartRef.current.btnX + dx), window.innerWidth - 76)
    const newY = Math.min(Math.max(12, dragStartRef.current.btnY + dy), window.innerHeight - 76)

    setBtnPos({ x: newX, y: newY })
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return
    isDraggingRef.current = false
    try {
      ;(e.target as HTMLElement).releasePointerCapture(e.pointerId)
    } catch {
      // ignore
    }

    if (!hasMovedRef.current) {
      // Pure click -> Toggle open/close
      setIsOpen((prev) => !prev)
    } else {
      // Was dragged -> save position
      try {
        localStorage.setItem("puchu_ai_pos", JSON.stringify(btnPos))
      } catch {
        // ignore
      }
    }
  }

  // Send message
  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || input).trim()
    if (!text || isLoading) return

    if (status.remaining <= 0) {
      return
    }

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: "user",
      text,
      time: new Date().toLocaleTimeString("bn-BD", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    }

    setMessages((prev) => [...prev, userMsg])
    setInput("")
    setIsLoading(true)

    // Build history for API
    const historyPayload = messages
      .slice(-6)
      .map((m) => ({
        role: m.sender === "user" ? ("user" as const) : ("model" as const),
        text: m.text,
      }))

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
          surface: "live_help",
        }),
      })

      const data = await res.json()

      if (data.limitReached) {
        setStatus((prev) => ({ ...prev, remaining: 0 }))
        const botMsg: Message = {
          id: `bot-${Date.now()}`,
          sender: "bot",
          text: data.reply || status.limitReachedMessage,
          time: new Date().toLocaleTimeString("bn-BD", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        }
        setMessages((prev) => [...prev, botMsg])
      } else if (data.success && data.reply) {
        if (typeof data.remaining === "number") {
          setStatus((prev) => ({
            ...prev,
            remaining: data.remaining,
            dailyLimit: data.dailyLimit ?? prev.dailyLimit,
            isEnrolled: data.isEnrolled ?? prev.isEnrolled,
            contacts: data.contacts ?? prev.contacts,
          }))
        }
        const botMsg: Message = {
          id: `bot-${Date.now()}`,
          sender: "bot",
          text: data.reply,
          time: new Date().toLocaleTimeString("bn-BD", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        }
        setMessages((prev) => [...prev, botMsg])
      } else {
        const errorText = data.reply || data.error || "মিউ 😿 একটি সমস্যা হয়েছে! অনুগ্রহ করে আবার চেষ্টা করো।"
        const botMsg: Message = {
          id: `bot-${Date.now()}`,
          sender: "bot",
          text: errorText,
          time: new Date().toLocaleTimeString("bn-BD", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        }
        setMessages((prev) => [...prev, botMsg])
      }
    } catch {
      const botMsg: Message = {
        id: `bot-${Date.now()}`,
        sender: "bot",
        text: "মিউ 😿 নেটওয়ার্ক সমস্যা হয়েছে! দয়া করে একটু পর আবার চেষ্টা করো বা সরাসরি যোগাযোগ করো 🐾",
        time: new Date().toLocaleTimeString("bn-BD", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      }
      setMessages((prev) => [...prev, botMsg])
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  if (!isMounted || !status.enabled) return null

  const cleanWhatsappNumber = status.contacts.whatsapp?.replace(/[^0-9]/g, "") || "8801700000000"
  const whatsappUrl = `https://wa.me/${cleanWhatsappNumber}?text=${encodeURIComponent(
    "আসসালামু আলাইকুম দেলোয়ার স্যার, আমি কোর্স সংক্রান্ত বিষয়ে জানতে চাই।"
  )}`
  const messengerUrl =
    status.contacts.messenger?.startsWith("http")
      ? status.contacts.messenger
      : `https://m.me/${status.contacts.messenger || "uniqueteachingmethod"}`

  // Determine chat window positioning: anchored nicely near the button
  // If button is on right half, open to the left; if on left half, open to the right.
  const isRightSide = btnPos.x > window.innerWidth / 2
  const isBottomSide = btnPos.y > window.innerHeight / 2

  return (
    <>
      {/* 1. Sleek Redesigned Floating Launcher Pill */}
      <div
        style={{
          position: "fixed",
          left: `${btnPos.x}px`,
          top: `${btnPos.y}px`,
          zIndex: 99999,
          touchAction: "none",
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="group select-none cursor-grab active:cursor-grabbing transition-transform active:scale-95"
        title="লাইভ হেল্প চ্যাট — কোর্স ও সাপোর্ট সহায়তা"
      >
        <div className="relative flex items-center justify-center size-12 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/25 ring-2 ring-background transition-all">
          <MessageCircle className="size-5" aria-hidden="true" />
          <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-emerald-400 ring-2 ring-indigo-600" />
        </div>
      </div>

      {/* 2. Floating Chat Window Modal */}
      {isOpen && (
        <div
          style={{
            position: "fixed",
            zIndex: 99998,
            ...(window.innerWidth < 640
              ? {
                  left: "12px",
                  right: "12px",
                  bottom: "16px",
                  maxHeight: "84vh",
                }
              : {
                  left: isRightSide
                    ? `${Math.max(16, Math.min(window.innerWidth - chatWidth - 16, btnPos.x - chatWidth + 30))}px`
                    : `${Math.max(16, Math.min(window.innerWidth - chatWidth - 16, btnPos.x + 80))}px`,
                  top: isBottomSide
                    ? `${Math.max(16, btnPos.y - chatHeight)}px`
                    : `${Math.min(window.innerHeight - chatHeight - 24, btnPos.y + 20)}px`,
                  width: `${Math.min(chatWidth, window.innerWidth - 32)}px`,
                  height: `${Math.min(chatHeight, window.innerHeight - 32)}px`,
                }),
          }}
          className="flex flex-col rounded-2xl bg-card/98 text-card-foreground border border-border shadow-2xl backdrop-blur-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        >
          {/* Desktop Left Resize Handle */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="চ্যাট উইন্ডোর প্রস্থ পরিবর্তন করুন"
            onPointerDown={(e) => {
              if (window.innerWidth < 640) return
              e.preventDefault()
              isResizingRef.current = true
              resizeStartRef.current = { x: e.clientX, width: chatWidth }
              const handleMove = (ev: PointerEvent) => {
                if (!isResizingRef.current) return
                const delta = isRightSide
                  ? resizeStartRef.current.x - ev.clientX
                  : ev.clientX - resizeStartRef.current.x
                const nextW = Math.max(
                  360,
                  Math.min(Math.min(860, window.innerWidth - 32), resizeStartRef.current.width + delta)
                )
                setChatWidth(nextW)
              }
              const handleUp = () => {
                isResizingRef.current = false
                window.removeEventListener("pointermove", handleMove)
                window.removeEventListener("pointerup", handleUp)
              }
              window.addEventListener("pointermove", handleMove)
              window.addEventListener("pointerup", handleUp)
            }}
            className="hidden sm:flex items-center justify-center absolute left-0 top-12 bottom-12 w-2.5 cursor-ew-resize z-20 hover:bg-indigo-500/15 transition-colors group/resize"
            title="টেনে প্রস্থ ছোট-বড় করুন"
          >
            <GripVertical className="size-3 text-muted-foreground/50 group-hover/resize:text-indigo-500" />
          </div>

          {/* Header */}
          <div className="relative flex items-center justify-between px-4 py-3 bg-muted/40 border-b border-border">
            <div className="flex items-center gap-2.5">
              <div className="relative flex items-center justify-center size-9 rounded-xl bg-primary text-primary-foreground shadow-xs">
                <Bot className="size-5" />
                <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full bg-emerald-500 border-2 border-card" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                  {status.botName}
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary font-semibold">
                    {status.isEnrolled ? "এনরোল্ড শিক্ষার্থী" : "শিক্ষার্থী"}
                  </span>
                </h3>
                <p className="text-[11px] text-muted-foreground line-clamp-1">{status.botSubtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const expanded = chatWidth >= 620
                  setChatWidth(expanded ? 410 : Math.min(760, window.innerWidth - 36))
                  setChatHeight(expanded ? 550 : Math.min(680, window.innerHeight - 40))
                }}
                className="hidden sm:inline-flex p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                title={chatWidth >= 620 ? "ছোট করুন" : "বড় ও চওড়া করুন"}
                aria-label="Resize chat window"
              >
                {chatWidth >= 620 ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
              </button>

              {!isLoggedIn && (
                <button
                  type="button"
                  onClick={() => {
                    setResetOpen((v) => !v)
                    setResetError(null)
                    setResetMsg(null)
                  }}
                  className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 hover:bg-amber-500/20 transition cursor-pointer flex items-center gap-1"
                  title="পাসওয়ার্ড রিসেট"
                >
                  <KeyRound className="size-3" />
                  <span>পাসওয়ার্ড</span>
                </button>
              )}

              {/* Minimize / Close */}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Messages Container OR In-Chat Password Reset Panel */}
          {resetOpen && !isLoggedIn ? (
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-background/60">
              <div className="flex items-center gap-2 pb-2 border-b border-border">
                <button
                  type="button"
                  onClick={() => {
                    setResetOpen(false)
                    setResetError(null)
                    setResetMsg(null)
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold hover:bg-muted cursor-pointer"
                >
                  <ArrowLeft className="size-3.5" />
                  <span>পিছনে যান</span>
                </button>
                <span className="text-xs font-bold text-foreground">নিরাপদ পাসওয়ার্ড রিসেট</span>
              </div>

              {resetError && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {resetError}
                </div>
              )}
              {resetMsg && (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  {resetMsg}
                </div>
              )}

              {resetStep === "email" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    setResetError(null)
                    setResetMsg(null)
                    setResetLoading(true)
                    try {
                      const res = await fetch("/api/auth/ai-reset", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "send_otp", email: resetEmail }),
                      })
                      const d = await res.json().catch(() => ({}))
                      if (!res.ok || !d.success) throw new Error(d.error || "কোড পাঠানো যায়নি")
                      setResetMsg(d.message)
                      setResetStep("otp")
                    } catch (err: any) {
                      setResetError(err?.message || "সমস্যা হয়েছে")
                    } finally {
                      setResetLoading(false)
                    }
                  }}
                  className="space-y-3"
                >
                  <p className="text-xs text-muted-foreground">
                    আপনার অ্যাকাউন্টের ইমেইল দিন। ইমেইলে ৬-সংখ্যার একটি কোড পাঠানো হবে।
                  </p>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="w-full rounded-xl bg-primary text-primary-foreground py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {resetLoading ? "পাঠানো হচ্ছে..." : "ভেরিফিকেশন কোড পাঠান"}
                  </button>
                </form>
              )}

              {resetStep === "otp" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    setResetError(null)
                    setResetLoading(true)
                    try {
                      const res = await fetch("/api/auth/ai-reset", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "verify_otp", email: resetEmail, otp: resetOtp }),
                      })
                      const d = await res.json().catch(() => ({}))
                      if (!res.ok || !d.success) throw new Error(d.error || "কোড মেলেনি")
                      setResetToken(d.resetToken)
                      setResetMsg("কোড যাচাই সফল! এখন নতুন পাসওয়ার্ড দিন।")
                      setResetStep("password")
                    } catch (err: any) {
                      setResetError(err?.message || "সমস্যা হয়েছে")
                    } finally {
                      setResetLoading(false)
                    }
                  }}
                  className="space-y-3"
                >
                  <p className="text-xs text-muted-foreground">
                    ইমেইলে পাঠানো ৬-সংখ্যার কোডটি লিখুন:
                  </p>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value)}
                    placeholder="৬-সংখ্যার কোড"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs font-mono tracking-widest"
                  />
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="w-full rounded-xl bg-primary text-primary-foreground py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {resetLoading ? "যাচাই হচ্ছে..." : "কোড যাচাই করুন"}
                  </button>
                </form>
              )}

              {resetStep === "password" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    setResetError(null)
                    setResetLoading(true)
                    try {
                      const res = await fetch("/api/auth/ai-reset", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "reset_password",
                          email: resetEmail,
                          resetToken,
                          newPassword,
                          confirmPassword,
                          turnstileToken,
                        }),
                      })
                      const d = await res.json().catch(() => ({}))
                      if (!res.ok || !d.success) throw new Error(d.error || "পরিবর্তন করা যায়নি")
                      setResetMsg(d.message)
                      setResetStep("done")
                    } catch (err: any) {
                      setResetError(err?.message || "সমস্যা হয়েছে")
                    } finally {
                      setResetLoading(false)
                    }
                  }}
                  className="space-y-2.5"
                >
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="পাসওয়ার্ড নিশ্চিত করুন (Confirm Password)"
                    className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs"
                  />
                  <CloudflareTurnstile onVerify={setTurnstileToken} />
                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {resetLoading ? "সেভ হচ্ছে..." : "পাসওয়ার্ড পরিবর্তন করুন"}
                  </button>
                </form>
              )}

              {resetStep === "done" && (
                <div className="space-y-3 pt-2">
                  <Link
                    href="/auth/login"
                    className="block w-full text-center rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 text-xs font-bold"
                  >
                    এখনই লগইন করুন
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-background/50">
            {messages.map((m) => {
              const isUser = m.sender === "user"
              const parsed = isUser
                ? { cleanText: m.text, cards: [], options: [], showWhatsappHelp: false, missingReport: null }
                : parseAssistantReply(m.text)

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"} max-w-full`}
                >
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed max-w-[92%] whitespace-pre-wrap break-words ${
                      isUser
                        ? "bg-primary text-primary-foreground rounded-br-none shadow-xs"
                        : "bg-muted text-foreground border border-border/80 rounded-bl-none shadow-2xs"
                    }`}
                  >
                    {isUser ? (
                      parsed.cleanText
                    ) : (
                      <>
                        <SafeCourseContent content={parsed.cleanText} className="text-foreground text-xs sm:text-[13px]" />

                        {parsed.options.length > 0 && (
                          <div className="mt-2.5 pt-2 border-t border-border/60 flex flex-wrap gap-1.5">
                            {parsed.options.map((opt, optIdx) => (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleSendMessage(opt)}
                                className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 transition cursor-pointer text-left"
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        )}

                        {parsed.missingReport && (
                          <div className="mt-2.5 pt-2 border-t border-rose-500/25">
                            <a
                              href={`https://wa.me/${normalizeBdWhatsapp(status.contacts.missingMaterialWhatsapp, "8801892935949")}?text=${encodeURIComponent(
                                `আসসালামু আলাইকুম, "${parsed.missingReport.course}" কোর্সে "${parsed.missingReport.item}" মিসিং আছে (Nexa AI যাচাইকৃত)। অনুগ্রহ করে যুক্ত করে দিন।`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition shadow-2xs"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              মিসিং ক্লাস/স্লাইড রিপোর্ট করুন (WhatsApp)
                            </a>
                          </div>
                        )}

                        {parsed.showWhatsappHelp && (
                          <div className="mt-2.5 pt-2 border-t border-border/60 flex flex-wrap items-center gap-1.5">
                            <a
                              href={`https://wa.me/${(status.contacts.technicalWhatsapp || status.contacts.whatsapp || "8801883961956").replace(/[^0-9]/g, "")}?text=${encodeURIComponent("আসসালামু আলাইকুম, আমার টেকনিক্যাল/কোর্স বিষয়ে সরাসরি সহায়তা প্রয়োজন।")}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition shadow-2xs"
                            >
                              <Wrench className="w-3 h-3" />
                              টেকনিক্যাল WhatsApp
                            </a>
                            <a
                              href={`https://wa.me/${(status.contacts.nonTechnicalWhatsapp || status.contacts.whatsapp || "8801883961956").replace(/[^0-9]/g, "")}?text=${encodeURIComponent("আসসালামু আলাইকুম, আমি কোর্স/রুটিন সম্পর্কে সরাসরি কথা বলতে চাই।")}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold transition shadow-2xs"
                            >
                              <MessageCircle className="w-3 h-3" />
                              সাধারণ WhatsApp
                            </a>
                          </div>
                        )}

                        {parsed.cards.length > 0 && (
                          <div className="mt-2.5 space-y-2 w-full pt-2 border-t border-border/60">
                            {parsed.cards.map((card, cIdx) => (
                              <Link
                                key={cIdx}
                                href={card.slug ? `/courses/${card.slug}` : "/courses"}
                                className="flex items-center gap-2.5 p-2 rounded-xl bg-card hover:bg-accent/50 border border-border hover:border-primary/40 transition-all group/card shadow-2xs text-left"
                              >
                                <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-muted flex-shrink-0 border border-border/60 flex items-center justify-center">
                                  {card.image ? (
                                    <img
                                      src={card.image}
                                      alt={card.title}
                                      className="w-full h-full object-cover group-hover/card:scale-105 transition-transform"
                                      onError={(e) => {
                                        ;(e.currentTarget as HTMLElement).style.display = "none"
                                      }}
                                    />
                                  ) : (
                                    <GraduationCap className="w-5 h-5 text-primary" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0 pr-1">
                                  <p className="text-xs font-semibold text-foreground group-hover/card:text-primary line-clamp-1 transition-colors leading-tight">
                                    {card.title}
                                  </p>
                                  <div className="flex items-center justify-between mt-1 text-[10px]">
                                    {card.price ? (
                                      <span className="font-bold text-emerald-600 dark:text-emerald-400">৳{card.price}</span>
                                    ) : (
                                      <span className="text-muted-foreground">কোর্সের বিবরণ</span>
                                    )}
                                    <span className="text-primary font-semibold group-hover/card:translate-x-0.5 transition-transform">
                                      কোর্স দেখুন →
                                    </span>
                                  </div>
                                </div>
                              </Link>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  <span className="text-[9px] text-muted-foreground mt-1 px-1">{m.time}</span>
                </div>
              )
            })}

            {/* Claude-Style Rotating Bengali Typing Loader */}
            {isLoading && (
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-xs py-1.5 px-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 w-fit animate-in fade-in duration-200">
                <Bot className="w-4 h-4 text-emerald-600 animate-pulse" />
                <span className="font-medium flex items-center gap-1.5">
                  {BENGALI_LOADING_STEPS[loadingStepIdx]}
                  <Loader2 className="w-3 h-3 animate-spin" />
                </span>
              </div>
            )}

            {/* Quick Suggestions Chips (only if user hasn't asked questions yet) */}
            {messages.length <= 1 && !isLoading && (
              <div className="pt-2">
                <p className="text-[11px] text-zinc-400 font-medium mb-2 flex items-center gap-1">
                  <HelpCircle className="w-3.5 h-3.5 text-red-400" />
                  দ্রুত প্রশ্ন বেছে নিন:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_SUGGESTIONS.map((sug, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleSendMessage(sug)}
                      className="text-[11px] px-2.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-red-950/50 hover:text-red-200 border border-neutral-800 hover:border-red-900/60 text-zinc-300 text-left transition"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quota Exceeded Card with WhatsApp & Messenger */}
            {status.remaining <= 0 && (
              <div className="mt-3 p-3.5 rounded-xl bg-red-950/30 border border-red-900/60 space-y-2.5 text-center">
                <p className="text-xs text-red-200 font-medium leading-relaxed">
                  {status.limitReachedMessage}
                </p>
                <p className="text-[11px] text-zinc-400">
                  সরাসরি দেলোয়ার স্যারের সাথে কথা বলতে নিচে ক্লিক করুন:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <a
                    href={`https://wa.me/${(status.contacts.technicalWhatsapp || status.contacts.whatsapp || "8801883961956").replace(/[^0-9]/g, "")}?text=${encodeURIComponent("আসসালামু আলাইকুম, আমার টেকনিক্যাল (কোর্স/লগইন/ভিডিও) সমস্যা হচ্ছে।")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition shadow"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    টেকনিক্যাল WhatsApp
                  </a>
                  <a
                    href={`https://wa.me/${(status.contacts.nonTechnicalWhatsapp || status.contacts.whatsapp || "8801700000000").replace(/[^0-9]/g, "")}?text=${encodeURIComponent("আসসালামু আলাইকুম, আমি কোর্স/ভর্তি সম্পর্কে জানতে চাই।")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold transition shadow"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    সাধারণ WhatsApp
                  </a>
                  <a
                    href={messengerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold transition shadow"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Messenger
                  </a>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
          )}

          {/* Footer Input Bar */}
          <div className="p-3 bg-card border-t border-border">
            {status.remaining > 0 ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  handleSendMessage()
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="কোর্স বা সাপোর্ট সম্পর্কে জিজ্ঞেস করুন..."
                  disabled={isLoading}
                  className="flex-1 bg-muted/60 border border-border rounded-xl px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className="p-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed transition shadow-xs cursor-pointer"
                  aria-label="Send"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between text-[11px] text-zinc-400 px-1 py-0.5">
                <span>আজকের দৈনিক লিমিট শেষ 🐾</span>
                <div className="flex items-center gap-2">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-400 hover:underline flex items-center gap-1 font-medium"
                  >
                    <Phone className="w-3 h-3" />
                    WhatsApp
                  </a>
                  <span className="text-zinc-600">|</span>
                  <a
                    href={messengerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-400 hover:underline flex items-center gap-1 font-medium"
                  >
                    Messenger
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
