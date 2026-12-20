export interface RagImageRef {
  url: string
  caption?: string
  labels?: string
  is_decorative?: boolean
}

export interface RagChunk {
  id?: number
  chunk_key: string
  subject: string
  chapter_number: number
  chapter_name: string
  section_type?: string | null
  topic?: string | null
  page_number?: string | null
  source_file: string
  content: string
  images?: RagImageRef[]
  metadata?: Record<string, unknown>
  similarity?: number
  rrf_score?: number
}

export interface RagSubjectCatalog {
  key: string
  label: string
  chapters: Array<{ number: number; name: string; count: number }>
}

export const RAG_SUBJECT_LABELS: Record<string, string> = {
  physics: 'পদার্থবিজ্ঞান (Physics)',
  chemistry: 'রসায়ন (Chemistry)',
  math: 'গণিত (General Math)',
  higher_math: 'উচ্চতর গণিত (Higher Math)',
  biology: 'জীববিজ্ঞান (Biology)',
  bgs: 'বাংলাদেশ ও বিশ্বপরিচয় (BGS)',
  ict: 'তথ্য ও যোগাযোগ প্রযুক্তি (ICT)',
  bangla_sahitya: 'বাংলা সাহিত্য (Bangla Sahitya)',
}

const FALLBACK_CHAPTERS: Record<string, Array<{ number: number; name: string }>> = {
  physics: [
    { number: 1, name: 'ভৌত রাশি এবং পরিমাপ' },
    { number: 2, name: 'গতি' },
    { number: 3, name: 'বল' },
    { number: 4, name: 'কাজ, ক্ষমতা ও শক্তি' },
    { number: 5, name: 'পদার্থের অবস্থা ও চাপ' },
    { number: 6, name: 'বস্তুর ওপর তাপের প্রভাব' },
    { number: 7, name: 'তরঙ্গ ও শব্দ' },
    { number: 8, name: 'আলোর প্রতিফলন' },
    { number: 9, name: 'আলোর প্রতিসরণ' },
    { number: 10, name: 'স্থির বিদ্যুৎ' },
    { number: 11, name: 'চল বিদ্যুৎ' },
    { number: 12, name: 'বিদ্যুতের চৌম্বক ক্রিয়া' },
    { number: 13, name: 'আধুনিক পদার্থবিজ্ঞান ও ইলেকট্রনিক্স' },
    { number: 14, name: 'জীবন বাঁচাতে পদার্থবিজ্ঞান' },
  ],
  chemistry: [
    { number: 1, name: 'রসায়নের ধারণা' },
    { number: 2, name: 'পদার্থের অবস্থা' },
    { number: 3, name: 'পদার্থের গঠন' },
    { number: 4, name: 'পর্যায় সারণি' },
    { number: 5, name: 'রাসায়নিক বন্ধন' },
    { number: 6, name: 'মোলের ধারণা ও রাসায়নিক গণনা' },
    { number: 7, name: 'রাসায়নিক বিক্রিয়া' },
    { number: 8, name: 'রসায়ন ও শক্তি' },
    { number: 9, name: 'এসিড-ক্ষারক সমতা' },
    { number: 10, name: 'খনিজ সম্পদ: ধাতু-অধাতু' },
    { number: 11, name: 'খনিজ সম্পদ: জীবাশ্ম' },
    { number: 12, name: 'আমাদের জীবনে রসায়ন' },
  ],
  math: Array.from({ length: 17 }, (_, i) => ({ number: i + 1, name: `অধ্যায় ${i + 1}` })),
  higher_math: Array.from({ length: 14 }, (_, i) => ({ number: i + 1, name: `অধ্যায় ${i + 1}` })),
  biology: Array.from({ length: 14 }, (_, i) => ({ number: i + 1, name: `অধ্যায় ${i + 1}` })),
  bgs: Array.from({ length: 16 }, (_, i) => ({ number: i + 1, name: `অধ্যায় ${i + 1}` })),
  ict: [
    { number: 1, name: 'তথ্য ও যোগাযোগ প্রযুক্তি এবং আমাদের বাংলাদেশ' },
    { number: 2, name: 'কম্পিউটার ও কম্পিউটার ব্যবহারকারীর নিরাপত্তা' },
    { number: 3, name: 'আমার শিক্ষায় ইন্টারনেট' },
    { number: 4, name: 'আমার লেখালেখি ও হিসাব' },
    { number: 5, name: 'মাল্টিমিডিয়া ও গ্রাফিক্স' },
    { number: 6, name: 'ডেটাবেজ ও এর ব্যবহার' },
  ],
  bangla_sahitya: Array.from({ length: 15 }, (_, i) => ({ number: i + 1, name: `অধ্যায় ${i + 1}` })),
}

function buildFallbackCatalog(): RagSubjectCatalog[] {
  return Object.entries(RAG_SUBJECT_LABELS).map(([key, label]) => ({
    key,
    label,
    chapters: (FALLBACK_CHAPTERS[key] || [{ number: 1, name: 'অধ্যায় ১' }]).map((c) => ({
      ...c,
      count: 0,
    })),
  }))
}

