import React from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getPayload } from "payload"
import config from "@payload-config"
import { getServerSession } from "@delmaredigital/payload-better-auth"
import { CourseEditorClient } from "@/components/basic/dashboard/manage-courses/CourseEditorClient"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "কোর্স এডিটর | ড্যাশবোর্ড",
  description: "কোর্সের সম্পূর্ণ তথ্য, বিষয়, ক্লাস ও মিডিয়া পরিচালনা করুন।",
}

export default async function EditCoursePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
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

  return <CourseEditorClient courseId={id} />
}
