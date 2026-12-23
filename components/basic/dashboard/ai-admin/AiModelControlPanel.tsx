"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  CheckCircle2,
  Cpu,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface CustomProviderRow {
  providerId: string
  label: string
  baseUrl: string
  model: string
  enabled: boolean
  hasKey?: boolean
  maskedKey?: string
  apiKey?: string
}

interface GeminiKeyRow {
  id: string
  label: string
  hasKey: boolean
  maskedKey: string
}

interface TestResult {
  ok: boolean
  latencyMs?: number
  model?: string
  sampleReply?: string
  error?: string
}

const GEMINI_MODEL_PRESETS = [
  { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash (সুষম ও দ্রুত)" },
  { value: "gemini-flash-lite-latest", label: "Gemini Flash Lite Latest (সবচেয়ে দ্রুত)" },
  { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro (উচ্চ মানের ব্যাখ্যা)" },
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
]

export function AiModelControlPanel() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [providerMode, setProviderMode] = useState<"fixed" | "auto-failover">("auto-failover")
  const [fixedProvider, setFixedProvider] = useState<"freellm" | "gemini" | "custom">("freellm")
  const [fixedModel, setFixedModel] = useState("auto")
  const [geminiModel, setGeminiModel] = useState("gemini-2.5-flash")
  const [activeCustomProviderId, setActiveCustomProviderId] = useState("")
  const [hasBuiltInFreeLlm, setHasBuiltInFreeLlm] = useState(false)
  const [hasEnvGeminiKeys, setHasEnvGeminiKeys] = useState(false)

  const [geminiKeys, setGeminiKeys] = useState<GeminiKeyRow[]>([])
  const [newGeminiKey, setNewGeminiKey] = useState("")
  const [newGeminiLabel, setNewGeminiLabel] = useState("")
  const [addingGeminiKey, setAddingGeminiKey] = useState(false)

  const [customProviders, setCustomProviders] = useState<CustomProviderRow[]>([])
  const [newProvLabel, setNewProvLabel] = useState("")
  const [newProvUrl, setNewProvUrl] = useState("")
  const [newProvModel, setNewProvModel] = useState("")
  const [newProvKey, setNewProvKey] = useState("")

  const [testingKey, setTestingKey] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Record<string, TestResult>>({})

  const loadSettings = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch("/api/admin/ai/settings", { cache: "no-store" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || "সেটিংস লোড করা যায়নি।")
        return
      }
      const s = data.settings
      setProviderMode(s.providerMode === "fixed" ? "fixed" : "auto-failover")
      setFixedProvider(
        s.fixedProvider === "gemini" || s.fixedProvider === "custom" ? s.fixedProvider : "freellm",
      )
      setFixedModel(s.fixedModel || "auto")
      setGeminiModel(s.geminiModel || "gemini-2.5-flash")
      setActiveCustomProviderId(s.activeCustomProviderId || "")
      setHasBuiltInFreeLlm(Boolean(s.hasBuiltInFreeLlm))
      setHasEnvGeminiKeys(Boolean(s.hasEnvGeminiKeys))
      setGeminiKeys(Array.isArray(s.geminiKeys) ? s.geminiKeys : [])
      setCustomProviders(Array.isArray(s.customProviders) ? s.customProviders : [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const handleSave = async () => {
    setSaving(true)
    setSavedMsg(null)
    setErrorMsg(null)
    try {
      const res = await fetch("/api/admin/ai/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerMode,
          fixedProvider,
          fixedModel: fixedModel.trim() || "auto",
          geminiModel: geminiModel.trim() || "gemini-2.5-flash",
          activeCustomProviderId,
          customProviders: customProviders.map((p) => ({
            providerId: p.providerId,
            label: p.label,
            baseUrl: p.baseUrl,
            model: p.model,
            enabled: p.enabled,
            ...(p.apiKey ? { apiKey: p.apiKey } : {}),
          })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || "সেভ করা যায়নি।")
        return
      }
      setSavedMsg("AI মডেল ও API সেটিংস সফলভাবে সেভ হয়েছে।")
      await loadSettings()
    } finally {
      setSaving(false)
    }
  }

  const handleAddGeminiKey = async () => {
    if (!newGeminiKey.trim()) return
    setAddingGeminiKey(true)
    setErrorMsg(null)
    try {
      const res = await fetch("/api/admin/ai/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newGeminiKey: newGeminiKey.trim(),
          newGeminiKeyLabel: newGeminiLabel.trim() || `Gemini Key #${geminiKeys.length + 1}`,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || "Gemini Key যোগ করা যায়নি।")
        return
      }
      setNewGeminiKey("")
      setNewGeminiLabel("")
      setSavedMsg("নতুন Gemini API Key নিরাপদে সংরক্ষণ করা হয়েছে।")
      await loadSettings()
    } finally {
      setAddingGeminiKey(false)
    }
  }

  const handleRemoveGeminiKey = async (id: string) => {
    const res = await fetch("/api/admin/ai/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ removeGeminiKeyId: id }),
    })
    if (res.ok) await loadSettings()
  }

  const handleAddCustomProvider = () => {
    if (!newProvLabel.trim() || !newProvUrl.trim() || !newProvModel.trim() || !newProvKey.trim()) {
      setErrorMsg("কাস্টম API-এর জন্য নাম, HTTPS URL, Model ID এবং API Key সবগুলো দিন।")
      return
    }
    const id = `custom_${Date.now()}`
    const next: CustomProviderRow = {
      providerId: id,
      label: newProvLabel.trim(),
      baseUrl: newProvUrl.trim(),
      model: newProvModel.trim(),
      apiKey: newProvKey.trim(),
      hasKey: true,
      maskedKey: `${newProvKey.trim().slice(0, 4)}••••${newProvKey.trim().slice(-4)}`,
      enabled: true,
    }
    setCustomProviders((prev) => [...prev, next])
    if (!activeCustomProviderId) setActiveCustomProviderId(id)
    setNewProvLabel("")
    setNewProvUrl("")
    setNewProvModel("")
    setNewProvKey("")
    setSavedMsg("প্রোভাইডার তালিকায় যুক্ত হয়েছে — স্থায়ী করতে নিচে 'সেভ করুন' চাপুন।")
  }

  const runLiveTest = async (
    key: string,
    payload: {
      provider: "freellm" | "gemini" | "custom"
      model?: string
      baseUrl?: string
      apiKey?: string
      customProviderId?: string
    },
  ) => {
    setTestingKey(key)
    try {
      const res = await fetch("/api/admin/ai/test-model", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({ ok: false, error: "Invalid response" }))
      setTestResults((prev) => ({
        ...prev,
        [key]: {
          ok: Boolean(data?.ok),
          latencyMs: data?.latencyMs,
          model: data?.model,
          sampleReply: data?.sampleReply,
          error: data?.error,
        },
      }))
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [key]: { ok: false, error: "নেটওয়ার্ক ত্রুটি" },
      }))
    } finally {
      setTestingKey(null)
    }
  }

  if (loading) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        <span>AI মডেল কন্ট্রোল লোড হচ্ছে...</span>
      </div>
    )
  }

  const activeTest = testResults["active"]

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs sm:text-sm text-destructive"
        >
          {errorMsg}
        </div>
      )}
      {savedMsg && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Card 1: Active Reply Model & Fixed Lock */}
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <Cpu className="size-4 text-primary" aria-hidden="true" />
              অ্যাক্টিভ রিপ্লাই মডেল ও রাউটিং কন্ট্রোল
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              ঠিক করুন কোন মডেল থেকে Nexa AI উত্তর দেবে — ফিক্সড লক করলে শুধুমাত্র নির্বাচিত মডেলই উত্তর দেবে।
            </p>
          </div>
          <Badge variant={providerMode === "fixed" ? "default" : "secondary"} className="w-fit gap-1">
            <Lock className="size-3" aria-hidden="true" />
            {providerMode === "fixed" ? "ফিক্সড মডেল লকড" : "অটো ফেইলওভার চালু"}
          </Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">রাউটিং মোড</label>
            <Select
              value={providerMode}
              onValueChange={(v) => v && setProviderMode(v as "fixed" | "auto-failover")}
            >
              <SelectTrigger className="min-h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="fixed">ফিক্সড মডেল লক (শুধু এই মডেল)</SelectItem>
                <SelectItem value="auto-failover">অটো ফেইলওভার (ব্যাকআপসহ)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">রিপ্লাই প্রোভাইডার</label>
            <Select
              value={fixedProvider}
              onValueChange={(v) => v && setFixedProvider(v as "freellm" | "gemini" | "custom")}
            >
              <SelectTrigger className="min-h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="freellm">
                  Built-in FreeLLM {hasBuiltInFreeLlm ? "(কানেক্টেড)" : "(কী নেই)"}
                </SelectItem>
                <SelectItem value="gemini">
                  Google Gemini {geminiKeys.length > 0 || hasEnvGeminiKeys ? "(কানেক্টেড)" : "(কী নেই)"}
                </SelectItem>
                <SelectItem value="custom">
                  Custom API ({customProviders.length}টি যুক্ত)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">নির্বাচিত মডেল</label>
            {fixedProvider === "gemini" ? (
              <Select
                value={GEMINI_MODEL_PRESETS.some((m) => m.value === geminiModel) ? geminiModel : "gemini-2.5-flash"}
                onValueChange={(v) => {
                  if (v) {
                    setGeminiModel(v)
                    setFixedModel(v)
                  }
                }}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GEMINI_MODEL_PRESETS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : fixedProvider === "custom" ? (
              <Select
                value={activeCustomProviderId || customProviders[0]?.providerId || ""}
                onValueChange={(v) => {
                  if (v) {
                    setActiveCustomProviderId(v)
                    const found = customProviders.find((p) => p.providerId === v)
                    if (found) setFixedModel(found.model)
                  }
                }}
              >
                <SelectTrigger className="min-h-11">
                  <SelectValue placeholder="কাস্টম প্রোভাইডার বেছে নিন" />
                </SelectTrigger>
                <SelectContent>
                  {customProviders.map((p) => (
                    <SelectItem key={p.providerId} value={p.providerId}>
                      {p.label} ({p.model})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                value={fixedModel}
                onChange={(e) => setFixedModel(e.target.value)}
                placeholder="auto"
                className="min-h-11"
              />
            )}
          </div>
        </div>

        {/* Live Test + Save Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={testingKey === "active"}
              onClick={() => {
                const activeCustom = customProviders.find((p) => p.providerId === activeCustomProviderId)
                runLiveTest("active", {
                  provider: fixedProvider,
                  model: fixedProvider === "gemini" ? geminiModel : fixedProvider === "custom" ? activeCustom?.model : fixedModel,
                  baseUrl: activeCustom?.baseUrl,
                  apiKey: activeCustom?.apiKey,
                  customProviderId: activeCustom?.providerId,
                })
              }}
              className="min-h-11 gap-1.5"
            >
              {testingKey === "active" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Zap className="size-4 text-amber-500" aria-hidden="true" />
              )}
              <span>অ্যাক্টিভ মডেল টেস্ট করুন</span>
            </Button>

            {activeTest && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium tabular-nums ${
                  activeTest.ok
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                    : "bg-destructive/10 text-destructive border border-destructive/30"
                }`}
              >
                {activeTest.ok ? (
                  <>
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      সফল · {activeTest.latencyMs}ms · {activeTest.model}
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>ব্যর্থ: {activeTest.error}</span>
                  </>
                )}
              </div>
            )}
          </div>

          <Button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="min-h-11 gap-1.5 font-semibold"
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="size-4" aria-hidden="true" />
            )}
            <span>মডেল সেটিংস সেভ করুন</span>
          </Button>
        </div>
      </section>

      {/* Card 2: Gemini API Keys Pool */}
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
              <KeyRound className="size-4 text-primary" aria-hidden="true" />
              Google Gemini API Keys (নিরাপদ পুল)
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              সার্ভারে কীগুলো মাস্কড অবস্থায় সংরক্ষিত থাকে — কখনো ব্রাউজারে ফুল কী প্রকাশ করা হয় না।
            </p>
          </div>
          <Badge variant="outline" className="text-xs gap-1">
            <ShieldCheck className="size-3.5 text-emerald-600" aria-hidden="true" />
            {geminiKeys.length}টি সেভড
          </Badge>
        </div>

        {geminiKeys.length > 0 && (
          <div className="space-y-2">
            {geminiKeys.map((k) => (
              <div
                key={k.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground truncate">{k.label}</div>
                  <div className="text-[11px] font-mono text-muted-foreground">{k.maskedKey}</div>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => handleRemoveGeminiKey(k.id)}
                  className="min-h-9 min-w-9 text-destructive hover:bg-destructive/10"
                  aria-label="কী মুছুন"
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <Input
            value={newGeminiLabel}
            onChange={(e) => setNewGeminiLabel(e.target.value)}
            placeholder="লেবেল (যেমন: Main Key)"
            className="sm:col-span-4 min-h-11"
          />
          <Input
            type="password"
            value={newGeminiKey}
            onChange={(e) => setNewGeminiKey(e.target.value)}
            placeholder="AIzaSy... নতুন Gemini API Key"
            autoComplete="off"
            className="sm:col-span-5 min-h-11"
          />
          <Button
            type="button"
            disabled={addingGeminiKey || !newGeminiKey.trim()}
            onClick={handleAddGeminiKey}
            className="sm:col-span-3 min-h-11 gap-1.5"
          >
            {addingGeminiKey ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="size-4" aria-hidden="true" />
            )}
            <span>Key যোগ করুন</span>
          </Button>
        </div>
      </section>

      {/* Card 3: Custom OpenAI-Compatible API Providers */}
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-foreground">
            কাস্টম API প্রোভাইডার (OpenAI / OpenRouter / Groq / DeepSeek / Custom)
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            যেকোনো OpenAI-compatible HTTPS Chat Completions API নিরাপদে যুক্ত ও টেস্ট করুন।
          </p>
        </div>

        {customProviders.length > 0 && (
          <div className="space-y-2.5">
            {customProviders.map((p) => {
              const tRes = testResults[p.providerId]
              return (
                <div
                  key={p.providerId}
                  className="rounded-xl border border-border bg-background p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">{p.label}</span>
                      <Badge variant="secondary" className="text-[11px] font-mono">
                        {p.model}
                      </Badge>
                      {activeCustomProviderId === p.providerId && fixedProvider === "custom" && (
                        <Badge className="text-[10px]">সক্রিয়</Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">{p.baseUrl}</div>
                    <div className="text-[11px] font-mono text-muted-foreground">
                      Key: {p.maskedKey || "••••••••"}
                    </div>
                    {tRes && (
                      <div
                        className={`text-[11px] font-medium ${
                          tRes.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"
                        }`}
                      >
                        {tRes.ok
                          ? `✓ টেস্ট সফল (${tRes.latencyMs}ms)`
                          : `✕ টেস্ট ব্যর্থ: ${tRes.error}`}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={testingKey === p.providerId}
                      onClick={() =>
                        runLiveTest(p.providerId, {
                          provider: "custom",
                          customProviderId: p.providerId,
                          baseUrl: p.baseUrl,
                          model: p.model,
                          apiKey: p.apiKey,
                        })
                      }
                      className="min-h-9 text-xs gap-1"
                    >
                      {testingKey === p.providerId ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Zap className="size-3.5 text-amber-500" aria-hidden="true" />
                      )}
                      <span>টেস্ট</span>
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() =>
                        setCustomProviders((prev) =>
                          prev.filter((item) => item.providerId !== p.providerId),
                        )
                      }
                      className="min-h-9 min-w-9 text-destructive hover:bg-destructive/10"
                      aria-label="প্রোভাইডার মুছুন"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* Add New Custom Provider Form */}
        <div className="rounded-xl border border-dashed border-border p-3.5 space-y-3 bg-muted/20">
          <div className="text-xs font-semibold text-foreground">নতুন কাস্টম API যোগ করুন</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Input
              value={newProvLabel}
              onChange={(e) => setNewProvLabel(e.target.value)}
              placeholder="নাম (যেমন: OpenRouter GPT-4o Mini)"
              className="min-h-11"
            />
            <Input
              value={newProvModel}
              onChange={(e) => setNewProvModel(e.target.value)}
              placeholder="Model ID (যেমন: openai/gpt-4o-mini)"
              className="min-h-11"
            />
            <Input
              type="url"
              value={newProvUrl}
              onChange={(e) => setNewProvUrl(e.target.value)}
              placeholder="https://openrouter.ai/api/v1/chat/completions"
              className="min-h-11"
            />
            <Input
              type="password"
              value={newProvKey}
              onChange={(e) => setNewProvKey(e.target.value)}
              placeholder="API Key (sk-...)"
              autoComplete="off"
              className="min-h-11"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddCustomProvider}
              className="min-h-10 gap-1.5"
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>তালিকায় যোগ করুন</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={testingKey === "draft" || !newProvUrl || !newProvKey || !newProvModel}
              onClick={() =>
                runLiveTest("draft", {
                  provider: "custom",
                  baseUrl: newProvUrl.trim(),
                  apiKey: newProvKey.trim(),
                  model: newProvModel.trim(),
                })
              }
              className="min-h-10 gap-1.5"
            >
              {testingKey === "draft" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Zap className="size-4 text-amber-500" aria-hidden="true" />
              )}
              <span>সেভের আগে টেস্ট করুন</span>
            </Button>
            {testResults["draft"] && (
              <span
                className={`text-xs font-medium ${
                  testResults["draft"].ok ? "text-emerald-600" : "text-destructive"
                }`}
              >
                {testResults["draft"].ok
                  ? `✓ OK (${testResults["draft"].latencyMs}ms)`
                  : `✕ ${testResults["draft"].error}`}
              </span>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
