export function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export interface ParsedVideoSource {
  valid: boolean
  type: 'empty' | 'youtube' | 'vimeo' | 'direct' | 'invalid'
  videoId?: string
  embedUrl?: string
  directUrl?: string
  reason?: string
}

export function extractYouTubeVideoId(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const regExp =
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?/\s]{11})/i
  const match = trimmed.match(regExp)
  if (match && match[1]) return match[1]
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed
  return null
}

export function extractVimeoVideoId(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const match = trimmed.match(/(?:vimeo\.com\/(?:video\/)?|player\.vimeo\.com\/video\/)(\d{6,12})/i)
  return match && match[1] ? match[1] : null
}

export function parseVideoSource(value?: string | null): ParsedVideoSource {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) {
    return { valid: true, type: 'empty' }
  }

  const ytId = extractYouTubeVideoId(trimmed)
  if (ytId) {
    return {
      valid: true,
      type: 'youtube',
      videoId: ytId,
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0`,
    }
  }

  const vimeoId = extractVimeoVideoId(trimmed)
  if (vimeoId) {
    return {
      valid: true,
      type: 'vimeo',
      videoId: vimeoId,
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
    }
  }

  if (isValidHttpUrl(trimmed)) {
    return {
      valid: true,
      type: 'direct',
      directUrl: trimmed,
    }
  }

  return {
    valid: false,
    type: 'invalid',
    reason: 'সঠিক YouTube URL/ID, Vimeo URL, অথবা http(s) ভিডিও লিংক দিন।',
  }
}

export function isSafeVideoIdOrUrl(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return true
  if (trimmed.includes(':') || trimmed.includes('/')) {
    return isValidHttpUrl(trimmed)
  }
  return /^[a-zA-Z0-9_-]{3,64}$/.test(trimmed)
}

export function flattenSubjectsToLessons(subjects: any[]): any[] {
  if (!Array.isArray(subjects) || subjects.length === 0) return []
  const flattened: any[] = []
  let globalOrder = 1
  for (const sub of subjects) {
    const subName = String(sub?.subjectName || '').trim() || 'General'
    const subSlug =
      sanitizeSlug(String(sub?.subjectSlug || sub?.subjectName || 'general')) || 'general'
    const subLessons = Array.isArray(sub?.lessons) ? sub.lessons : []
    for (const lesson of subLessons) {
      flattened.push({
        ...lesson,
        subjectName: subName,
        subjectSlug: subSlug,
        order:
          typeof lesson?.order === 'number' && Number.isFinite(lesson.order) && lesson.order >= 1
            ? lesson.order
            : globalOrder,
      })
      globalOrder += 1
    }
  }
  return flattened
}

export async function parseJsonBody(
  req: Request,
): Promise<{ data: Record<string, any> | null; error?: string }> {
  try {
    const parsed = await req.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { data: null, error: 'Request body must be a JSON object.' }
    }
    return { data: parsed as Record<string, any> }
  } catch {
    return { data: null, error: 'Invalid JSON request body.' }
  }
}

export function buildSubjectsFromLessons(
  lessons: any[],
  existingSubjects?: any[],
): Array<{
  subjectRef?: unknown
  overrideSubjectLessons?: boolean
  description?: string
  subjectName: string
  subjectSlug: string
  lessons: any[]
}> {
  if (!Array.isArray(lessons) || lessons.length === 0) return []
  const existingMap = new Map<string, any>()
  if (Array.isArray(existingSubjects)) {
    for (const sub of existingSubjects) {
      const slug = sanitizeSlug(String(sub?.subjectSlug || sub?.subjectName || ''))
      if (slug) existingMap.set(slug, sub)
    }
  }

  const groups = new Map<string, any[]>()
  for (const lesson of lessons) {
    const subName = String(
      lesson?.subjectName || lesson?.moduleName || 'সাধারণ বিষয় (General)',
    ).trim()
    if (!groups.has(subName)) groups.set(subName, [])
    groups.get(subName)!.push(lesson)
  }
  return Array.from(groups.entries()).map(([subName, subLessons]) => {
    const slug = sanitizeSlug(subName) || 'general'
    const prev = existingMap.get(slug)
    return {
      ...(prev?.subjectRef ? { subjectRef: typeof prev.subjectRef === 'object' ? prev.subjectRef.id : prev.subjectRef } : {}),
      ...(prev?.overrideSubjectLessons !== undefined ? { overrideSubjectLessons: Boolean(prev.overrideSubjectLessons) } : {}),
      ...(prev?.description ? { description: prev.description } : {}),
      subjectName: subName,
      subjectSlug: slug,
      lessons: subLessons,
    }
  })
}

export function parsePositiveInt(value: string | null, fallback: number, max?: number): number {
  if (!value) return fallback
  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return max ? Math.min(max, parsed) : parsed
}

export function validateCourseStatus(status: unknown): 'published' | 'draft' | null {
  if (status === 'published' || status === 'draft') return status
  return null
}

export function normalizeIdArray(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null
  const ids: string[] = []
  for (const item of input) {
    if (typeof item === 'string' && item.trim()) {
      ids.push(item.trim())
    } else if (typeof item === 'object' && item !== null && typeof (item as any).id === 'string') {
      ids.push((item as any).id.trim())
    }
  }
  return Array.from(new Set(ids))
}

function extractMediaId(val: unknown): string | undefined {
  if (typeof val === 'string' && val.trim()) return val.trim()
  if (typeof val === 'object' && val !== null && typeof (val as any).id === 'string') {
    return (val as any).id.trim()
  }
  return undefined
}

export function normalizeLessonsArray(
  input: unknown,
  fallbackSubjectName?: string,
  fallbackSubjectSlug?: string,
): { lessons: any[]; error?: string } {
  if (!Array.isArray(input)) {
    return { lessons: [], error: '"lessons" must be an array.' }
  }

  const normalized: any[] = []
  for (let i = 0; i < input.length; i++) {
    const raw = input[i]
    if (!raw || typeof raw !== 'object') {
      return { lessons: [], error: `Lesson at index ${i} must be an object.` }
    }

    const lessonTitle = typeof raw.lessonTitle === 'string' ? raw.lessonTitle.trim() : ''
    if (!lessonTitle || lessonTitle.length > 200) {
      return {
        lessons: [],
        error: `Lesson #${i + 1}: "lessonTitle" is required and must be 1–200 characters.`,
      }
    }

    const videoValue =
      typeof raw.youtubeVideoIdOrUrl === 'string' ? raw.youtubeVideoIdOrUrl.trim() : ''
    if (videoValue && !isSafeVideoIdOrUrl(videoValue)) {
      return {
        lessons: [],
        error: `Lesson "${lessonTitle}": video URL/ID is invalid.`,
      }
    }

    const classSlideUrl = typeof raw.classSlideUrl === 'string' ? raw.classSlideUrl.trim() : ''
    if (classSlideUrl && !isValidHttpUrl(classSlideUrl)) {
      return {
        lessons: [],
        error: `Lesson "${lessonTitle}": "classSlideUrl" must be a valid http(s) URL.`,
      }
    }

    const classNoteUrl = typeof raw.classNoteUrl === 'string' ? raw.classNoteUrl.trim() : ''
    if (classNoteUrl && !isValidHttpUrl(classNoteUrl)) {
      return {
        lessons: [],
        error: `Lesson "${lessonTitle}": "classNoteUrl" must be a valid http(s) URL.`,
      }
    }

    const questionBankUrl = typeof raw.questionBankUrl === 'string' ? raw.questionBankUrl.trim() : ''
    if (questionBankUrl && !isValidHttpUrl(questionBankUrl)) {
      return {
        lessons: [],
        error: `Lesson "${lessonTitle}": "questionBankUrl" must be a valid http(s) URL.`,
      }
    }

    const parsedOrder = Number(raw.order)
    const order = Number.isFinite(parsedOrder) && parsedOrder >= 1 ? parsedOrder : i + 1

    const subName =
      typeof raw.subjectName === 'string' && raw.subjectName.trim()
        ? raw.subjectName.trim()
        : fallbackSubjectName || 'General'
    const subSlug =
      sanitizeSlug(
        typeof raw.subjectSlug === 'string' && raw.subjectSlug.trim()
          ? raw.subjectSlug
          : fallbackSubjectSlug || subName,
      ) || 'general'

    const classSlideId = extractMediaId(raw.classSlide)
    const classNoteId = extractMediaId(raw.classNote)
    const questionBankId = extractMediaId(raw.questionBank)

    const lessonObj: Record<string, any> = {
      ...(typeof raw.id === 'string' && raw.id.trim() ? { id: raw.id.trim() } : {}),
      lessonTitle,
      moduleName:
        typeof raw.moduleName === 'string' && raw.moduleName.trim()
          ? raw.moduleName.trim()
          : 'General',
      subjectName: subName,
      subjectSlug: subSlug,
      duration:
        typeof raw.duration === 'string' && raw.duration.trim() ? raw.duration.trim() : '45m',
      order,
      isFreePreview: Boolean(raw.isFreePreview),
      youtubeVideoIdOrUrl: videoValue,
      classSlideUrl,
      classNoteUrl,
      questionBankUrl,
      quranVersePreset:
        typeof raw.quranVersePreset === 'string' && raw.quranVersePreset.trim()
          ? raw.quranVersePreset.trim()
          : 'none',
    }

    if (classSlideId) lessonObj.classSlide = classSlideId
    if (classNoteId) lessonObj.classNote = classNoteId
    if (questionBankId) lessonObj.questionBank = questionBankId
    if (lessonObj.quranVersePreset === 'custom') {
      lessonObj.customVerseSurah =
        typeof raw.customVerseSurah === 'string' ? raw.customVerseSurah.trim() : ''
      lessonObj.customVerseArabic =
        typeof raw.customVerseArabic === 'string' ? raw.customVerseArabic.trim() : ''
      lessonObj.customVerseBangla =
        typeof raw.customVerseBangla === 'string' ? raw.customVerseBangla.trim() : ''
    }

    normalized.push(lessonObj)
  }

  return { lessons: normalized }
}

