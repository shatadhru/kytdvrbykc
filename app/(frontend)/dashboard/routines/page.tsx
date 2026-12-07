import React from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getPayload } from "payload"
import config from "@payload-config"
import { getServerSession } from "@delmaredigital/payload-better-auth"
import { AdminRoutinesClient } from "@/components/basic/dashboard/routines/AdminRoutinesClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "রুটিন ম্যানেজমেন্ট | অ্যাডমিন ড্যাশবোর্ড",
  description: "কোর্স ও বাল্ক কোর্স অনুযায়ী মান্থলি এবং স্থায়ী ক্লাস রুটিন ব্যবস্থাপনা ও PDF/FB ইমেজ ডাউনলোড।",
}

export default async function AdminRoutinesPage() {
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

  return <AdminRoutinesClient />
}