const EMBEDDING_DIMS = 768
let statsCache: { data: RagSubjectCatalog[]; fetchedAt: number } | null = null
let geminiKeyCursor = 0

function getRagConfig() {
  const url = (process.env.RAG_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '')
  const key = process.env.RAG_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  return { url, key }
}

function getGeminiKeys(): string[] {
  const raw: string[] = []
  if (process.env.GEMINI_API_KEYS) {
    for (const k of process.env.GEMINI_API_KEYS.split(',')) {
      if (k.trim().length > 10) raw.push(k.trim())
    }
  }
  if (process.env.GEMINI_API_KEY?.trim()) raw.push(process.env.GEMINI_API_KEY.trim())
  if (process.env.GOOGLE_API_KEY?.trim()) raw.push(process.env.GOOGLE_API_KEY.trim())
  return Array.from(new Set(raw))
}

export async function getRagCatalog(forceRefresh = false): Promise<RagSubjectCatalog[]> {
  if (!forceRefresh && statsCache && Date.now() - statsCache.fetchedAt < 10 * 60 * 1000) {
    return statsCache.data
  }
  const { url, key } = getRagConfig()
  if (!url || !key) return buildFallbackCatalog()

  try {
    const res = await fetch(`${url}/rest/v1/rpc/get_rag_stats`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return statsCache?.data || buildFallbackCatalog()
    const rows = (await res.json()) as Array<{
      subject: string
      chapter_number: number
      chapter_name: string
      chunk_count: number
    }>

    const bySubject = new Map<string, Map<number, { number: number; name: string; count: number }>>()
    for (const r of rows) {
      if (!bySubject.has(r.subject)) bySubject.set(r.subject, new Map())
      const chMap = bySubject.get(r.subject)!
      const chNum = Number(r.chapter_number || 0)
      const existing = chMap.get(chNum)
      if (existing) {
        existing.count += Number(r.chunk_count || 0)
      } else {
        chMap.set(chNum, {
          number: chNum,
          name: r.chapter_name || `অধ্যায় ${chNum}`,
          count: Number(r.chunk_count || 0),
        })
      }
    }

    // Include ALL subjects in RAG_SUBJECT_LABELS (plus any extra from Supabase) so ICT, BGS, Biology, etc. are always available
    const allKeys = Array.from(new Set([...Object.keys(RAG_SUBJECT_LABELS), ...bySubject.keys()]))
    const catalog: RagSubjectCatalog[] = allKeys.map((k) => {
      const dbChapters = bySubject.has(k)
        ? Array.from(bySubject.get(k)!.values()).sort((a, b) => a.number - b.number)
        : []
      const chapters =
        dbChapters.length > 0
          ? dbChapters
          : (FALLBACK_CHAPTERS[k] || [{ number: 1, name: 'অধ্যায় ১' }]).map((c) => ({ ...c, count: 0 }))
      return {
        key: k,
        label: RAG_SUBJECT_LABELS[k] || k,
        chapters,
      }
    })

    statsCache = { data: catalog, fetchedAt: Date.now() }
    return catalog
  } catch (err) {
    console.warn('[RAG] getRagCatalog failed:', err instanceof Error ? err.message : err)
    return statsCache?.data || buildFallbackCatalog()
  }
}

export async function embedRagQuery(text: string): Promise<number[] | null> {
  const keys = getGeminiKeys()
  if (keys.length === 0) return null
  const trimmed = text.trim().slice(0, 2200)
  if (!trimmed) return null

  const start = geminiKeyCursor % keys.length
  geminiKeyCursor = (geminiKeyCursor + 1) % keys.length

  for (let i = 0; i < Math.min(keys.length, 3); i++) {
    const apiKey = keys[(start + i) % keys.length]
    try {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            model: 'models/gemini-embedding-001',
            content: { parts: [{ text: trimmed }] },
            outputDimensionality: EMBEDDING_DIMS,
          }),
          signal: AbortSignal.timeout(7000),
        },
      )
      if (!res.ok) continue
      const data = (await res.json()) as { embedding?: { values?: number[] } }
      if (Array.isArray(data?.embedding?.values) && data.embedding.values.length === EMBEDDING_DIMS) {
        return data.embedding.values
      }
    } catch {
      continue
    }
  }
  return null
}

