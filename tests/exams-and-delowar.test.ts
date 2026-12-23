import { describe, it, expect } from 'vitest'
import { detectConfusionLevel } from '../payload/lib/ai/delowarSirPrompt'
import { getDelowarStyleAugmentation } from '../payload/lib/ai/delowarSirStyleBank'
import { extractMoodTag, parseAssistantReply } from '../payload/lib/ai/parseReplyTags'
import {
  canRecordAnswer,
  computeFinalScore,
  gradeMcqAnswers,
  isAttemptExpired,
} from '../payload/lib/exams/grading'
import { extractLatestYear, parseBoardsFromSource } from '../payload/lib/exams/constants'

describe('Delowar Sir Mood & Confusion Escalation', () => {
  it('strips mood tag and extracts valid mood', () => {
    const parsed = parseAssistantReply('[[mood:angry]]\nকিরে ভাই, মন কই?!\n[OPTIONS: ["হ্যাঁ", "না"]]')
    expect(parsed.mood).toBe('angry')
    expect(parsed.cleanText).toBe('কিরে ভাই, মন কই?!')
    expect(parsed.options).toEqual(['হ্যাঁ', 'না'])
  })

  it('returns null mood when tag is missing or invalid', () => {
    expect(extractMoodTag('সাধারণ উত্তর').mood).toBeNull()
    expect(extractMoodTag('[[mood:unknown]] হ্যালো').mood).toBeNull()
  })

  it('escalates confusion: 1st calm -> 2nd thinking -> 3rd angry', () => {
    const first = detectConfusionLevel([], 'স্যার বুঝিনি')
    expect(first.level).toBe(1)
    expect(first.suggestedMood).toBe('calm')

    const second = detectConfusionLevel(
      [{ role: 'user', text: 'বুঝি নাই স্যার' }, { role: 'model', text: 'আবার বলি' }],
      'এখনো বুঝিনি',
    )
    expect(second.level).toBe(2)
    expect(second.suggestedMood).toBe('thinking')

    const third = detectConfusionLevel(
      [
        { role: 'user', text: 'বুঝি নাই' },
        { role: 'model', text: 'শোনো' },
        { role: 'user', text: 'বুঝলাম না এখনো' },
        { role: 'model', text: 'আরেকবার' },
      ],
      'আবার বলেন, বুঝিনি',
    )
    expect(third.level).toBe(3)
    expect(third.suggestedMood).toBe('angry')
  })

  it('sets proud mood when student understands', () => {
    const res = detectConfusionLevel([], 'বুঝেছি স্যার, দারুণ মজা পাইছি!')
    expect(res.suggestedMood).toBe('proud')
  })

  it('injects authentic Delowar Sir chapter analogies, trap alerts, and video links', () => {
    const ch2 = getDelowarStyleAugmentation({ subject: 'physics', chapter: 2, query: 'সমত্বরণ সূত্র' })
    expect(ch2).toContain('চুম্মাওয়ালা সূত্র')
    expect(ch2).toContain('youtube.com/watch?v=')

    const ch5ByKeyword = getDelowarStyleAugmentation({ subject: null, chapter: null, query: 'প্লবতা ও আর্কিমিডিসের সূত্র কী?' })
    expect(ch5ByKeyword).toContain('পেন্সিল হিল জুতা')
    expect(ch5ByKeyword).toContain('cm² → m²')
  })
})

describe('Exam Grading, Locking & Deadline Rules', () => {
  it('enforces per-question lock for MCQ while allowing on-submit edits', () => {
    const existing = [{ questionId: 'q1', type: 'mcq' as const, selectedOption: 'a' as const, lockedAt: '2026-01-01T00:00:00Z' }]
    expect(canRecordAnswer(existing, 'q1', 'mcq', 'per-question').allowed).toBe(false)
    expect(canRecordAnswer(existing, 'q2', 'mcq', 'per-question').allowed).toBe(true)
    expect(canRecordAnswer(existing, 'q1', 'mcq', 'on-submit').allowed).toBe(true)
    expect(canRecordAnswer(existing, 'q1', 'cq', 'per-question').allowed).toBe(true)
  })

  it('rejects submissions past deadline + grace window', () => {
    const deadline = new Date('2026-12-19T12:00:00.000Z').toISOString()
    expect(isAttemptExpired(deadline, Date.parse('2026-12-19T11:59:59.000Z'))).toBe(false)
    expect(isAttemptExpired(deadline, Date.parse('2026-12-19T12:00:04.000Z'), 5000)).toBe(false)
    expect(isAttemptExpired(deadline, Date.parse('2026-12-19T12:00:06.000Z'), 5000)).toBe(true)
  })

  it('grades MCQ with negative marking and counts CQ total marks', () => {
    const questions = [
      { id: 'q1', type: 'mcq' as const, correctOption: 'a' },
      { id: 'q2', type: 'mcq' as const, correctOption: 'b' },
      { id: 'q3', type: 'mcq' as const, correctOption: 'c' },
      { id: 'q4', type: 'cq' as const, cqParts: [{ label: 'ক', marks: 1 }, { label: 'খ', marks: 2 }, { label: 'গ', marks: 3 }, { label: 'ঘ', marks: 4 }] },
    ]
    const answers = [
      { questionId: 'q1', type: 'mcq' as const, selectedOption: 'a' as const },
      { questionId: 'q2', type: 'mcq' as const, selectedOption: 'd' as const },
    ]
    const summary = gradeMcqAnswers(questions, answers, { marksPerMcq: 1, negativeMarking: 0.25 })
    expect(summary.mcqTotal).toBe(3)
    expect(summary.mcqCorrect).toBe(1)
    expect(summary.mcqWrong).toBe(1)
    expect(summary.mcqScore).toBe(0.75)
    expect(summary.cqTotalMarks).toBe(10)

    const final = computeFinalScore({
      mcqScore: summary.mcqScore,
      mcqMaxScore: summary.mcqMaxScore,
      cqScore: 8,
      cqTotalMarks: summary.cqTotalMarks,
      passPercentage: 40,
    })
    expect(final.totalScore).toBe(8.75)
    expect(final.maxScore).toBe(13)
    expect(final.passed).toBe(true)
  })

  it('parses Bangla/English board tags and latest year', () => {
    expect(parseBoardsFromSource("ঢা.বো.'২৪; রা.বো.'২২")).toEqual(['DB', 'RB'])
    expect(extractLatestYear("ঢা.বো.'২৪; রা.বো.'২২")).toBe(2024)
  })
})