export function normalizeCourseSubjectsPayload(input: unknown): {
  subjects: any[]
  error?: string
} {
  if (!Array.isArray(input)) {
    return { subjects: [], error: '"subjects" must be an array.' }
  }

  const normalized: any[] = []
  for (let i = 0; i < input.length; i++) {
    const raw = input[i]
    if (!raw || typeof raw !== 'object') {
      return { subjects: [], error: `Subject at index ${i} must be an object.` }
    }

    const subjectName = typeof raw.subjectName === 'string' ? raw.subjectName.trim() : ''
    if (!subjectName || subjectName.length > 160) {
      return {
        subjects: [],
        error: `Subject #${i + 1}: "subjectName" is required and must be 1–160 characters.`,
      }
    }

    const subjectSlug =
      sanitizeSlug(
        typeof raw.subjectSlug === 'string' && raw.subjectSlug.trim()
          ? raw.subjectSlug
          : subjectName,
      ) || 'general'

    const { lessons, error } = normalizeLessonsArray(raw.lessons || [], subjectName, subjectSlug)
    if (error) {
      return { subjects: [], error: `${subjectName}: ${error}` }
    }

    const subjectRefId = extractMediaId(raw.subjectRef)

    const subjectObj: Record<string, any> = {
      ...(typeof raw.id === 'string' && raw.id.trim() ? { id: raw.id.trim() } : {}),
      ...(subjectRefId ? { subjectRef: subjectRefId } : {}),
      overrideSubjectLessons: Boolean(raw.overrideSubjectLessons),
      subjectName,
      subjectSlug,
      description: typeof raw.description === 'string' ? raw.description.trim() : '',
      lessons,
    }

    normalized.push(subjectObj)
  }

  return { subjects: normalized }
}
