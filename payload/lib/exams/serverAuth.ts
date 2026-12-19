import type { NextRequest } from 'next/server'
import { getPayload, type Payload } from 'payload'
import config from '@payload-config'
import { getServerSession } from '@delmaredigital/payload-better-auth'

export interface ExamSessionContext {
  payload: Payload
  user: {
    id: string
    name: string
    email: string
    role: string
    isBanned?: boolean
  } | null
  isStaff: boolean
}

export async function getExamAuthContext(req: NextRequest): Promise<ExamSessionContext> {
  const payload = await getPayload({ config })
  const session = await getServerSession(payload, req.headers)
  const rawUser = session?.user as
    | { id?: string; name?: string; email?: string; role?: string; isBanned?: boolean }
    | undefined

  if (!rawUser?.id) {
    return { payload, user: null, isStaff: false }
  }

  const role = rawUser.role || 'user'
  return {
    payload,
    user: {
      id: String(rawUser.id),
      name: rawUser.name || 'শিক্ষার্থী',
      email: rawUser.email || '',
      role,
      isBanned: Boolean(rawUser.isBanned),
    },
    isStaff: role === 'admin' || role === 'teacher',
  }
}

export interface SanitizedQuestionForStudent {
  id: string
  type: 'mcq' | 'cq'
  subject: string
  chapterNumber: number
  chapterName?: string
  topic?: string
  boards: string[]
  year?: number | null
  rawSourceTags?: string
  stimulus?: string
  questionText: string
  options?: { a?: string; b?: string; c?: string; d?: string }
  cqParts?: Array<{ label: string; marks: number; text: string }>
  images: Array<{ url: string; caption?: string }>
}

/**
 * Strips correctOption, explanation, and modelAnswer before sending questions
 * to a student during an active exam attempt.
 */
export function sanitizeQuestionForStudent(q: any): SanitizedQuestionForStudent {
  return {
    id: String(q.id),
    type: q.type === 'cq' ? 'cq' : 'mcq',
    subject: String(q.subject || ''),
    chapterNumber: Number(q.chapterNumber || 0),
    chapterName: q.chapterName || '',
    topic: q.topic || '',
    boards: Array.isArray(q.boards) ? q.boards : [],
    year: q.year ? Number(q.year) : null,
    rawSourceTags: q.rawSourceTags || '',
    stimulus: q.stimulus || '',
    questionText: String(q.questionText || ''),
    options:
      q.type === 'mcq'
        ? {
            a: q.options?.a || '',
            b: q.options?.b || '',
            c: q.options?.c || '',
            d: q.options?.d || '',
          }
        : undefined,
    cqParts:
      q.type === 'cq' && Array.isArray(q.cqParts)
        ? q.cqParts.map((p: any) => ({
            label: String(p.label || ''),
            marks: Number(p.marks || 1),
            text: String(p.text || ''),
          }))
        : undefined,
    images: Array.isArray(q.images)
      ? q.images
          .filter((im: any) => im?.url)
          .map((im: any) => ({ url: String(im.url), caption: im.caption || '' }))
      : [],
  }
}

export async function isUserEnrolledPaid(payload: Payload, userId: string): Promise<boolean> {
  const res = await payload
    .find({
      collection: 'enrollments' as any,
      where: {
        and: [{ student: { equals: userId } }, { status: { equals: 'active' } }],
      },
      limit: 10,
      depth: 1,
      overrideAccess: true,
    })
    .catch(() => ({ docs: [] }))

  return (res.docs as any[]).some((enr) => {
    const course = typeof enr.course === 'object' && enr.course ? enr.course : null
    const order = typeof enr.order === 'object' && enr.order ? enr.order : null
    const price = Number(course?.priceInBDT ?? course?.priceInBdt ?? course?.price ?? 0)
    const paid = Number(order?.total ?? order?.amount ?? 0)
    return price > 0 || paid > 0
  })
}

export function extractQuestionObjects(examDoc: any): any[] {
  if (!Array.isArray(examDoc?.questions)) return []
  return examDoc.questions.filter((q: any) => q && typeof q === 'object' && q.id)
}
