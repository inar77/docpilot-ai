-- Run on a separate Supabase project. No dependency on NAVIG.
create schema if not exists extensions;
create extension if not exists vector with schema extensions;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 100),
  retention_days integer not null default 90 check (retention_days between 30 and 365),
  created_at timestamptz not null default now()
);
create table public.memberships (
  organization_id uuid not null references public.organizations on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('admin', 'member')),
  primary key (organization_id, user_id)
);
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  created_by uuid references auth.users on delete set null,
  name text not null check (length(name) between 1 and 200),
  kind text not null check (kind in ('pdf', 'docx')),
  storage_path text not null unique,
  bytes bigint not null check (bytes between 1 and 10485760),
  status text not null default 'uploading' check (status in ('uploading','queued','indexing','ready','error','deleting')),
  family text not null check (length(family) between 1 and 150),
  revision text not null default '1.0' check (length(revision) between 1 and 50),
  effective_date date,
  is_current boolean not null default true,
  page_count integer,
  chunk_count integer not null default 0,
  attempts integer not null default 0,
  lease_token uuid,
  claimed_at timestamptz,
  error_message text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (id, organization_id)
);
create index documents_org on public.documents(organization_id);
create table public.chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  organization_id uuid not null,
  ordinal integer not null,
  page integer check (page > 0),
  locator text not null,
  content text not null check (length(content) between 1 and 2400),
  embedding extensions.vector(1536) not null,
  foreign key (document_id, organization_id) references public.documents(id, organization_id) on delete cascade,
  unique (document_id, ordinal)
);
create index chunks_org on public.chunks(organization_id);
-- Exact vector search is deliberate at the MVP limit of 100 documents/organization.
create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  actor_id uuid references auth.users on delete set null,
  action text not null,
  resource_id uuid,
  created_at timestamptz not null default now()
);
create index audit_org_time on public.audit_events(organization_id, created_at desc);
create table public.rate_limits (
  key text primary key, count integer not null, expires_at timestamptz not null
);

create function public.is_member(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where organization_id = org and user_id = auth.uid());
$$;
create function public.is_admin(org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships where organization_id = org and user_id = auth.uid() and role = 'admin');
$$;

alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.documents enable row level security;
alter table public.chunks enable row level security;
alter table public.audit_events enable row level security;
alter table public.rate_limits enable row level security;
create policy org_read on public.organizations for select to authenticated using (public.is_member(id));
create policy membership_read on public.memberships for select to authenticated using (user_id = auth.uid() or public.is_admin(organization_id));
create policy document_read on public.documents for select to authenticated using (public.is_member(organization_id));
create policy chunk_read on public.chunks for select to authenticated using (
  public.is_member(organization_id) and exists (
    select 1 from public.documents d where d.id = document_id and d.organization_id = chunks.organization_id
    and d.status = 'ready' and d.expires_at > now()
  )
);
create policy audit_read on public.audit_events for select to authenticated using (public.is_admin(organization_id));

-- No browser writes, including direct REST calls. Mutations use narrowly scoped RPCs
-- or server/worker credentials after validated authentication and role checks.
revoke all on public.organizations, public.memberships, public.documents, public.chunks, public.audit_events, public.rate_limits from anon, authenticated;
grant select on public.organizations, public.memberships, public.documents, public.chunks, public.audit_events to authenticated;
grant all on public.organizations, public.memberships, public.documents, public.chunks, public.audit_events, public.rate_limits to service_role;

