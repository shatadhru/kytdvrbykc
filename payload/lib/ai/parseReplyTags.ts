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

export const BENGALI_LOADING_STEPS = [
  'প্রশ্নটি বিশ্লেষণ করছি...',
  'কোর্স ও রুটিন তথ্য যাচাই করছি...',
  'লেকচার ও স্লাইড স্ট্যাটাস দেখছি...',
  'টেবিল ও বিশ্লেষণ সাজাচ্ছি...',
]

export function normalizeBdWhatsapp(raw?: string | null, fallback = '8801892935949'): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '')
  if (!digits) return fallback
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`
  }
  return digits
}

export function parseAssistantReply(rawText: string): {
  cleanText: string
  cards: ParsedCourseCard[]
  options: string[]
  showWhatsappHelp: boolean
  missingReport: MissingMaterialReport | null
} {
  const cards: ParsedCourseCard[] = []
  const cardRegex = /\[COURSE_CARD:\s*(\{[\s\S]*?\})\s*\]/gi
  let match: RegExpExecArray | null

  while ((match = cardRegex.exec(rawText)) !== null) {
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
  while ((optMatch = optionsRegex.exec(rawText)) !== null) {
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
  while ((missMatch = missingRegex.exec(rawText)) !== null) {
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

  const hasExplicitWhatsappTag = /\[WHATSAPP_HELP\]/i.test(rawText)
  const cleanText = rawText
    .replace(cardRegex, '')
    .replace(optionsRegex, '')
    .replace(missingRegex, '')
    .replace(/\[WHATSAPP_HELP\]/gi, '')
    .trim()

  const fallbackHelpCue =
    /(পারছি না|জানা নেই|সরাসরি যোগাযোগ|হোয়াটসঅ্যাপ|নেটওয়ার্ক সমস্যা|সাপোর্টে যোগাযোগ|অ্যাডমিনের সাথে যোগাযোগ)/i.test(
      cleanText
    )

  return {
    cleanText,
    cards,
    options,
    showWhatsappHelp: hasExplicitWhatsappTag || fallbackHelpCue,
    missingReport,
  }
}
