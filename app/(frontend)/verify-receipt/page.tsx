import React from 'react'
import { headers } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'
import cache from '@/payload/lib/cache'
import { maskPersonName, verifyReceiptToken } from '@/lib/receiptSecurity'
import Header from '@/components/basic/header'
import { Footer } from '@/components/basic/footer'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, ShieldAlert, Clock, ShieldCheck } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function VerifyReceiptPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>
}) {
  const { code = '' } = await searchParams
  const h = await headers()
  const ip = h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || '127.0.0.1'
  const rlKey = `verify_receipt:page:${ip}`
  const hits = ((await cache.get(rlKey).catch(() => 0)) as number) || 0

  let rateLimited = false
  let order: any = null
  const orderId = verifyReceiptToken(code.trim())

  if (hits >= 30) {
    rateLimited = true
  } else {
    await cache.set(rlKey, hits + 1, 60).catch(() => {})
    if (orderId) {
      const payload = await getPayload({ config })
      order = await payload
        .findByID({ collection: 'orders', id: orderId, depth: 1, overrideAccess: true })
        .catch(() => null)
    }
  }

  const isPaid = Boolean(order && (order.paymentStatus === 'paid' || order.status === 'completed'))
  const rawName =
    order?.shippingAddress?.firstName
      ? `${order.shippingAddress.firstName} ${order.shippingAddress.lastName || ''}`
      : typeof order?.customer === 'object' && order.customer?.name
      ? order.customer.name
      : 'শিক্ষার্থী'

  const courses: string[] = Array.isArray(order?.items)
    ? order.items
        .map((item: any) =>
          typeof item?.product === 'object' && item.product?.title ? String(item.product.title) : 'কোর্স এনরোলমেন্ট',
        )
        .filter(Boolean)
    : []

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Header />
      <main className="flex-1 container max-w-lg mx-auto px-4 py-12 flex items-center justify-center">
        <div className="w-full rounded-2xl border border-border bg-card p-6 shadow-lg space-y-5">
          {rateLimited ? (
            <div className="text-center space-y-2 py-6">
              <ShieldAlert className="size-10 text-destructive mx-auto" />
              <h1 className="text-lg font-bold">অতিরিক্ত অনুরোধ</h1>
              <p className="text-sm text-muted-foreground">নিরাপত্তার জন্য কিছুক্ষণ পর আবার চেষ্টা করুন।</p>
            </div>
          ) : !order ? (
            <div className="text-center space-y-2 py-6">
              <ShieldAlert className="size-10 text-destructive mx-auto" />
              <h1 className="text-lg font-bold">রসিদ যাচাই ব্যর্থ হয়েছে</h1>
              <p className="text-sm text-muted-foreground">
                এই QR কোড বা ভেরিফিকেশন লিংকটি অবৈধ অথবা মেয়াদোত্তীর্ণ।
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center text-center space-y-2">
                {isPaid ? (
                  <div className="size-14 rounded-full bg-emerald-500/12 text-emerald-600 flex items-center justify-center border border-emerald-500/30">
                    <CheckCircle2 className="size-8" />
                  </div>
                ) : (
                  <div className="size-14 rounded-full bg-amber-500/12 text-amber-600 flex items-center justify-center border border-amber-500/30">
                    <Clock className="size-8" />
                  </div>
                )}
                <h1 className="text-xl font-bold tracking-tight">
                  {isPaid ? 'পেমেন্ট রসিদ যাচাইকৃত (PAID)' : 'পেমেন্ট অপেক্ষমাণ / অসম্পূর্ণ'}
                </h1>
                <Badge
                  variant={isPaid ? 'default' : 'secondary'}
                  className={isPaid ? 'bg-emerald-600 text-white' : ''}
                >
                  {isPaid ? 'VERIFIED • PAID' : String(order.paymentStatus || 'pending').toUpperCase()}
                </Badge>
              </div>

              <div className="rounded-xl border border-border bg-muted/30 divide-y divide-border text-sm">
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-muted-foreground">ইনভয়েস নম্বর</span>
                  <span className="font-mono font-bold">UTM-{String(order.id).slice(-8).toUpperCase()}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-muted-foreground">শিক্ষার্থী</span>
                  <span className="font-semibold">{maskPersonName(rawName)}</span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-muted-foreground">পরিশোধিত পরিমাণ</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    ৳{Number(order.amount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-muted-foreground">পেমেন্ট মাধ্যম</span>
                  <span className="font-semibold">
                    {order.amount === 0 ? 'Free' : String(order.paymentMethod || 'Online').toUpperCase()}
                  </span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-muted-foreground">তারিখ</span>
                  <span>{new Date(order.createdAt).toLocaleDateString('bn-BD')}</span>
                </div>
                {courses.length > 0 && (
                  <div className="px-4 py-2.5 space-y-1">
                    <span className="text-muted-foreground block text-xs">কোর্সসমূহ:</span>
                    {courses.map((c, idx) => (
                      <div key={idx} className="font-medium text-foreground">
                        • {c}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground pt-1">
                <ShieldCheck className="size-4 text-emerald-600" />
                <span>HMAC-SHA256 স্বাক্ষরিত ডিজিটাল ভেরিফিকেশন — delowarsir.io</span>
              </div>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  )
}
