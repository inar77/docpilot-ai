-- Keyword search in document text, next to vector search.
-- Codes such as F0012, P1120 or 6SL3210-1PE21-8UL0 are often lost by semantic search: their embeddings sit
-- close to F0021 or P1121. The app finds candidates here by index and ranks them with src/lib/keyword-search.ts,
-- the same engine the demo runs in the browser. Run after 202610230001_docpilot.sql.
create extension if not exists unaccent with schema extensions;

-- Same normalisation as fold() + tokenize() in src/lib/keyword-search.ts: no diacritics, lowercase, every run of
-- other characters becomes one space. ACC/DEC, P1120.1 or X1:3 then reach the text parser as plain words and
-- numbers instead of the "file" and "float" tokens the default parser would make of them.
create function public.docpilot_fold(value text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select pg_catalog.regexp_replace(pg_catalog.lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(value, ''))), '[^a-z0-9]+', ' ', 'g')
$$;

-- Canonical codes for exact lookups: F0012 → f12 (leading zeros do not matter, as in the app) and, for codes with
-- one number, also #<number>, so that the question "parametr 1120" finds P1120.
create function public.docpilot_code_keys(value text) returns text[]
language sql immutable parallel safe set search_path = '' as $$
  select coalesce(pg_catalog.array_agg(distinct key), '{}')
  from (select token from pg_catalog.regexp_split_to_table(public.docpilot_fold(value), ' ') as token where token ~ '[0-9]') tokens
  cross join lateral (
    select pg_catalog.regexp_replace(token, '(^|[a-z])0+(?=[0-9])', '\1', 'g') as key
    union all
    select '#' || pg_catalog.regexp_replace(pg_catalog.substring(token, '[0-9]+'), '^0+(?=[0-9])', '')
    where token ~ '[a-z]' and token ~ '^[a-z]*[0-9]+[a-z]*$'
  ) keys
$$;

-- Existing chunks are filled in when the columns are added; the worker's inserts fill them automatically.
alter table public.chunks
  add column search_tsv tsvector generated always as (pg_catalog.to_tsvector('simple'::regconfig, public.docpilot_fold(content))) stored,
  add column search_keys text[] generated always as (public.docpilot_code_keys(content)) stored;
create index chunks_search_tsv on public.chunks using gin (search_tsv);
create index chunks_search_keys on public.chunks using gin (search_keys);

-- Candidates for keyword ranking: chunks that hold any word of the query (ts_query, prefixes included) or any of its
-- codes (code_keys). Same access rules as match_chunks: SECURITY INVOKER, so RLS applies, plus an explicit
-- membership check. Chunks with a code from the question come first when the cap cuts the list.
create function public.keyword_chunks(org uuid, ts_query text, code_keys text[], include_archived boolean default false, max_rows integer default 200)
returns table (id uuid, document_id uuid, name text, page integer, locator text, content text, revision text, effective_date date, is_current boolean)
language sql stable security invoker set search_path = '' as $$
  select c.id, d.id, d.name, c.page, c.locator, c.content, d.revision, d.effective_date, d.is_current
  from public.chunks c join public.documents d on d.id = c.document_id and d.organization_id = c.organization_id
  where c.organization_id = org and public.is_member(org) and d.status = 'ready' and d.expires_at > now()
    and (d.effective_date is null or d.effective_date <= current_date)
    and (d.is_current or include_archived)
    and pg_catalog.length(coalesce(ts_query, '')) <= 4000 and coalesce(pg_catalog.cardinality(code_keys), 0) <= 64
    and (c.search_tsv @@ pg_catalog.to_tsquery('simple'::regconfig, nullif(ts_query, '')) or c.search_keys && coalesce(code_keys, '{}'))
  order by c.search_keys && coalesce(code_keys, '{}') desc,
    coalesce(pg_catalog.ts_rank(c.search_tsv, pg_catalog.to_tsquery('simple'::regconfig, nullif(ts_query, ''))), 0) desc,
    d.id, c.ordinal
  limit least(greatest(coalesce(max_rows, 200), 1), 500);
$$;

-- Library search runs while typing: its own, higher limit, separate from the AI question limit.
create function public.consume_search_limit(org uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(org) then raise exception 'Forbidden'; end if;
  perform public.increment_limit('search:user:' || auth.uid() || ':' || date_trunc('hour',now()), 600, date_trunc('hour',now()) + interval '1 hour');
  perform public.increment_limit('search:org:' || org || ':' || date_trunc('day',now()), 20000, date_trunc('day',now()) + interval '1 day');
end;
$$;

revoke all on function public.keyword_chunks(uuid,text,text[],boolean,integer), public.consume_search_limit(uuid) from public, anon, authenticated;
grant execute on function public.keyword_chunks(uuid,text,text[],boolean,integer), public.consume_search_limit(uuid) to authenticated;
