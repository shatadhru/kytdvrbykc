import React from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getPayload } from "payload"
import config from "@payload-config"
import { getServerSession } from "@delmaredigital/payload-better-auth"
import { EssentialsClient } from "@/components/basic/dashboard/essentials/EssentialsClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "এসেনশিয়ালস (Essentials) | অ্যাডমিন ড্যাশবোর্ড",
  description: "হিরো স্লাইডার ছবি ও লিংক কন্ট্রোল এবং নিরাপদ এনরোলমেন্ট সিঙ্ক।",
}

export default async function EssentialsPage() {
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

  return <EssentialsClient />
}
