import React from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getPayload } from "payload"
import config from "@payload-config"
import { getServerSession } from "@delmaredigital/payload-better-auth"
import { AiAdminControlClient } from "@/components/basic/dashboard/ai-admin/AiAdminControlClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Nexa AI কন্ট্রোল | অ্যাডমিন ড্যাশবোর্ড",
  description: "শিক্ষার্থীদের AI চ্যাট দেখুন, ব্যান/আনব্যান করুন এবং কাস্টম ইনস্ট্রাকশন সেট করুন।",
}

export default async function AiAdminPage() {
  const headersList = await headers()
  const payload = await getPayload({ config })
  const session = await getServerSession(payload, headersList)

  if (!session?.user) {
    redirect("/auth/login")
  }

  const role = (session.user as { role?: string }).role
  if (role !== "admin") {
    redirect("/dashboard")
  }

  return <AiAdminControlClient />
}
