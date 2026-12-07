"use client"

import React, { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { Smartphone, Monitor, ShieldAlert, LogOut, RefreshCw, Loader2, ArrowLeft, CheckCircle2 } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Toaster, toast } from "sonner"

interface DeviceSession {
  id: string
  deviceName: string
  ipAddress: string
  createdAt: string
  expiresAt: string
  isCurrent: boolean
}

export default function DevicesSettingsPage() {
  const [devices, setDevices] = useState<DeviceSession[]>([])
  const [maxDevices, setMaxDevices] = useState(3)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadDevices = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/user/devices", { cache: "no-store" })
      const data = await res.json()
      if (res.status === 401) {
        toast.error("সর্বোচ্চ ৩টি ডিভাইস সীমা অতিক্রম করায় বা সেশন মেয়াদ শেষ হওয়ায় আপনাকে লগআউট করা হয়েছে।")
        return
      }
      if (!res.ok || !data.success) throw new Error(data.error)
      setDevices(data.devices || [])
      setMaxDevices(data.maxDevices || 3)
    } catch (err: any) {
      toast.error(err?.message || "ডিভাইস তালিকা লোড করা যায়নি।")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDevices()
  }, [loadDevices])

  const handleRevoke = async (id: string) => {
    setBusyId(id)
    try {
      const res = await fetch(`/api/user/devices?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error)
      toast.success(data.message || "ডিভাইসটি লগআউট করা হয়েছে।")
      await loadDevices()
    } catch (err: any) {
      toast.error(err?.message || "লগআউট করতে সমস্যা হয়েছে।")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="max-w-3xl mx-auto w-full space-y-4 pb-10">
      <Toaster richColors position="bottom-right" />

      <div className="rounded-xl sm:rounded-2xl border border-sky-500/25 bg-gradient-to-r from-sky-500/10 via-card to-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Smartphone className="size-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold text-foreground">সক্রিয় ডিভাইস ও নিরাপত্তা</h1>
              <Badge variant="outline" className="text-[11px] font-bold">
                {devices.length} / {maxDevices} ডিভাইস
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              একই অ্যাকাউন্টে সর্বোচ্চ {maxDevices}টি ডিভাইসে একসাথে লগইন থাকা যাবে।
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1">
            <Link href="/dashboard/profile">
              <ArrowLeft className="size-3.5" />
              প্রোফাইল
            </Link>
          </Button>
          <Button variant="outline" size="icon-sm" onClick={loadDevices} disabled={loading} className="cursor-pointer">
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* Bengali Warning Banner */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
        <ShieldAlert className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <p className="leading-relaxed">
          <strong>সতর্কতা:</strong> একসাথে সর্বোচ্চ <strong>৩টি ডিভাইসে</strong> ক্লাস করা যাবে। ৪র্থ কোনো নতুন ডিভাইস থেকে লগইন করলে সবচেয়ে পুরনো ডিভাইসটি <strong>স্বয়ংক্রিয়ভাবে লগআউট</strong> হয়ে যাবে।
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="text-sm sm:text-base">লগইন করা ডিভাইসসমূহ</CardTitle>
            <CardDescription className="text-xs">অচেনা ডিভাইস দেখলে এখনই লগআউট করুন।</CardDescription>
          </div>
          {devices.length > 1 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyId !== null}
              onClick={() => handleRevoke("others")}
              className="text-xs text-rose-600 border-rose-500/30 hover:bg-rose-500/10 gap-1.5 cursor-pointer"
            >
              <LogOut className="size-3.5" />
              <span>অন্য সব লগআউট</span>
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-2.5">
          {loading && devices.length === 0 ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : devices.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-8">কোনো সক্রিয় ডিভাইস পাওয়া যায়নি।</p>
          ) : (
            devices.map((d) => {
              const isMobile = /android|ios|iphone|ipad/i.test(d.deviceName)
              return (
                <div
                  key={d.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 p-3.5"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="size-9 rounded-lg bg-background border border-border flex items-center justify-center shrink-0">
                      {isMobile ? <Smartphone className="size-4 text-sky-500" /> : <Monitor className="size-4 text-indigo-500" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-foreground">{d.deviceName}</span>
                        {d.isCurrent && (
                          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[10px] gap-1">
                            <CheckCircle2 className="size-3" />
                            বর্তমান ডিভাইস
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        IP: {d.ipAddress} • লগইন: {new Date(d.createdAt).toLocaleString("bn-BD")}
                      </p>
                    </div>
                  </div>

                  {!d.isCurrent && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyId === d.id}
                      onClick={() => handleRevoke(d.id)}
                      className="text-xs text-rose-600 hover:bg-rose-500/10 gap-1.5 self-start sm:self-auto cursor-pointer"
                    >
                      {busyId === d.id ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
                      <span>লগআউট করুন</span>
                    </Button>
                  )}
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </div>
  )
}
