import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { getPayload } from 'payload'
import config from '@payload-config'
import {
  extractLatestYear,
  parseBoardsFromSource,
} from '../payload/lib/exams/constants'

const DEFAULT_JSON = path.resolve('e:\\rag system\\SSC_Chemistry_Question_Bank_2026_Complete\\merged_ssc_chemistry_2026.json')
const IMG_BASE_DIR = path.resolve('e:\\rag system\\SSC_Chemistry_Question_Bank_2026_Complete')

const SUPABASE_URL = (process.env.RAG_SUPABASE_URL || '').replace(/\/+$/, '')
const SERVICE_KEY = process.env.EXAM_SUPABASE_SERVICE_KEY || ''

function mapOptionKey(raw?: string | null): 'a' | 'b' | 'c' | 'd' | null {
  if (!raw) return null
  const s = raw.trim().toLowerCase()
  if (s === 'a' || s === 'ক' || s === '(ক)' || s.startsWith('a.') || s.startsWith('ক')) return 'a'
  if (s === 'b' || s === 'খ' || s === '(খ)' || s.startsWith('b.') || s.startsWith('খ')) return 'b'
  if (s === 'c' || s === 'গ' || s === '(গ)' || s.startsWith('c.') || s.startsWith('গ')) return 'c'
  if (s === 'd' || s === 'ঘ' || s === '(ঘ)' || s.startsWith('d.') || s.startsWith('ঘ')) return 'd'
  return null
}

function extractOptions(opts: Record<string, string> | undefined) {
  if (!opts || typeof opts !== 'object') return undefined
  const out = { a: '', b: '', c: '', d: '' }
  for (const [k, v] of Object.entries(opts)) {
    const mapped = mapOptionKey(k)
    if (mapped && v) out[mapped] = String(v).trim()
  }
  if (!out.a && !out.b && !out.c && !out.d) return undefined
  return out
}

const uploadedImageCache = new Map<string, string>()

async function ensureExamImageUploaded(relPath: string): Promise<string | null> {
  const cleanRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '')
  if (!cleanRel) return null
  if (uploadedImageCache.has(cleanRel)) return uploadedImageCache.get(cleanRel)!

  const diskPath = path.join(IMG_BASE_DIR, cleanRel)
  if (!fs.existsSync(diskPath) || !SUPABASE_URL || !SERVICE_KEY) return null

  const objectPath = `chemistry/${cleanRel}`
  const encoded = objectPath
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/')
  const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/exam-images/${encoded}`

  const ext = path.extname(diskPath).toLowerCase()
  const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png'

  try {
    const body = fs.readFileSync(diskPath)
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/exam-images/${encoded}`, {
      method: 'POST',
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        'Content-Type': mime,
        'x-upsert': 'true',
        'cache-control': '31536000',
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(20000),
    })
    if (res.ok) {
      uploadedImageCache.set(cleanRel, publicUrl)
      return publicUrl
    }
  } catch {
    // Fallback to existing rag-images URL if transient network error
  }
  return null
}

async function main() {
  const jsonPath = process.argv[2] || DEFAULT_JSON
  if (!fs.existsSync(jsonPath)) {
    console.error(`JSON file not found: ${jsonPath}`)
    process.exit(1)
  }

  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
  const allQuestions: any[] = raw.questions || []
  console.log(`Loaded ${allQuestions.length} raw Chemistry questions from ${jsonPath}`)

  const payload = await getPayload({ config })

  // Fetch existing sourceKeys for O(1) idempotent skip
  const existingKeys = new Set<string>()
  for (let page = 1; ; page++) {
    const res = await payload.find({
      collection: 'exam-questions' as any,
      where: { subject: { equals: 'chemistry' } },
      page,
      limit: 200,
      depth: 0,
      overrideAccess: true,
    })
    for (const d of res.docs as any[]) {
      if (d.sourceKey) existingKeys.add(String(d.sourceKey))
    }
    if (!res.hasNextPage) break
  }
  console.log(`Already imported chemistry questions: ${existingKeys.size}`)

  let imported = 0
  let skipped = 0
  let ignored = 0

  for (const q of allQuestions) {
    const sourceKey = `chem:${q.id}`
    if (existingKeys.has(sourceKey)) {
      skipped++
      continue
    }

    const section = String(q.section_type || '').toLowerCase()
    const isMcq = section.includes('mcq')
    const isCq = !isMcq && (section.includes('cq_creative') || section.endsWith('_cq') || (Array.isArray(q.sub_questions) && q.sub_questions.length > 0))

    if (!isCq && !isMcq) {
      ignored++
      continue
    }

    const options = isMcq && !isCq ? extractOptions(q.options) : undefined
    const correctOption = isMcq && !isCq ? mapOptionKey(q.correct_answer) : null
    if (!isCq && (!options || !correctOption)) {
      ignored++
      continue
    }

    const boards = parseBoardsFromSource(q.raw_source_tags, q.institutions)
    const year = extractLatestYear(q.raw_source_tags, q.sessions)

    const metaImgs =
      Array.isArray(q.image_metadata) && q.image_metadata.length > 0
        ? q.image_metadata
        : (q.images || []).map((p: string) => ({ path: p, caption: '' }))

    const images: Array<{ url: string; caption: string }> = []
    for (const im of metaImgs) {
      if (!im?.path) continue
      const uploadedUrl = await ensureExamImageUploaded(im.path)
      if (uploadedUrl) {
        images.push({ url: uploadedUrl, caption: String(im.caption || '') })
      }
    }

    const stimulus = [q.uddipok, q.uddipok_table_md].filter(Boolean).join('\n\n').trim()
    const statementsText =
      Array.isArray(q.statements) && q.statements.length > 0 ? '\n' + q.statements.join('\n') : ''
    const questionText =
      (isCq
        ? String(q.question || stimulus || `সৃজনশীল প্রশ্ন (${q.chapter_name || 'রসায়ন'})`).trim()
        : `${String(q.question || '').trim()}${statementsText}`.trim()) || 'প্রশ্ন'

    const cqParts = isCq
      ? (q.sub_questions || []).map((sq: any) => ({
          label: String(sq.part || 'ক').trim(),
          marks: Math.max(1, Number(sq.marks || 1)),
          text: String(sq.question || '').trim() || 'উত্তর লেখো',
          modelAnswer: String(sq.solution || '').trim(),
        }))
      : []

    await payload.create({
      collection: 'exam-questions' as any,
      data: {
        type: isCq ? 'cq' : 'mcq',
        subject: 'chemistry',
        chapterNumber: Number(q.chapter_number || 0),
        chapterName: String(q.chapter_name || '').trim(),
        topic: String(q.topic_name || '').trim(),
        boards,
        year: year ?? undefined,
        rawSourceTags: String(q.raw_source_tags || '').trim(),
        stimulus: isCq ? stimulus : '',
        questionText,
        options,
        correctOption: correctOption || undefined,
        explanation: String(q.solution || '').trim(),
        cqParts,
        images,
        sourceKey,
      },
      overrideAccess: true,
    })

    imported++
    if (imported % 100 === 0) {
      console.log(`[Import] ${imported} chemistry questions imported (${uploadedImageCache.size} exam-images uploaded)...`)
    }
  }

  console.log(`=== Chemistry Import Done ===`)
  console.log(`Imported: ${imported} | Skipped (existing): ${skipped} | Ignored (non-MCQ/CQ): ${ignored} | Exam images uploaded: ${uploadedImageCache.size}`)
  process.exit(0)
}

main().catch((err) => {
  console.error('Import failed:', err)
  process.exit(1)
})
