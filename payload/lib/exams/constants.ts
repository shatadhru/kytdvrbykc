export const EXAM_BOARDS = [
  { value: 'DB', label: 'ঢাকা বোর্ড (DB)', aliases: ['ঢা.বো', 'ঢাকা', 'DB', 'Dhaka'] },
  { value: 'RB', label: 'রাজশাহী বোর্ড (RB)', aliases: ['রা.বো', 'রাজশাহী', 'RB', 'Rajshahi'] },
  { value: 'CB', label: 'কুমিল্লা বোর্ড (CB)', aliases: ['কু.বো', 'কুমিল্লা', 'CB', 'Cumilla', 'Comilla'] },
  { value: 'JB', label: 'যশোর বোর্ড (JB)', aliases: ['য.বো', 'যশোর', 'JB', 'Jashore', 'Jessore'] },
  { value: 'CtgB', label: 'চট্টগ্রাম বোর্ড (Ctg.B)', aliases: ['চ.বো', 'চট্টগ্রাম', 'Ctg.B', 'CtgB', 'Chattogram'] },
  { value: 'BB', label: 'বরিশাল বোর্ড (BB)', aliases: ['ব.বো', 'বরিশাল', 'BB', 'Barishal', 'Barisal'] },
  { value: 'SB', label: 'সিলেট বোর্ড (SB)', aliases: ['সি.বো', 'সিলেট', 'SB', 'Sylhet'] },
  { value: 'DinB', label: 'দিনাজপুর বোর্ড (Din.B)', aliases: ['দি.বো', 'দিনাজপুর', 'Din.B', 'DinB', 'Dinajpur'] },
  { value: 'MB', label: 'ময়মনসিংহ বোর্ড (MB)', aliases: ['ম.বো', 'ময়মনসিংহ', 'MB', 'Mymensingh'] },
  { value: 'MadB', label: 'মাদ্রাসা বোর্ড (Mad.B)', aliases: ['মাদ্রাসা', 'Mad.B', 'MadB', 'Madrasah'] },
] as const

export type ExamBoardCode = (typeof EXAM_BOARDS)[number]['value']

export const ALL_BOARD_CODES: ExamBoardCode[] = EXAM_BOARDS.map((b) => b.value)

export const EXAM_SUBJECTS = [
  { value: 'chemistry', label: 'রসায়ন (Chemistry)' },
  { value: 'physics', label: 'পদার্থবিজ্ঞান (Physics)' },
  { value: 'math', label: 'গণিত (General Math)' },
  { value: 'higher_math', label: 'উচ্চতর গণিত (Higher Math)' },
  { value: 'biology', label: 'জীববিজ্ঞান (Biology)' },
  { value: 'bgs', label: 'বাংলাদেশ ও বিশ্বপরিচয় (BGS)' },
  { value: 'ict', label: 'তথ্য ও যোগাযোগ প্রযুক্তি (ICT)' },
  { value: 'bangla_sahitya', label: 'বাংলা সাহিত্য (Bangla Sahitya)' },
] as const

export type ExamSubjectCode = (typeof EXAM_SUBJECTS)[number]['value']

export const EXAM_SUBJECT_MAP: Record<string, string> = Object.fromEntries(
  EXAM_SUBJECTS.map((s) => [s.value, s.label]),
)

export const EXAM_BOARD_MAP: Record<string, string> = Object.fromEntries(
  EXAM_BOARDS.map((b) => [b.value, b.label]),
)

/**
 * Extracts normalized board codes from Bangla/English question source tags
 * (e.g. "ঢা.বো.'২৪, রা.বো.'২৩", ["Dhaka Board", "Cumilla Board"]).
 */
export function parseBoardsFromSource(rawText?: string | null, institutions?: string[] | null): ExamBoardCode[] {
  const haystack = `${rawText || ''} ${(institutions || []).join(' ')}`.toLowerCase()
  if (!haystack.trim()) return []
  const found = new Set<ExamBoardCode>()
  for (const board of EXAM_BOARDS) {
    for (const alias of board.aliases) {
      if (haystack.includes(alias.toLowerCase())) {
        found.add(board.value)
        break
      }
    }
  }
  return Array.from(found)
}

export function extractLatestYear(rawText?: string | null, sessions?: string[] | null): number | null {
  const haystack = `${rawText || ''} ${(sessions || []).join(' ')}`
  // Convert Bengali digits to ASCII
  const normalized = haystack.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
  const matches = normalized.match(/\b(20[1-2][0-9])\b/g)
  if (matches && matches.length > 0) {
    return Math.max(...matches.map((y) => Number(y)))
  }
  const shortMatches = normalized.match(/['’]([1-2][0-9])\b/g)
  if (shortMatches && shortMatches.length > 0) {
    const years = shortMatches.map((m) => 2000 + Number(m.slice(1)))
    return Math.max(...years)
  }
  return null
}