create function public.create_organization(org_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'Unauthorized'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  if (select count(*) from public.memberships where user_id = auth.uid() and role = 'admin') >= 3 then
    raise exception 'Organization limit reached';
  end if;
  insert into public.organizations(name) values (trim(org_name)) returning id into new_id;
  insert into public.memberships values (new_id, auth.uid(), 'admin');
  insert into public.audit_events(organization_id, actor_id, action, resource_id) values (new_id, auth.uid(), 'organization.created', new_id);
  return new_id;
end;
$$;

-- Counters are atomic and survive restarts. This helper is not client callable.
create function public.increment_limit(counter_key text, maximum integer, expiry timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.rate_limits as r values(counter_key, 1, expiry)
  on conflict (key) do update set count = r.count + 1 returning count into n;
  if n > maximum then raise exception 'Rate limit exceeded' using errcode = 'P0001'; end if;
end;
$$;
create function public.consume_query_limit(org uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(org) then raise exception 'Forbidden'; end if;
  perform public.increment_limit('query:user:' || auth.uid() || ':' || date_trunc('hour',now()), 60, date_trunc('hour',now()) + interval '1 hour');
  perform public.increment_limit('query:org:' || org || ':' || date_trunc('day',now()), 1000, date_trunc('day',now()) + interval '1 day');
end;
$$;
create function public.reserve_document(org uuid, filename text, filekind text, filesize bigint, doc_family text, doc_revision text, doc_date date)
returns public.documents language plpgsql security definer set search_path = '' as $$
declare doc public.documents; retention integer; new_id uuid := gen_random_uuid();
begin
  if not public.is_admin(org) then raise exception 'Forbidden'; end if;
  select retention_days into retention from public.organizations where id = org for update;
  perform public.increment_limit('upload:' || org || ':' || date_trunc('hour',now()), 30, date_trunc('hour',now()) + interval '1 hour');
  if (select count(*) from public.documents where organization_id = org) >= 100
    or (select coalesce(sum(bytes),0) from public.documents where organization_id = org) + filesize > 262144000 then
    raise exception 'Document quota exceeded';
  end if;
  insert into public.documents(id, organization_id, created_by, name, kind, storage_path, bytes, family, revision, effective_date, expires_at)
  values (new_id, org, auth.uid(), filename, filekind, org || '/' || new_id || '.' || filekind, filesize, doc_family, doc_revision, doc_date, now() + make_interval(days => retention))
  returning * into doc;
  insert into public.audit_events(organization_id, actor_id, action, resource_id) values (org, auth.uid(), 'document.upload_started', new_id);
  return doc;
end;
$$;

create function public.match_chunks(org uuid, query_embedding extensions.vector(1536), include_archived boolean default false)
returns table (id uuid, document_id uuid, name text, page integer, locator text, content text, revision text, effective_date date, is_current boolean, similarity double precision)
language sql stable security invoker set search_path = '', extensions as $$
  select c.id, d.id, d.name, c.page, c.locator, c.content, d.revision, d.effective_date, d.is_current,
         1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c join public.documents d on d.id = c.document_id and d.organization_id = c.organization_id
  where c.organization_id = org and public.is_member(org) and d.status = 'ready' and d.expires_at > now()
    and (d.effective_date is null or d.effective_date <= current_date)
    and (d.is_current or include_archived) and 1 - (c.embedding <=> query_embedding) > 0.25
  order by c.embedding <=> query_embedding limit 10;
$$;

create function public.claim_document() returns setof public.documents
language plpgsql security definer set search_path = '' as $$
begin
  return query
  update public.documents set status = 'indexing', claimed_at = now(), lease_token = gen_random_uuid(), attempts = attempts + 1, error_message = null
  where id = (select id from public.documents where
    (status = 'queued' or (status = 'indexing' and claimed_at < now() - interval '10 minutes'))
    and attempts < 3 and expires_at > now() order by created_at for update skip locked limit 1)
  returning *;
end;
$$;
create function public.complete_index(doc_id uuid, token uuid, pages integer, parts jsonb) returns boolean
language plpgsql security definer set search_path = '', extensions as $$
declare doc public.documents;
begin
  select * into doc from public.documents where id = doc_id and lease_token = token and status = 'indexing' and expires_at > now() for update;
  if not found then return false; end if;
  if jsonb_array_length(parts) not between 1 and 1000 then raise exception 'Invalid chunk count'; end if;
  delete from public.chunks where document_id = doc_id;
  insert into public.chunks(document_id, organization_id, ordinal, page, locator, content, embedding)
  select doc_id, doc.organization_id, (p->>'ordinal')::integer, (p->>'page')::integer, p->>'locator', p->>'content', (p->>'embedding')::extensions.vector
  from jsonb_array_elements(parts) p;
  update public.documents set status = 'ready', page_count = pages, chunk_count = jsonb_array_length(parts), lease_token = null where id = doc_id;
  insert into public.audit_events(organization_id, action, resource_id) values (doc.organization_id, 'document.indexed', doc_id);
  return true;
end;
$$;
create function public.maintenance() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_events(organization_id, action, resource_id)
    select organization_id, 'document.retention_expired', id from public.documents where expires_at <= now() and status <> 'deleting';
  update public.documents set status = 'deleting', lease_token = null where expires_at <= now() or (status = 'uploading' and created_at < now() - interval '15 minutes');
  update public.documents set status = 'error', lease_token = null, error_message = 'Przekroczono czas indeksowania. Prześlij plik ponownie.'
    where status = 'indexing' and attempts >= 3 and claimed_at < now() - interval '10 minutes';
  delete from public.rate_limits where expires_at < now() - interval '1 day';
  delete from public.audit_events where created_at < now() - interval '90 days';
end;
$$;

revoke all on function public.is_member(uuid), public.is_admin(uuid), public.create_organization(text), public.increment_limit(text,integer,timestamptz), public.consume_query_limit(uuid), public.reserve_document(uuid,text,text,bigint,text,text,date), public.match_chunks(uuid,extensions.vector,boolean), public.claim_document(), public.complete_index(uuid,uuid,integer,jsonb), public.maintenance() from public, anon, authenticated;
grant execute on function public.is_member(uuid), public.is_admin(uuid), public.create_organization(text), public.consume_query_limit(uuid), public.reserve_document(uuid,text,text,bigint,text,text,date), public.match_chunks(uuid,extensions.vector,boolean) to authenticated;
grant execute on function public.claim_document(), public.complete_index(uuid,uuid,integer,jsonb), public.maintenance() to service_role;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy private_documents_read on storage.objects for select to authenticated using (
  bucket_id = 'documents' and exists (
    select 1 from public.documents d where d.storage_path = storage.objects.name and public.is_member(d.organization_id)
      and d.status not in ('deleting','uploading') and d.expires_at > now()
  )
);
-- Storage insert/update/delete intentionally have no authenticated policy.
