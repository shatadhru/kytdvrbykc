import { extractCloudinarySecureUrl } from '../utils/cloudinary'

export const BANGLA_DAYS = [
  'শনিবার',
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
] as const

export const CLASS_TYPE_LABELS: Record<string, string> = {
  live: 'লাইভ ক্লাস',
  recorded: 'রেকর্ডেড ক্লাস',
  exam: 'পরীক্ষা / MCQ',
  revision: 'রিভিশন / সলভ ক্লাস',
}

export interface RoutineEntryDTO {
  id: string
  date: string
  dayBangla: string
  timeSlot: string
  subjectName: string
  topic: string
  teacherName: string
  classType: 'live' | 'recorded' | 'exam' | 'revision'
}

export interface RoutineCourseRefDTO {
  id: string
  title: string
  slug: string
}

export interface CourseRoutineDTO {
  id: string
  title: string
  routineType: 'monthly' | 'permanent'
  monthLabel: string
  isActive: boolean
  notes: string
  imageUrl: string | null
  imageId: string | null
  courses: RoutineCourseRefDTO[]
  entries: RoutineEntryDTO[]
  updatedAt: string
}

export interface CourseClassMaterialStatus {
  id: string
  lessonTitle: string
  subjectName: string
  moduleName: string
  duration: string
  order: number
  isLectureAdded: boolean
  isSlideAdded: boolean
  isNoteAdded: boolean
}

export interface CourseMaterialsStatusItem {
  courseId: string
  courseTitle: string
  courseSlug: string
  totalClasses: number
  lectureAddedCount: number
  slideAddedCount: number
  classes: CourseClassMaterialStatus[]
}

const VALID_DAYS = new Set<string>(BANGLA_DAYS)
const VALID_CLASS_TYPES = new Set(['live', 'recorded', 'exam', 'revision'])

export function getBanglaDayFromDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return 'শনিবার'
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  // JS getUTCDay: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  const map: Record<number, string> = {
    0: 'রবিবার',
    1: 'সোমবার',
    2: 'মঙ্গলবার',
    3: 'বুধবার',
    4: 'বৃহস্পতিবার',
    5: 'শুক্রবার',
    6: 'শনিবার',
  }
  return map[dt.getUTCDay()] || 'শনিবার'
}

export function toBanglaDigits(input: string | number): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯']
  return String(input).replace(/\d/g, (d) => digits[Number(d)] ?? d)
}

export function formatBanglaDate(dateStr?: string | null): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return ''
  const [y, m, d] = dateStr.split('-').map(Number)
  const months = [
    'জানুয়ারি',
    'ফেব্রুয়ারি',
    'মার্চ',
    'এপ্রিল',
    'মে',
    'জুন',
    'জুলাই',
    'আগস্ট',
    'সেপ্টেম্বর',
    'অক্টোবর',
    'নভেম্বর',
    'ডিসেম্বর',
  ]
  return `${toBanglaDigits(d)} ${months[m - 1] || ''}, ${toBanglaDigits(y)}`
}

export function sanitizeRoutineEntries(raw: unknown): Array<Omit<RoutineEntryDTO, 'id'>> {
  if (!Array.isArray(raw)) return []
  const cleaned: Array<Omit<RoutineEntryDTO, 'id'>> = []

  for (const row of raw.slice(0, 120)) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const subjectName = String(r.subjectName || '').trim().slice(0, 120)
    const timeSlot = String(r.timeSlot || '').trim().slice(0, 80)
    if (!subjectName || !timeSlot) continue

    const rawDate = String(r.date || '').trim()
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : ''
    const rawDay = String(r.dayBangla || '').trim()
    const dayBangla = VALID_DAYS.has(rawDay)
      ? rawDay
      : date
      ? getBanglaDayFromDate(date)
      : 'শনিবার'
    const rawType = String(r.classType || 'live').trim()
    const classType = VALID_CLASS_TYPES.has(rawType)
      ? (rawType as RoutineEntryDTO['classType'])
      : 'live'

    cleaned.push({
      date,
      dayBangla,
      timeSlot,
      subjectName,
      topic: String(r.topic || '').trim().slice(0, 180),
      teacherName: String(r.teacherName || '').trim().slice(0, 80),
      classType,
    })
  }

  return cleaned
}