async function querySupabaseRag(params: {
  query: string
  embedding: number[] | null
  subject?: string | null
  chapter?: number | null
  sourceType?: 'textbook' | 'question_bank' | null
  matchCount?: number
}): Promise<RagChunk[]> {
  const { url, key } = getRagConfig()
  if (!url || !key) return []

  const filterSubject = params.subject && params.subject !== 'all' ? params.subject : null
  const filterChapter =
    params.chapter !== null && params.chapter !== undefined && !Number.isNaN(Number(params.chapter))
      ? Number(params.chapter)
      : null
  const matchCount = Math.min(Math.max(params.matchCount ?? 4, 1), 10)

  if (params.embedding) {
    try {
      const res = await fetch(`${url}/rest/v1/rpc/match_rag_chunks`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query_text: params.query,
          query_embedding: `[${params.embedding.join(',')}]`,
          match_count: matchCount,
          filter_subject: filterSubject,
          filter_chapter: filterChapter,
          filter_source_type: params.sourceType || null,
        }),
        signal: AbortSignal.timeout(9000),
      })
      if (res.ok) {
        const data = (await res.json()) as RagChunk[]
        if (Array.isArray(data)) return data
      }
    } catch (err) {
      console.warn('[RAG] match_rag_chunks error:', err instanceof Error ? err.message : err)
    }
  }

  // Fallback: Postgres FTS query via PostgREST
  try {
    const qs = new URLSearchParams({
      select: 'id,chunk_key,subject,chapter_number,chapter_name,section_type,topic,page_number,source_file,content,images,metadata',
      limit: String(matchCount),
    })
    if (filterSubject) qs.set('subject', `eq.${filterSubject}`)
    if (filterChapter !== null) qs.set('chapter_number', `eq.${filterChapter}`)
    if (params.sourceType) qs.set('metadata->>source_type', `eq.${params.sourceType}`)
    const cleanQ = params.query.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim()
    if (cleanQ) qs.set('fts', `wfts(simple).${cleanQ}`)

    const res = await fetch(`${url}/rest/v1/rag_chunks?${qs.toString()}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(7000),
    })
    if (res.ok) {
      const data = (await res.json()) as RagChunk[]
      if (Array.isArray(data)) return data
    }
  } catch {
    // Ignore fallback failure
  }
  return []
}

export async function retrieveTextbook(
  query: string,
  opts: { subject?: string | null; chapter?: number | null; matchCount?: number; embedding?: number[] | null } = {},
): Promise<RagChunk[]> {
  const embedding = opts.embedding !== undefined ? opts.embedding : await embedRagQuery(query)
  return querySupabaseRag({
    query,
    embedding,
    subject: opts.subject,
    chapter: opts.chapter,
    sourceType: 'textbook',
    matchCount: opts.matchCount ?? 4,
  })
}

export async function retrieveQuestionBank(
  query: string,
  opts: { subject?: string | null; chapter?: number | null; matchCount?: number; embedding?: number[] | null } = {},
): Promise<RagChunk[]> {
  const embedding = opts.embedding !== undefined ? opts.embedding : await embedRagQuery(query)
  return querySupabaseRag({
    query,
    embedding,
    subject: opts.subject,
    chapter: opts.chapter,
    sourceType: 'question_bank',
    matchCount: opts.matchCount ?? 4,
  })
}

export function buildRagContextBlock(
  textbookChunks: RagChunk[],
  qbankChunks: RagChunk[],
): { contextText: string; images: RagImageRef[] } {
  const all = [...textbookChunks, ...qbankChunks]
  if (all.length === 0) return { contextText: '', images: [] }

  const seenUrls = new Set<string>()
  const images: RagImageRef[] = []
  for (const ch of all) {
    for (const im of ch.images || []) {
      if (!im?.url || im.is_decorative || seenUrls.has(im.url)) continue
      seenUrls.add(im.url)
      images.push({
        url: im.url,
        caption: im.caption || `চিত্র (${ch.chapter_name})`,
        labels: im.labels || '',
      })
      if (images.length >= 5) break
    }
    if (images.length >= 5) break
  }

  const formatChunk = (ch: RagChunk, tag: string, idx: number) => {
    const subjLabel = RAG_SUBJECT_LABELS[ch.subject] || ch.subject
    const page = ch.page_number ? ` | পৃষ্ঠা ${ch.page_number}` : ''
    const topic = ch.topic ? ` | ${ch.topic}` : ''
    const snippet = (ch.content || '').slice(0, 1400)
    return `--- [${tag} #${idx + 1}] ${subjLabel} | ${ch.chapter_name}${topic}${page} ---\n${snippet}`
  }

  const sections: string[] = []
  if (textbookChunks.length > 0) {
    sections.push(
      '### রিট্রিভ করা মূল পাঠ্যবই (NCTB Textbook):\n' +
        textbookChunks.map((c, i) => formatChunk(c, 'পাঠ্যবই', i)).join('\n\n'),
    )
  }
  if (qbankChunks.length > 0) {
    sections.push(
      '### রিট্রিভ করা বোর্ড প্রশ্নব্যাংক (CQ / MCQ):\n' +
        qbankChunks.map((c, i) => formatChunk(c, 'প্রশ্নব্যাংক', i)).join('\n\n'),
    )
  }
  if (images.length > 0) {
    sections.push(
      '### Available Diagrams (প্রাসঙ্গিক হলে হুবহু নিচের URL ব্যবহার করো):\n' +
        images
          .map(
            (im, i) =>
              `${i + 1}. ![${im.caption}](${im.url})${im.labels ? ` — ${im.labels}` : ''}`,
          )
          .join('\n'),
    )
  }

  return { contextText: sections.join('\n\n'), images }
}
