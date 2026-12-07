'use client'

import React, { useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  BarChart3,
  BookOpen,
  Bot,
  CalendarDays,
  CreditCard,
  LayoutDashboard,
  Loader2,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SafeCourseContent } from '@/components/basic/courses/SafeCourseContent'
import { OverviewTab } from './OverviewTab'
import { SalesTab } from './SalesTab'
import { CoursesTab } from './CoursesTab'
import { CustomersTab } from './CustomersTab'
import { CartActivityTab } from './CartActivityTab'
import { PaymentsTab } from './PaymentsTab'
import { RevenueCalendarTab } from './RevenueCalendarTab'

const ANALYTICS_TABS = [
  { id: 'overview', label: 'সারসংক্ষেপ', icon: LayoutDashboard },
  { id: 'sales', label: 'বিক্রয় তালিকা', icon: Receipt },
  { id: 'courses', label: 'কোর্স পারফরম্যান্স', icon: BookOpen },
  { id: 'customers', label: 'শিক্ষার্থী', icon: Users },
  { id: 'carts', label: 'কার্ট অ্যাক্টিভিটি', icon: ShoppingCart },
  { id: 'payments', label: 'পেমেন্ট', icon: CreditCard },
  { id: 'calendar', label: 'আয়ের ক্যালেন্ডার', icon: CalendarDays },
] as const

type TabId = (typeof ANALYTICS_TABS)[number]['id']

const VALID_TABS = new Set<string>(ANALYTICS_TABS.map((t) => t.id))

export function SalesAnalyticsDashboard() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const rawTab = searchParams.get('tab') || 'overview'
  const activeTab: TabId = VALID_TABS.has(rawTab) ? (rawTab as TabId) : 'overview'

  const [aiOpen, setAiOpen] = useState(false)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiInsight, setAiInsight] = useState<string | null>(null)
  const [aiError, setAiError] = useState<string | null>(null)

  const fetchAiInsight = async () => {
    setAiLoading(true)
    setAiError(null)
    try {
      const res = await fetch('/api/admin/analytics/ai-insight', { method: 'POST' })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.error || 'বিশ্লেষণ পাওয়া যায়নি।')
      setAiInsight(data.insight)
    } catch (err: any) {
      setAiError(err?.message || 'AI বিশ্লেষণে সমস্যা হয়েছে।')
    } finally {
      setAiLoading(false)
    }
  }

  const handleToggleAi = () => {
    const next = !aiOpen
    setAiOpen(next)
    if (next && !aiInsight && !aiLoading) {
      fetchAiInsight()
    }
  }

  const handleTabChange = (nextTab: TabId) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', nextTab)
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }

  return (
    <div className="flex flex-col gap-4 max-w-6xl mx-auto w-full pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400">
            <BarChart3 className="size-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
              বিক্রয় ও আয় অ্যানালিটিক্স
            </h1>
            <p className="text-xs text-muted-foreground">
              ভেরিফাইড আয়, অর্ডার, কোর্স ক্লিক ও বিক্রয় ফানেল, কার্ট অ্যাক্টিভিটি এবং পেমেন্ট বিশ্লেষণ
            </p>
          </div>
        </div>

        {/* Special Privacy-Safe AI Sales Insight Bubble */}
        <Button
          type="button"
          size="sm"
          onClick={handleToggleAi}
          className="self-start sm:self-auto h-9 px-3.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold gap-1.5 shadow-sm cursor-pointer shrink-0"
        >
          <Bot className="size-4" />
          <span>AI সেলস পরামর্শ</span>
        </Button>
      </div>

      {aiOpen && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="size-7 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Bot className="size-4" />
              </div>
              <div>
                <h2 className="text-xs sm:text-sm font-bold text-foreground">
                  AI বিক্রয় বিশ্লেষণ (কেন কমলো/বাড়লো ও করণীয়)
                </h2>
                <p className="text-[10px] text-muted-foreground">
                  শুধুমাত্র কোর্সের নাম, বিক্রয়ের সংখ্যা ও তারিখের ভিত্তিতে নিরাপদ বিশ্লেষণ
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={fetchAiInsight}
                disabled={aiLoading}
                title="পুনরায় বিশ্লেষণ করুন"
                className="cursor-pointer"
              >
                <RefreshCw className={`size-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={() => setAiOpen(false)}
                title="বন্ধ করুন"
                className="cursor-pointer"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          </div>

          {aiLoading ? (
            <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-indigo-500" />
              <span>বিক্রয়ের ট্রেন্ড বিশ্লেষণ করা হচ্ছে...</span>
            </div>
          ) : aiError ? (
            <p className="text-xs text-rose-600 dark:text-rose-400">{aiError}</p>
          ) : aiInsight ? (
            <SafeCourseContent content={aiInsight} className="text-xs sm:text-sm text-foreground" />
          ) : null}
        </div>
      )}

      {/* Horizontally Scrollable Tab Navigation */}
      <nav
        aria-label="Analytics sections"
        className="flex items-center gap-1 overflow-x-auto border-b border-border pb-0.5 no-scrollbar"
      >
        {ANALYTICS_TABS.map((tab) => {
          const Icon = tab.icon
          const isSelected = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              aria-current={isSelected ? 'page' : undefined}
              className={`relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isSelected
                  ? 'text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="size-3.5" />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Active Tab Content (only active tab mounts & fetches) */}
      <div>
        {activeTab === 'overview' && <OverviewTab />}
        {activeTab === 'sales' && <SalesTab />}
        {activeTab === 'courses' && <CoursesTab />}
        {activeTab === 'customers' && <CustomersTab />}
        {activeTab === 'carts' && <CartActivityTab />}
        {activeTab === 'payments' && <PaymentsTab />}
        {activeTab === 'calendar' && <RevenueCalendarTab />}
      </div>
    </div>
  )
}