/**
 * Parses quick text lines like:
 *   "9-12-2026 রসায়ন ১০ম অধ্যায়।"
 *   "18-12-2026 পদার্থ ৬অধ্যায়।"
 *   "2026-12-09 | রাত ৮:৩০ | রসায়ন | ১০ম অধ্যায়"
 * safely into structured routine entries (bounded to max 120 lines).
 */
export function parseRoutineLines(
  rawText: string,
  defaultTimeSlot = 'রাত ৮:৩০'
): Array<Omit<RoutineEntryDTO, 'id'>> {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/[।.]+$/, '').trim())
    .filter(Boolean)
    .slice(0, 120)

  const results: Array<Omit<RoutineEntryDTO, 'id'>> = []

  const normalizeDateStr = (token: string): string => {
    const t = token.trim()
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(t)) {
      const [y, m, d] = t.split(/[-/]/)
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
    }
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(t)) {
      const [d, m, y] = t.split(/[-/]/)
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
    }
    return ''
  }

  for (const line of lines) {
    const safeLine = line.slice(0, 300)
    if (safeLine.includes('|')) {
      const parts = safeLine.split('|').map((p) => p.trim())
      const date = normalizeDateStr(parts[0] || '')
      const timeSlot = (parts[1] || defaultTimeSlot).slice(0, 80)
      const subjectName = (parts[2] || '').slice(0, 120)
      const topic = (parts[3] || '').slice(0, 180)
      if (!subjectName) continue
      results.push({
        date,
        dayBangla: date ? getBanglaDayFromDate(date) : 'শনিবার',
        timeSlot,
        subjectName,
        topic,
        teacherName: (parts[4] || '').slice(0, 80),
        classType: 'live',
      })
      continue
    }

    const match = safeLine.match(/^(\d{1,4}[-/]\d{1,2}[-/]\d{1,4})\s+(.+)$/)
    if (match) {
      const date = normalizeDateStr(match[1])
      const rest = match[2].trim()
      const spaceIdx = rest.search(/\s+/)
      const subjectName = (spaceIdx > 0 ? rest.slice(0, spaceIdx) : rest).trim().slice(0, 120)
      const topic = (spaceIdx > 0 ? rest.slice(spaceIdx + 1) : '').trim().slice(0, 180)
      if (!subjectName) continue
      results.push({
        date,
        dayBangla: date ? getBanglaDayFromDate(date) : 'শনিবার',
        timeSlot: defaultTimeSlot,
        subjectName,
        topic,
        teacherName: '',
        classType: 'live',
      })
    }
  }

  return results
}

export function serializeRoutineDoc(doc: any): CourseRoutineDTO {
  const mediaObj = typeof doc.routineImage === 'object' && doc.routineImage ? doc.routineImage : null
  const imageId = mediaObj?.id
    ? String(mediaObj.id)
    : typeof doc.routineImage === 'string' && doc.routineImage.trim()
    ? doc.routineImage.trim()
    : null
  const imageUrl =
    (typeof doc.routineImageUrl === 'string' && doc.routineImageUrl.trim()) ||
    extractCloudinarySecureUrl(doc.routineImage) ||
    mediaObj?.url ||
    (mediaObj?.filename ? `/api/media/file/${mediaObj.filename}` : null) ||
    null

  const courses: RoutineCourseRefDTO[] = Array.isArray(doc.courses)
    ? doc.courses
        .map((c: any) => {
          if (c && typeof c === 'object') {
            return {
              id: String(c.id),
              title: String(c.title || 'কোর্স'),
              slug: String(c.slug || ''),
            }
          }
          if (c) {
            return { id: String(c), title: 'কোর্স', slug: '' }
          }
          return null
        })
        .filter((c: RoutineCourseRefDTO | null): c is RoutineCourseRefDTO => Boolean(c))
    : []

  const entries: RoutineEntryDTO[] = Array.isArray(doc.entries)
    ? doc.entries.map((e: any, idx: number) => ({
        id: String(e.id || `entry-${idx}`),
        date: String(e.date || ''),
        dayBangla: String(e.dayBangla || 'শনিবার'),
        timeSlot: String(e.timeSlot || ''),
        subjectName: String(e.subjectName || ''),
        topic: String(e.topic || ''),
        teacherName: String(e.teacherName || ''),
        classType: (VALID_CLASS_TYPES.has(e.classType) ? e.classType : 'live') as RoutineEntryDTO['classType'],
      }))
    : []

  return {
    id: String(doc.id),
    title: String(doc.title || 'ক্লাস রুটিন'),
    routineType: doc.routineType === 'permanent' ? 'permanent' : 'monthly',
    monthLabel: String(doc.monthLabel || ''),
    isActive: doc.isActive !== false,
    notes: String(doc.notes || ''),
    imageUrl,
    imageId,
    courses,
    entries,
    updatedAt: String(doc.updatedAt || doc.createdAt || ''),
  }
}

