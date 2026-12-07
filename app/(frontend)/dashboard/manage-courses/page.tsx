import React from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getPayload } from "payload"
import config from "@payload-config"
import { getServerSession } from "@delmaredigital/payload-better-auth"
import { ManageCoursesClient } from "@/components/basic/dashboard/manage-courses/ManageCoursesClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "কোর্স ম্যানেজমেন্ট | ড্যাশবোর্ড",
  description: "এডমিন কোর্স ও লেকচার ম্যানেজমেন্ট প্যানেল।",
}

export default async function ManageCoursesPage() {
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

  return <ManageCoursesClient />
}
