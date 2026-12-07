import React from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getPayload } from "payload"
import config from "@payload-config"
import { getServerSession } from "@delmaredigital/payload-better-auth"
import { UserEnrollmentControlClient } from "@/components/basic/dashboard/users/UserEnrollmentControlClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "ইউজার ও এনরোলমেন্ট কন্ট্রোল | ড্যাশবোর্ড",
  description: "শিক্ষার্থী ব্যান/আনব্যান, কোর্স এনরোলমেন্ট এবং প্রগ্রেস চেকার।",
}

export default async function UsersControlPage() {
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

  return <UserEnrollmentControlClient />
}