export async function getStudentEnrolledCourses(payload: any, userId: string) {
  const enrollmentsRes = await payload
    .find({
      collection: 'enrollments' as any,
      where: {
        and: [{ student: { equals: userId } }, { status: { equals: 'active' } }],
      },
      limit: 50,
      depth: 2,
      overrideAccess: true,
    })
    .catch(() => ({ docs: [] }))

  const courseMap = new Map<string, any>()
  for (const en of enrollmentsRes.docs as any[]) {
    const c = typeof en.course === 'object' && en.course ? en.course : null
    if (c?.id) {
      courseMap.set(String(c.id), c)
    }
  }

  return Array.from(courseMap.values())
}

export async function getRoutinesForCourseIds(
  payload: any,
  courseIds: string[],
  options?: { routineType?: 'monthly' | 'permanent'; onlyActive?: boolean }
): Promise<CourseRoutineDTO[]> {
  if (!courseIds.length) return []

  const whereClauses: any[] = [{ courses: { in: courseIds } }]
  if (options?.onlyActive !== false) {
    whereClauses.push({ isActive: { equals: true } })
  }
  if (options?.routineType) {
    whereClauses.push({ routineType: { equals: options.routineType } })
  }

  const res = await payload
    .find({
      collection: 'course-routines' as any,
      where: whereClauses.length > 1 ? { and: whereClauses } : whereClauses[0],
      sort: '-updatedAt',
      limit: 50,
      depth: 1,
      overrideAccess: true,
    })
    .catch(() => ({ docs: [] }))

  const allowedCourseSet = new Set(courseIds.map(String))
  return (res.docs as any[]).map((doc) => {
    const dto = serializeRoutineDoc(doc)
    // Filter linked course labels strictly to the authorized set so unrelated course refs don't leak
    return {
      ...dto,
      courses: dto.courses.filter((c) => allowedCourseSet.has(c.id)),
    }
  })
}

function buildClassesMaterialStatus(course: any): CourseMaterialsStatusItem {
  const classes: CourseClassMaterialStatus[] = []
  const seenKeys = new Set<string>()

  const pushLesson = (l: any, subjectLabel: string, fallbackOrder: number) => {
    if (!l || typeof l !== 'object') return
    const title = String(l.lessonTitle || l.title || '').trim()
    if (!title) return
    const dedupKey = `${subjectLabel.toLowerCase()}::${title.toLowerCase()}::${String(l.id || fallbackOrder)}`
    if (seenKeys.has(dedupKey)) return
    seenKeys.add(dedupKey)

    const isLectureAdded = Boolean(
      typeof l.youtubeVideoIdOrUrl === 'string' && l.youtubeVideoIdOrUrl.trim().length > 0
    )
    const isSlideAdded = Boolean(l.classSlide || (typeof l.classSlideUrl === 'string' && l.classSlideUrl.trim()))
    const isNoteAdded = Boolean(l.classNote || (typeof l.classNoteUrl === 'string' && l.classNoteUrl.trim()))

    classes.push({
      id: String(l.id || `cls-${fallbackOrder}`),
      lessonTitle: title,
      subjectName: subjectLabel || String(l.subjectName || 'সাধারণ'),
      moduleName: String(l.moduleName || ''),
      duration: String(l.duration || ''),
      order: Number(l.order ?? fallbackOrder),
      isLectureAdded,
      isSlideAdded,
      isNoteAdded,
    })
  }

  let idx = 1
  if (Array.isArray(course.subjects)) {
    for (const sub of course.subjects) {
      const subName = String(sub?.subjectName || sub?.name || '').trim()
      if (Array.isArray(sub?.lessons)) {
        for (const sl of sub.lessons) {
          pushLesson(sl, subName, idx++)
        }
      }
    }
  }
  if (Array.isArray(course.lessons)) {
    for (const l of course.lessons) {
      pushLesson(l, String(l?.subjectName || 'সাধারণ'), idx++)
    }
  }

  return {
    courseId: String(course.id),
    courseTitle: String(course.title || 'কোর্স'),
    courseSlug: String(course.slug || ''),
    totalClasses: classes.length,
    lectureAddedCount: classes.filter((c) => c.isLectureAdded).length,
    slideAddedCount: classes.filter((c) => c.isSlideAdded || c.isNoteAdded).length,
    classes,
  }
}

