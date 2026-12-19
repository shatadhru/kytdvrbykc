import type { DelowarMood } from './delowarSirPrompt'

export type { DelowarMood }

export interface ParsedCourseCard {
  title: string
  slug: string
  image?: string
  price?: string | number
}

export interface MissingMaterialReport {
  course: string
  item: string
}

export interface MoodVisualMeta {
  emoji: string
  labelBn: string
  toneClass: string
  ringClass: string
  shake?: boolean
}

export const MOOD_VISUALS: Record<DelowarMood, MoodVisualMeta> = {
  happy: {
    emoji: '😄',
    labelBn: 'হাসিখুশি মেজাজে',
    toneClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
    ringClass: 'ring-amber-400/60',
  },
  proud: {
    emoji: '🏆',
    labelBn: 'দারুণ খুশি!',
    toneClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
    ringClass: 'ring-emerald-400/70',
  },
  celebrate: {
    emoji: '🥳',
    labelBn: 'এক কেজি ধনিয়া পাতা!',
    toneClass: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-200 dark:border-teal-800',
    ringClass: 'ring-teal-400/70',
  },
  calm: {
    emoji: '😌',
    labelBn: 'শান্ত হয়ে বোঝাচ্ছেন',
    toneClass: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800',
    ringClass: 'ring-sky-400/60',
  },
  thinking: {
    emoji: '🤔',
    labelBn: 'গভীরভাবে ভেঙে বোঝাচ্ছেন',
    toneClass: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-800',
    ringClass: 'ring-indigo-400/60',
  },
  angry: {
    emoji: '😠',
    labelBn: 'খেপে গেছেন! (এখন শান্ত হয়ে বোঝাবেন)',
    toneClass: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
    ringClass: 'ring-rose-500/80',
    shake: true,
  },
  worried: {
    emoji: '😟',
    labelBn: 'সতর্ক করছেন',
    toneClass: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-200 dark:border-orange-800',
    ringClass: 'ring-orange-400/70',
  },
}

const VALID_MOODS = new Set<string>(Object.keys(MOOD_VISUALS))

export const BENGALI_LOADING_STEPS = [
  'দেলোয়ার স্যার বইয়ের পৃষ্ঠা উল্টাচ্ছেন...',
  'পাঠ্যবই ও বোর্ড প্রশ্নব্যাংক যাচাই করছেন...',
  'সহজ দেশি উপমা ও শর্টকাট সাজাচ্ছেন...',
  'উত্তর ও ডায়াগ্রাম প্রস্তুত করছেন...',
]

export function normalizeBdWhatsapp(raw?: string | null, fallback = '8801892935949'): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '')
  if (!digits) return fallback
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`
  }
  return digits
}

export function extractMoodTag(rawText: string): { mood: DelowarMood | null; stripped: string } {
  const moodRegex = /\[\[mood:\s*([a-z_]+)\s*\]\]/i
  const match = rawText.match(moodRegex)
  let mood: DelowarMood | null = null
  if (match && VALID_MOODS.has(match[1].toLowerCase())) {
    mood = match[1].toLowerCase() as DelowarMood
  }
  const stripped = rawText.replace(/\[\[mood:\s*[a-z_]+\s*\]\]/gi, '').trim()
  return { mood, stripped }
}

export function parseAssistantReply(rawText: string): {
  cleanText: string
  mood: DelowarMood | null
  cards: ParsedCourseCard[]
  options: string[]
  showWhatsappHelp: boolean
  missingReport: MissingMaterialReport | null
} {
  const { mood, stripped: withoutMood } = extractMoodTag(rawText)

  const cards: ParsedCourseCard[] = []
  const cardRegex = /\[COURSE_CARD:\s*(\{[\s\S]*?\})\s*\]/gi
  let match: RegExpExecArray | null

  while ((match = cardRegex.exec(withoutMood)) !== null) {
    try {
      const parsed = JSON.parse(match[1])
      if (parsed && (parsed.slug || parsed.title)) {
        cards.push({
          title: String(parsed.title || 'কোর্স'),
          slug: String(parsed.slug || ''),
          image: parsed.image ? String(parsed.image) : '',
          price: parsed.price ?? '',
        })
      }
    } catch {
      // Ignore malformed card JSON
    }
  }

  let options: string[] = []
  const optionsRegex = /\[OPTIONS:\s*(\[[\s\S]*?\])\s*\]/gi
  let optMatch: RegExpExecArray | null
  while ((optMatch = optionsRegex.exec(withoutMood)) !== null) {
    try {
      const parsedOpts = JSON.parse(optMatch[1])
      if (Array.isArray(parsedOpts)) {
        options = parsedOpts
          .map((item) => String(item || '').trim())
          .filter(Boolean)
          .slice(0, 4)
      }
    } catch {
      // Ignore malformed options JSON
    }
  }

  let missingReport: MissingMaterialReport | null = null
  const missingRegex = /\[MISSING_REPORT:\s*(\{[\s\S]*?\})\s*\]/gi
  let missMatch: RegExpExecArray | null
  while ((missMatch = missingRegex.exec(withoutMood)) !== null) {
    try {
      const parsedMiss = JSON.parse(missMatch[1])
      if (parsedMiss && (parsedMiss.course || parsedMiss.item)) {
        missingReport = {
          course: String(parsedMiss.course || 'কোর্স').trim(),
          item: String(parsedMiss.item || 'ক্লাস / স্লাইড').trim(),
        }
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  const hasExplicitWhatsappTag = /\[WHATSAPP_HELP\]/i.test(withoutMood)
  const cleanText = withoutMood
    .replace(cardRegex, '')
    .replace(optionsRegex, '')
    .replace(missingRegex, '')
    .replace(/\[WHATSAPP_HELP\]/gi, '')
    .trim()

  const fallbackHelpCue =
    /(পারছি না|জানা নেই|সরাসরি যোগাযোগ|হোয়াটসঅ্যাপ|নেটওয়ার্ক সমস্যা|সাপোর্টে যোগাযোগ|অ্যাডমিনের সাথে যোগাযোগ)/i.test(
      cleanText,
    )

  return {
    cleanText,
    mood,
    cards,
    options,
    showWhatsappHelp: hasExplicitWhatsappTag || fallbackHelpCue,
    missingReport,
  }
}
