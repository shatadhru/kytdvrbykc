import React from "react"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { getPayload } from "payload"
import config from "@payload-config"
import { getServerSession } from "@delmaredigital/payload-better-auth"
import DashboardShell from "@/components/basic/dashboard/DashboardShell"
import { StudentRoutineView } from "@/components/basic/routines/StudentRoutineView"
import { getPageTitle, SiteConfig } from "@/config/site"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: getPageTitle("ক্লাস রুটিন"),
  description: SiteConfig.site.description,
}

export default async function RoutinPage() {
  const headersList = await headers()
  const payload = await getPayload({ config })
  const session = await getServerSession(payload, headersList)

  if (!session?.user) {
    redirect("/auth/login?callbackUrl=/routin")
  }

  return (
    <DashboardShell>
      <StudentRoutineView />
    </DashboardShell>
  )
}
