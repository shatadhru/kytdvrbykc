import React from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getPayload } from "payload"
import config from "@payload-config"
import { getServerSession } from "@delmaredigital/payload-better-auth"
import { SubjectsManagerClient } from "@/components/basic/dashboard/manage-courses/SubjectsManagerClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "মাস্টার সাবজেক্ট ম্যানেজার | ড্যাশবোর্ড",
  description: "কেন্দ্রীয় বিষয় ও মাস্টার ক্লাস তালিকা পরিচালনা করুন।",
}

export default async function ManageSubjectsPage() {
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

  return <SubjectsManagerClient />
}
