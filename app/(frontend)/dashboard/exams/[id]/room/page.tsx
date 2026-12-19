import React from "react"
import { ExamRoom } from "@/components/basic/exams-v2/ExamRoom"

export default async function ExamRoomPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <ExamRoom examId={id} />
}
