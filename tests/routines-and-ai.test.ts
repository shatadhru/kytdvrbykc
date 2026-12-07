import { describe, it, expect, vi } from 'vitest'
import {
  formatBanglaDate,
  getAuthorizedCourseMaterialsStatus,
  getBanglaDayFromDate,
  parseRoutineLines,
  sanitizeRoutineEntries,
} from '../payload/lib/routines'
import { normalizeBdWhatsapp, parseAssistantReply } from '../payload/lib/ai/parseReplyTags'

describe('Bangla Routine Helpers & Sanitization', () => {
  it('derives correct Bangla weekday from YYYY-MM-DD date', () => {
    expect(getBanglaDayFromDate('2026-12-06')).toBe('রবিবার')
    expect(getBanglaDayFromDate('2026-12-05')).toBe('শনিবার')
    expect(getBanglaDayFromDate('2026-12-11')).toBe('শুক্রবার')
  })

  it('formats YYYY-MM-DD dates in Bangla', () => {
    expect(formatBanglaDate('2026-12-06')).toBe('৬ ডিসেম্বর, ২০২৬')
  })

  it('sanitizes routine entries and preserves valid rows', () => {
    const entries = sanitizeRoutineEntries([
      {
        date: '2026-12-06',
        timeSlot: 'রাত ৮:৩০ - ১০:০০',
        subjectName: 'পদার্থবিজ্ঞান',
        topic: 'বল ও গতি',
        classType: 'live',
      },
      {
        // Missing timeSlot -> ignored
        date: '2026-12-07',
        subjectName: 'রসায়ন',
      },
    ])

    expect(entries).toHaveLength(1)
    expect(entries[0].dayBangla).toBe('রবিবার')
    expect(entries[0].subjectName).toBe('পদার্থবিজ্ঞান')
    expect(entries[0].classType).toBe('live')
  })

  it('parses quick-paste lines with subject and chapter (অধ্যায়)', () => {
    const sample = [
      '9-12-2026 রসায়ন ১০ম অধ্যায়।',
      '12-12-2026 রসায়ন ১১ অধ্যায়।',
      '18-12-2026 পদার্থ ৬অধ্যায়।',
    ].join('\n')
    const parsed = parseRoutineLines(sample, 'রাত ৮:৩০')
    expect(parsed).toHaveLength(3)
    expect(parsed[0]).toMatchObject({
      date: '2026-12-09',
      dayBangla: 'বুধবার',
      subjectName: 'রসায়ন',
      topic: '১০ম অধ্যায়',
      timeSlot: 'রাত ৮:৩০',
    })
    expect(parsed[2]).toMatchObject({
      date: '2026-12-18',
      subjectName: 'পদার্থ',
      topic: '৬অধ্যায়',
    })
  })
})

