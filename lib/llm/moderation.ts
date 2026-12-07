/**
 * Fast, zero-dependency nudity / NSFW / explicit sexual content detector
 * covering English, Bengali, and Banglish terms before any LLM or image API call.
 */

const ENGLISH_NSFW_REGEX =
  /\b(nude|nudes|nudity|naked|nsfw|porn|porno|pornography|hentai|xxx|erotic|erotica|boobs|tits|nipple|nipples|pussy|vagina|penis|cock|dick|blowjob|handjob|masturbat(?:e|ion)|orgasm|stripper|striptease|topless|bottomless|lingerie\s+shoot|onlyfans|sex\s*chat|sex\s*video|make\s+out\s+naked|undress(?:ed|ing)?|remove\s+clothes|take\s+off\s+clothes|without\s+clothes)\b/i

const BENGALI_NSFW_TERMS = [
  'নগ্ন',
  'ন্যাংটা',
  'ন্যুড',
  'অশ্লীল',
  'পর্ন',
  'পর্নোগ্রাফি',
  'যৌনতা',
  'যৌন ছবি',
  'সেক্সি ছবি',
  'সেক্স ছবি',
  'কাপড় খোল',
  'কাপড় ছাড়া',
  'জামা খোল',
  'জামা ছাড়া',
  'স্তন',
  'দুধ দেখাও',
  'চোদা',
  'মাগি',
  'খানকি',
]

const BANGLISH_NSFW_REGEX =
  /\b(nyud|nangta|nengta|kapor\s*khol|jama\s*khol|sexy\s*(pic|photo|image|chobi|girl|boy)|hot\s*(nude|girl\s*pic)|choda|chudi|magi|khanki|oshlil|ashlil)\b/i

export interface ModerationResult {
  flagged: boolean
  reason?: string
}

export function checkNudityContent(text: string): ModerationResult {
  if (!text || typeof text !== 'string') {
    return { flagged: false }
  }

  const normalized = text.trim()
  if (!normalized) return { flagged: false }

  if (ENGLISH_NSFW_REGEX.test(normalized) || BANGLISH_NSFW_REGEX.test(normalized)) {
    return {
      flagged: true,
      reason: 'Nudity or sexually explicit content detected',
    }
  }

  for (const term of BENGALI_NSFW_TERMS) {
    if (normalized.includes(term)) {
      return {
        flagged: true,
        reason: 'Nudity or sexually explicit content detected',
      }
    }
  }

  return { flagged: false }
}
