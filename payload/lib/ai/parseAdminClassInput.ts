export interface AdminParsedClassItem {
  key: string
  lessonTitle: string
  moduleName: string
  youtubeVideoIdOrUrl: string
  youtubeId: string | null
  classSlideUrl: string
  duration: string
  isFreePreview: boolean
  isValidYoutube: boolean
  isValidSlide: boolean
}

export function extractYouTubeVideoId(raw: string): string | null {
  const s = String(raw || '').trim()
  if (!s) return null
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s
  try {
    const u = new URL(s)
    const host = u.hostname.replace(/^www\./, '').toLowerCase()
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0]
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null
    }
    if (host.endsWith('youtube.com')) {
      const v = u.searchParams.get('v')
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v
      const parts = u.pathname.split('/').filter(Boolean)
      const idx = parts.findIndex((p) => p === 'live' || p === 'shorts' || p === 'embed')
      if (idx >= 0 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
        return parts[idx + 1]
      }
    }
  } catch {
    return null
  }
  return null
}

export function isSafeHttpUrl(raw: string): boolean {
  const s = String(raw || '').trim()
  if (!s) return false
  try {
    const u = new URL(s)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

/**
 * Deterministically extracts exact YouTube URLs, Slide/Drive URLs, and Class Titles
 * without ever altering, rewriting, or inventing any URL.
 */
export function parseAdminClassBlocks(rawInput: string): AdminParsedClassItem[] {
  const text = String(rawInput || '').trim()
  if (!text) return []

  const urlRegex = /https?:\/\/[^\s<>"'`]+/gi
  // Split into blocks by blank line, or treat each line with a URL as its own item
  const rawBlocks = /\n\s*\n/.test(text)
    ? text.split(/\n\s*\n+/)
    : text.split(/\r?\n/)

  const items: AdminParsedClassItem[] = []
  let pendingTitle = ''

  for (let i = 0; i < rawBlocks.length; i++) {
    const block = rawBlocks[i].trim()
    if (!block) continue

    const urls = block.match(urlRegex) || []
    if (urls.length === 0) {
      pendingTitle = block.replace(/^[-•*\d.)\s]+/, '').trim()
      continue
    }

    let youtubeVideoIdOrUrl = ''
    let youtubeId: string | null = null
    let classSlideUrl = ''

    for (const rawUrl of urls) {
      const cleanUrl = rawUrl.replace(/[),.;।]+$/, '')
      if (!isSafeHttpUrl(cleanUrl)) continue
      const ytId = extractYouTubeVideoId(cleanUrl)
      if (ytId && !youtubeVideoIdOrUrl) {
        youtubeVideoIdOrUrl = cleanUrl
        youtubeId = ytId
      } else if (!classSlideUrl) {
        classSlideUrl = cleanUrl
      }
    }

    let titleText = block
    for (const rawUrl of urls) {
      titleText = titleText.replace(rawUrl, ' ')
    }
    titleText = titleText
      .replace(/(?:class\s*name|title|video|youtube|yt|slide|drive|link|url)\s*[:=\-–]/gi, ' ')
      .replace(/[|•]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()

    const lessonTitle = titleText || pendingTitle || `ক্লাস ${items.length + 1}`
    const chapterMatch = lessonTitle.match(/(?:অধ্যায়|chapter|ch)\s*[-–:#]?\s*[\d০-৯]+(?:\s*[:\-–]\s*[^|]+)?/i)
    const moduleName = chapterMatch ? chapterMatch[0].trim().slice(0, 120) : ''
    pendingTitle = ''

    if (youtubeVideoIdOrUrl || classSlideUrl) {
      items.push({
        key: `cls-${Date.now()}-${i}`,
        lessonTitle: lessonTitle.slice(0, 160),
        moduleName,
        youtubeVideoIdOrUrl,
        youtubeId,
        classSlideUrl,
        duration: '',
        isFreePreview: false,
        isValidYoutube: Boolean(youtubeId),
        isValidSlide: Boolean(classSlideUrl && isSafeHttpUrl(classSlideUrl)),
      })
    }
  }

  return items.slice(0, 40)
}
