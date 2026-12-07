import React from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getPayload } from "payload"
import config from "@payload-config"
import { getServerSession } from "@delmaredigital/payload-better-auth"
import { AdminHubClient } from "@/components/basic/dashboard/admin-hub/AdminHubClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "অ্যাডমিন কন্ট্রোল হাব | ড্যাশবোর্ড",
  description: "রিপোর্ট, কমেন্ট, নোটিফিকেশন, SMS ও হোমপেজ কোর্স নিয়ন্ত্রণ।",
}

export default async function AdminHubPage() {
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

  return <AdminHubClient />
}