/**
 * Safely returns course class names + boolean flags (isLectureAdded, isSlideAdded, isNoteAdded)
 * strictly for enrolled courses (or all courses for admin). Never returns video IDs, URLs, or secrets.
 */
export async function getAuthorizedCourseMaterialsStatus(
  payload: any,
  params: { userId?: string | null; isAdmin?: boolean; courseQuery?: string | null }
): Promise<{
  authenticated: boolean
  enrolledOnlyNotice: boolean
  requestedCourseMatchedButNotEnrolled: boolean
  requestedCourseTitle?: string
  courses: CourseMaterialsStatusItem[]
}> {
  if (!params.userId) {
    return {
      authenticated: false,
      enrolledOnlyNotice: true,
      requestedCourseMatchedButNotEnrolled: false,
      courses: [],
    }
  }

  const queryNorm = String(params.courseQuery || '').trim().toLowerCase()
  let authorizedCourses: any[] = []

  if (params.isAdmin) {
    const allRes = await payload
      .find({
        collection: 'products',
        where: { _status: { equals: 'published' } },
        limit: 50,
        depth: 1,
        overrideAccess: true,
      })
      .catch(() => ({ docs: [] }))
    authorizedCourses = allRes.docs || []
  } else {
    authorizedCourses = await getStudentEnrolledCourses(payload, params.userId)
  }

  if (queryNorm) {
    const matchedEnrolled = authorizedCourses.filter(
      (c) =>
        String(c.id).toLowerCase() === queryNorm ||
        String(c.slug || '').toLowerCase() === queryNorm ||
        String(c.title || '').toLowerCase().includes(queryNorm)
    )

    if (matchedEnrolled.length > 0) {
      return {
        authenticated: true,
        enrolledOnlyNotice: !params.isAdmin,
        requestedCourseMatchedButNotEnrolled: false,
        courses: matchedEnrolled.map(buildClassesMaterialStatus),
      }
    }

    // Check if the query refers to a published course they are NOT enrolled in
    const pubRes = await payload
      .find({
        collection: 'products',
        where: { _status: { equals: 'published' } },
        limit: 50,
        depth: 0,
        select: { title: true, slug: true },
        overrideAccess: true,
      })
      .catch(() => ({ docs: [] }))

    const matchingUnenrolled = (pubRes.docs as any[]).find(
      (c) =>
        String(c.id).toLowerCase() === queryNorm ||
        String(c.slug || '').toLowerCase() === queryNorm ||
        String(c.title || '').toLowerCase().includes(queryNorm)
    )

    if (matchingUnenrolled) {
      return {
        authenticated: true,
        enrolledOnlyNotice: true,
        requestedCourseMatchedButNotEnrolled: true,
        requestedCourseTitle: String(matchingUnenrolled.title || ''),
        courses: [],
      }
    }
  }

  return {
    authenticated: true,
    enrolledOnlyNotice: !params.isAdmin,
    requestedCourseMatchedButNotEnrolled: false,
    courses: authorizedCourses.map(buildClassesMaterialStatus),
  }
}
