-- ============================================================================
-- Exam Storage Buckets + RAG Source-Type Filter Upgrade
-- Target DB: dsgardshkjghfjzgfzdh (Self-Hosted Supabase at supabase.delowarsir.io)
-- ============================================================================

-- 1. Public bucket for exam question diagrams/images (separate from rag-images)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exam-images',
  'exam-images',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "Public read exam-images" on storage.objects;
create policy "Public read exam-images"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'exam-images');

-- 2. Private bucket for student CQ answer-sheet uploads (service_role + signed URLs only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'answer-sheets',
  'answer-sheets',
  false,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

-- Explicitly ensure no public read policy exists on answer-sheets
drop policy if exists "Public read answer-sheets" on storage.objects;

-- 3. Upgrade match_rag_chunks to support optional filter_source_type ('textbook' | 'question_bank')
drop function if exists public.match_rag_chunks(text, vector(768), integer, text, integer);
drop function if exists public.match_rag_chunks(text, vector(768), integer, text, integer, text);

create or replace function public.match_rag_chunks(
  query_text text,
  query_embedding vector(768),
  match_count integer default 6,
  filter_subject text default null,
  filter_chapter integer default null,
  filter_source_type text default null
)
returns table (
  id bigint,
  chunk_key text,
  subject text,
  chapter_number integer,
  chapter_name text,
  section_type text,
  topic text,
  page_number text,
  source_file text,
  content text,
  images jsonb,
  metadata jsonb,
  similarity double precision,
  rrf_score double precision
)
language sql
stable
as $$
  with sem as (
    select
      rc.id,
      1 - (rc.embedding <=> query_embedding) as sim,
      row_number() over (order by rc.embedding <=> query_embedding) as rank_ix
    from public.rag_chunks rc
    where rc.embedding is not null
      and (filter_subject is null or rc.subject = filter_subject)
      and (filter_chapter is null or rc.chapter_number = filter_chapter)
      and (filter_source_type is null or coalesce(rc.metadata->>'source_type', 'question_bank') = filter_source_type)
    order by rc.embedding <=> query_embedding
    limit 40
  ),
  kw as (
    select
      rc.id,
      ts_rank_cd(rc.fts, websearch_to_tsquery('simple', query_text)) as rank_score,
      row_number() over (order by ts_rank_cd(rc.fts, websearch_to_tsquery('simple', query_text)) desc) as rank_ix
    from public.rag_chunks rc
    where query_text is not null
      and btrim(query_text) <> ''
      and rc.fts @@ websearch_to_tsquery('simple', query_text)
      and (filter_subject is null or rc.subject = filter_subject)
      and (filter_chapter is null or rc.chapter_number = filter_chapter)
      and (filter_source_type is null or coalesce(rc.metadata->>'source_type', 'question_bank') = filter_source_type)
    limit 40
  ),
  combined as (
    select
      coalesce(sem.id, kw.id) as id,
      coalesce(sem.sim, 0)::double precision as similarity,
      (
        coalesce(1.2 / (50.0 + sem.rank_ix), 0.0) +
        coalesce(0.8 / (50.0 + kw.rank_ix), 0.0)
      )::double precision as rrf_score
    from sem
    full outer join kw on sem.id = kw.id
  )
  select
    rc.id,
    rc.chunk_key,
    rc.subject,
    rc.chapter_number,
    rc.chapter_name,
    rc.section_type,
    rc.topic,
    rc.page_number,
    rc.source_file,
    rc.content,
    rc.images,
    rc.metadata,
    combined.similarity,
    combined.rrf_score
  from combined
  join public.rag_chunks rc on rc.id = combined.id
  order by combined.rrf_score desc
  limit greatest(1, least(match_count, 30));
$$;

grant execute on function public.match_rag_chunks(text, vector(768), integer, text, integer, text) to anon, authenticated;

notify pgrst, 'reload schema';
