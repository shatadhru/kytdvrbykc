export interface CategoryOption {
  id: string
  title: string
  slug: string
}

export interface FacultyOption {
  id: string
  name: string
  designation?: string
}

export interface CourseSummary {
  id: string
  title: string
  slug: string
  price: number
  status: 'published' | 'draft'
  thumbnail: string | null
  thumbnailUrl?: string
  introductoryVideo?: string
  categories: CategoryOption[]
  totalLessons: number
  totalSubjects: number
  createdAt?: string
  updatedAt?: string
}

export interface LessonItem {
  id: string
  lessonTitle: string
  moduleName?: string
  subjectName?: string
  subjectSlug?: string
  duration?: string
  order: number
  isFreePreview?: boolean
  youtubeVideoIdOrUrl?: string
  classSlide?: string | { id: string; url?: string; filename?: string } | null
  classSlideUrl?: string
  classNote?: string | { id: string; url?: string; filename?: string } | null
  classNoteUrl?: string
  questionBank?: string | { id: string; url?: string; filename?: string } | null
  questionBankUrl?: string
  quranVersePreset?: string
  customVerseSurah?: string
  customVerseArabic?: string
  customVerseBangla?: string
}

export interface CourseSubjectItem {
  id?: string
  subjectRef?: string | { id: string; name?: string; slug?: string } | null
  overrideSubjectLessons?: boolean
  subjectName: string
  subjectSlug: string
  description?: string
  lessons: LessonItem[]
}

export interface MasterSubjectItem {
  id: string
  name: string
  slug: string
  code?: string
  description?: string
  order: number
  iconId?: string | null
  iconUrl?: string | null
  lessons: LessonItem[]
  totalLessons: number
  linkedCoursesCount: number
  linkedCourses?: Array<{
    id: string
    title: string
    slug: string
    overrideSubjectLessons: boolean
  }>
  updatedAt?: string
}
