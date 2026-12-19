export interface AttemptAnswerItem {
  questionId: string
  type: 'mcq' | 'cq'
  selectedOption?: 'a' | 'b' | 'c' | 'd' | null
  typedCqParts?: Record<string, string>
  lockedAt?: string
}

export interface GradeableMcqQuestion {
  id: string
  type: 'mcq' | 'cq'
  correctOption?: string | null
  cqParts?: Array<{ label: string; marks: number }>
}

export interface McqGradingSummary {
  mcqTotal: number
  mcqAttempted: number
  mcqCorrect: number
  mcqWrong: number
  mcqScore: number
  mcqMaxScore: number
  cqTotalMarks: number
}

export interface CqMarkEntry {
  questionId: string
  partLabel: string
  awarded: number
  maxMarks: number
  comment?: string
}

export function isAttemptExpired(
  deadlineAt: string | Date,
  nowMs: number = Date.now(),
  graceMs: number = 5000,
): boolean {
  const deadlineMs = typeof deadlineAt === 'string' ? Date.parse(deadlineAt) : deadlineAt.getTime()
  if (Number.isNaN(deadlineMs)) return false
  return nowMs > deadlineMs + graceMs
}

export function canRecordAnswer(
  existingAnswers: AttemptAnswerItem[],
  questionId: string,
  questionType: 'mcq' | 'cq',
  lockMode: 'per-question' | 'on-submit',
): { allowed: boolean; reason?: string } {
  if (questionType === 'mcq' && lockMode === 'per-question') {
    const existing = existingAnswers.find((a) => a.questionId === questionId)
    if (existing && existing.selectedOption) {
      return {
        allowed: false,
        reason: 'এই প্রশ্নের উত্তর একবার লক হয়ে গেছে — আর পরিবর্তন করা যাবে না।',
      }
    }
  }
  return { allowed: true }
}

/**
 * O(N) grading using a Map lookup for student answers.
 */
export function gradeMcqAnswers(
  questions: GradeableMcqQuestion[],
  answers: AttemptAnswerItem[],
  opts: { marksPerMcq?: number; negativeMarking?: number } = {},
): McqGradingSummary {
  const marksPerMcq = Math.max(0, Number(opts.marksPerMcq ?? 1))
  const negativeMarking = Math.max(0, Number(opts.negativeMarking ?? 0))

  const answerMap = new Map<string, AttemptAnswerItem>()
  for (const a of answers) {
    if (a?.questionId) answerMap.set(String(a.questionId), a)
  }

  let mcqTotal = 0
  let mcqAttempted = 0
  let mcqCorrect = 0
  let mcqWrong = 0
  let cqTotalMarks = 0

  for (const q of questions) {
    if (q.type === 'cq') {
      const partSum = (q.cqParts || []).reduce((acc, p) => acc + Math.max(0, Number(p.marks || 0)), 0)
      cqTotalMarks += partSum > 0 ? partSum : 10
      continue
    }
    mcqTotal++
    const ans = answerMap.get(String(q.id))
    const selected = ans?.selectedOption?.toLowerCase()
    if (!selected) continue
    mcqAttempted++
    if (q.correctOption && selected === q.correctOption.toLowerCase()) {
      mcqCorrect++
    } else {
      mcqWrong++
    }
  }

  const rawScore = mcqCorrect * marksPerMcq - mcqWrong * negativeMarking
  const mcqScore = Math.max(0, Math.round(rawScore * 100) / 100)
  const mcqMaxScore = Math.round(mcqTotal * marksPerMcq * 100) / 100

  return {
    mcqTotal,
    mcqAttempted,
    mcqCorrect,
    mcqWrong,
    mcqScore,
    mcqMaxScore,
    cqTotalMarks,
  }
}

export function computeFinalScore(params: {
  mcqScore: number
  mcqMaxScore: number
  cqScore: number
  cqTotalMarks: number
  passPercentage?: number
}) {
  const maxScore = Math.round((params.mcqMaxScore + params.cqTotalMarks) * 100) / 100
  const totalScore = Math.round((params.mcqScore + params.cqScore) * 100) / 100
  const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 1000) / 10 : 0
  const passThreshold = Number(params.passPercentage ?? 40)
  return {
    totalScore,
    maxScore,
    percentage,
    passed: percentage >= passThreshold,
  }
}