describe('getAuthorizedCourseMaterialsStatus security & booleans', () => {
  it('blocks unauthenticated callers cleanly', async () => {
    const res = await getAuthorizedCourseMaterialsStatus({} as any, { userId: null })
    expect(res.authenticated).toBe(false)
    expect(res.courses).toEqual([])
  })

  it('returns only boolean lecture/slide/note flags without leaking URLs and denies unenrolled course query', async () => {
    const mockPayload = {
      find: vi.fn(async ({ collection }: any) => {
        if (collection === 'enrollments') {
          return {
            docs: [
              {
                course: {
                  id: 'course-1',
                  title: 'SSC Physics',
                  slug: 'ssc-physics',
                  subjects: [
                    {
                      subjectName: 'পদার্থবিজ্ঞান',
                      lessons: [
                        {
                          id: 'l1',
                          lessonTitle: 'লেকচার ১: গতি',
                          youtubeVideoIdOrUrl: 'https://youtu.be/SECRET_ID',
                          classSlideUrl: 'https://secret.cdn/slide1.pptx',
                          classNoteUrl: '',
                        },
                        {
                          id: 'l2',
                          lessonTitle: 'লেকচার ২: বল',
                          youtubeVideoIdOrUrl: '',
                          classSlide: null,
                          classNote: 'media-1',
                        },
                      ],
                    },
                  ],
                },
              },
            ],
          }
        }
        if (collection === 'products') {
          return {
            docs: [
              { id: 'course-2', title: 'HSC Chemistry', slug: 'hsc-chemistry' },
            ],
          }
        }
        return { docs: [] }
      }),
    }

    // 1. Enrolled student checking enrolled courses
    const okRes = await getAuthorizedCourseMaterialsStatus(mockPayload, {
      userId: 'user-1',
      isAdmin: false,
    })
    expect(okRes.authenticated).toBe(true)
    expect(okRes.requestedCourseMatchedButNotEnrolled).toBe(false)
    expect(okRes.courses).toHaveLength(1)
    expect(okRes.courses[0].classes[0]).toMatchObject({
      lessonTitle: 'লেকচার ১: গতি',
      isLectureAdded: true,
      isSlideAdded: true,
      isNoteAdded: false,
    })
    expect(okRes.courses[0].classes[1]).toMatchObject({
      lessonTitle: 'লেকচার ২: বল',
      isLectureAdded: false,
      isSlideAdded: false,
      isNoteAdded: true,
    })
    // Ensure secret URLs are never serialized
    expect(JSON.stringify(okRes)).not.toContain('SECRET_ID')
    expect(JSON.stringify(okRes)).not.toContain('secret.cdn')

    // 2. Enrolled student asking about a course they are NOT enrolled in
    const blockedRes = await getAuthorizedCourseMaterialsStatus(mockPayload, {
      userId: 'user-1',
      isAdmin: false,
      courseQuery: 'HSC Chemistry',
    })
    expect(blockedRes.requestedCourseMatchedButNotEnrolled).toBe(true)
    expect(blockedRes.requestedCourseTitle).toBe('HSC Chemistry')
    expect(blockedRes.courses).toEqual([])
  })
})

describe('parseAssistantReply tags & WhatsApp fallback', () => {
  it('parses OPTIONS, COURSE_CARD, and WHATSAPP_HELP tags cleanly', () => {
    const raw = `এখানে তোমার রুটিন:\n\n[OPTIONS: ["পদার্থবিজ্ঞান বিশ্লেষণ", "পরবর্তী ক্লাস কখন?"]]\n[WHATSAPP_HELP]\n[COURSE_CARD: {"title":"Physics","slug":"physics","price":990}]`
    const parsed = parseAssistantReply(raw)
    expect(parsed.cleanText).toBe('এখানে তোমার রুটিন:')
    expect(parsed.options).toEqual(['পদার্থবিজ্ঞান বিশ্লেষণ', 'পরবর্তী ক্লাস কখন?'])
    expect(parsed.showWhatsappHelp).toBe(true)
    expect(parsed.cards).toHaveLength(1)
    expect(parsed.cards[0].slug).toBe('physics')
  })

  it('triggers WhatsApp fallback when AI states inability in Bengali', () => {
    const parsed = parseAssistantReply('দুঃখিত, এই বিষয়ে আমার জানা নেই।')
    expect(parsed.showWhatsappHelp).toBe(true)
  })

  it('parses MISSING_REPORT tag and normalizes BD WhatsApp number', () => {
    const raw = `লেকচার ২ এর স্লাইড এখনো যুক্ত করা হয়নি।\n[MISSING_REPORT: {"course":"SSC Physics","item":"লেকচার ২ স্লাইড"}]`
    const parsed = parseAssistantReply(raw)
    expect(parsed.cleanText).toBe('লেকচার ২ এর স্লাইড এখনো যুক্ত করা হয়নি।')
    expect(parsed.missingReport).toEqual({
      course: 'SSC Physics',
      item: 'লেকচার ২ স্লাইড',
    })
    expect(normalizeBdWhatsapp('01892935949')).toBe('8801892935949')
    expect(normalizeBdWhatsapp('8801892935949')).toBe('8801892935949')
  })
})
