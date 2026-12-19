"use client"

import React from "react"
import { CustomAdminViewWrapper } from "../components/CustomAdminViewWrapper"
import { AnswerScriptGrader } from "@/components/basic/exams-v2/AnswerScriptGrader"

export function AnswerScriptReviewView() {
  return (
    <CustomAdminViewWrapper
      title="উত্তরপত্র মূল্যায়ন (Answer Script Review)"
      description="শিক্ষার্থীদের আপলোডকৃত CQ খাতা (Supabase private answer-sheets) ও টাইপ করা উত্তর দেখে নম্বর ও মন্তব্য প্রকাশ করুন।"
      badge="Exams"
    >
      <AnswerScriptGrader />
    </CustomAdminViewWrapper>
  )
}
