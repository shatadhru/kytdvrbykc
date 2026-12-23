import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { EXAM_SUBJECT_MAP } from '@/lib/exams/constants'

export const dynamic = 'force-dynamic'

interface ChapterCatalogItem {
  chapterNumber: number
  chapterName: string
  mcqCount: number
  cqCount: number
}

interface SubjectCatalogItem {
  subject: string
  subjectName: string
  totalMcq: number
  totalCq: number
  chapters: ChapterCatalogItem[]
}

interface ClassCatalogItem {
  classLevel: string
  totalMcq: number
  totalCq: number
  subjects: SubjectCatalogItem[]
}

interface CatalogPayload {
  totalQuestions: number
  totalMcq: number
  totalCq: number
  classes: ClassCatalogItem[]
}

let cachedCatalog: CatalogPayload | null = null
let cachedAt = 0
const CACHE_TTL_MS = 5 * 60 * 1000

async function buildCatalog(): Promise<CatalogPayload> {
  const payload = await getPayload({ config })
  const db: any = (payload.db as any)?.connection?.db
  if (!db) {
    throw new Error('Database connection unavailable')
  }

  const rows: Array<{
    _id: {
      classLevel: string | null
      subject: string | null
      chapterNumber: number | null
    }
    subjectName: string | null
    chapterName: string | null
    mcqCount: number
    cqCount: number
  }> = await db
    .collection('exam-questions')
    .aggregate([
      {
        $group: {
          _id: {
            classLevel: { $ifNull: ['$classLevel', 'SSC'] },
            subject: '$subject',
            chapterNumber: '$chapterNumber',
          },
          subjectName: { $first: '$subjectName' },
          chapterName: { $first: '$chapterName' },
          mcqCount: {
            $sum: { $cond: [{ $eq: ['$type', 'mcq'] }, 1, 0] },
          },
          cqCount: {
            $sum: { $cond: [{ $eq: ['$type', 'cq'] }, 1, 0] },
          },
        },
      },
      {
        $sort: {
          '_id.classLevel': -1,
          '_id.subject': 1,
          '_id.chapterNumber': 1,
        },
      },
    ])
    .toArray()

  const classMap = new Map<string, Map<string, SubjectCatalogItem>>()
  let totalMcq = 0
  let totalCq = 0

  for (const r of rows) {
    const classLevel = String(r._id?.classLevel || 'SSC')
    const subject = String(r._id?.subject || '').trim()
    const chapterNumber = Number(r._id?.chapterNumber ?? 0)
    if (!subject) continue

    const mcqCount = Number(r.mcqCount || 0)
    const cqCount = Number(r.cqCount || 0)
    if (mcqCount === 0 && cqCount === 0) continue

    totalMcq += mcqCount
    totalCq += cqCount

    if (!classMap.has(classLevel)) classMap.set(classLevel, new Map())
    const subjMap = classMap.get(classLevel)!

    if (!subjMap.has(subject)) {
      const displayName =
        (r.subjectName && String(r.subjectName).trim()) ||
        EXAM_SUBJECT_MAP[subject] ||
        subject
      subjMap.set(subject, {
        subject,
        subjectName: displayName,
        totalMcq: 0,
        totalCq: 0,
        chapters: [],
      })
    }

    const subjEntry = subjMap.get(subject)!
    subjEntry.totalMcq += mcqCount
    subjEntry.totalCq += cqCount
    subjEntry.chapters.push({
      chapterNumber,
      chapterName:
        (r.chapterName && String(r.chapterName).trim()) ||
        `অধ্যায় ${chapterNumber}`,
      mcqCount,
      cqCount,
    })
  }

  const classOrder = ['SSC', 'HSC', 'General']
  const classes: ClassCatalogItem[] = [...classMap.entries()]
    .sort((a, b) => {
      const ia = classOrder.indexOf(a[0])
      const ib = classOrder.indexOf(b[0])
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
    })
    .map(([classLevel, subjMap]) => {
      const subjects = [...subjMap.values()]
        .map((s) => ({
          ...s,
          chapters: s.chapters.sort((a, b) => a.chapterNumber - b.chapterNumber),
        }))
        .sort((a, b) => b.totalMcq + b.totalCq - (a.totalMcq + a.totalCq))

      return {
        classLevel,
        totalMcq: subjects.reduce((acc, s) => acc + s.totalMcq, 0),
        totalCq: subjects.reduce((acc, s) => acc + s.totalCq, 0),
        subjects,
      }
    })

  return {
    totalQuestions: totalMcq + totalCq,
    totalMcq,
    totalCq,
    classes,
  }
}

export async function GET() {
  try {
    const now = Date.now()
    if (!cachedCatalog || now - cachedAt > CACHE_TTL_MS) {
      cachedCatalog = await buildCatalog()
      cachedAt = now
    }
    return NextResponse.json({
      success: true,
      ...cachedCatalog,
    })
  } catch (err: any) {
    console.error('GET /api/exams/v2/catalog error:', err)
    return NextResponse.json(
      { success: false, error: err?.message || 'প্রশ্নব্যাঙ্ক ক্যাটালগ লোড করা যায়নি।' },
      { status: 500 },
    )
  }
}
