-- ---------------------------------------------------------------------------
-- Better search (stage 3 of 5): search by meaning.
--
-- Part 1: store a meaning fingerprint (an OpenAI "embedding") for every
-- published agency, so a search like "people to staff a hospital ward" can
-- find nursing agencies even when no word matches.
--
--   * private.agency_embeddings holds one 512-number fingerprint per agency,
--     made by OpenAI text-embedding-3-small from the agency's name, place,
--     specialisms, introduction and description.
--   * public.agencies_to_embed lists the agencies with no fingerprint, or
--     whose text has changed since it was made. Triggers mark a fingerprint
--     out of date (source_hash 'stale') when the agency's name, place,
--     introduction, description or specialisms change.
--   * public.save_agency_embeddings stores a batch of new fingerprints.
--
-- The site's job /api/cron/embed-agencies calls OpenAI (the key is in
-- Vercel, never in the database) and uses these two functions. Both are for
-- the secret key (service_role) only.
-- ---------------------------------------------------------------------------

create extension if not exists vector with schema extensions;

create table private.agency_embeddings (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  embedding extensions.vector(512) not null,
  -- md5 of the text the fingerprint was made from, or 'stale' once that
  -- text has changed (the old fingerprint is used until a new one is made).
  source_hash text not null,
  updated_at timestamptz not null default now()
);

comment on table private.agency_embeddings is
  'Meaning fingerprint (OpenAI text-embedding-3-small, 512 numbers) of each agency''s text, for search by meaning. Kept by /api/cron/embed-agencies.';

-- Nearest fingerprints first (cosine distance).
create index agency_embeddings_embedding_idx
  on private.agency_embeddings
  using hnsw (embedding extensions.vector_cosine_ops);

-- The text a fingerprint is made from, at most 3000 characters.
create function private.agency_embedding_source(agency public.agencies)
returns text
language sql
stable
set search_path = ''
as $$
  select left(concat_ws(e'\n',
    agency.name,
    'Recruitment agency in ' || concat_ws(', ', ci.name, r.name, co.name) || '.',
    (select 'Specialisms: ' || string_agg(sp.name, ', ' order by sp.sort_order) || '.'
       from public.agency_specialisms x
       join public.specialisms sp on sp.id = x.specialism_id
      where x.agency_id = agency.id),
    nullif(trim(agency.introduction), ''),
    nullif(trim(agency.description), '')
  ), 3000)
  from public.countries co
  left join public.cities ci on ci.id = agency.city_id
  left join public.regions r on r.id = ci.region_id
  where co.id = agency.country_id
$$;

create function public.agencies_to_embed(max_rows integer default 200)
returns table (agency_id uuid, source text, source_hash text)
language sql
stable
security definer
set search_path = ''
as $$
  select w.id, w.source, md5(w.source)
  from (
    select a.id, private.agency_embedding_source(a) as source
    from (
      -- No fingerprint yet first, then the ones marked out of date.
      select a.id
      from public.agencies a
      left join private.agency_embeddings e on e.agency_id = a.id
      where a.status = 'published'
        and (e.agency_id is null or e.source_hash = 'stale')
      order by e.agency_id is not null, a.id
      limit least(greatest(coalesce(max_rows, 200), 1), 1000)
    ) todo
    join public.agencies a on a.id = todo.id
  ) w
  where w.source is not null
$$;

comment on function public.agencies_to_embed(integer) is
  'Published agencies whose meaning fingerprint is missing or out of date, with the text to make it from. Secret key only.';

-- rows: [{"agency_id": "...", "source_hash": "...", "embedding": [0.1, ...]}]
create function public.save_agency_embeddings(rows jsonb)
returns integer
language sql
security definer
set search_path = ''
as $$
  with saved as (
    insert into private.agency_embeddings as e (agency_id, embedding, source_hash, updated_at)
    select (r->>'agency_id')::uuid,
           (r->>'embedding')::extensions.vector(512),
           r->>'source_hash',
           now()
    from jsonb_array_elements(rows) r
    join public.agencies a on a.id = (r->>'agency_id')::uuid
    on conflict (agency_id) do update
      set embedding = excluded.embedding,
          source_hash = excluded.source_hash,
          updated_at = excluded.updated_at
    returning 1
  )
  select count(*)::integer from saved
$$;

comment on function public.save_agency_embeddings(jsonb) is
  'Stores meaning fingerprints made by /api/cron/embed-agencies. Secret key only.';

-- Mark a fingerprint out of date when its text changes.
create function private.mark_agency_embedding_stale()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed uuid;
begin
  -- Each branch names only fields the firing table has.
  if tg_table_name = 'agencies' then
    changed := new.id;
  elsif tg_op = 'DELETE' then
    changed := old.agency_id;
  else
    changed := new.agency_id;
  end if;
  update private.agency_embeddings
     set source_hash = 'stale'
   where agency_id = changed
     and source_hash <> 'stale';
  return null;
end
$$;

create trigger agencies_embedding_stale
  after update of name, introduction, description, city_id, country_id on public.agencies
  for each row
  when (old.name is distinct from new.name
     or old.introduction is distinct from new.introduction
     or old.description is distinct from new.description
     or old.city_id is distinct from new.city_id
     or old.country_id is distinct from new.country_id)
  execute function private.mark_agency_embedding_stale();

create trigger agency_specialisms_embedding_stale
  after insert or delete on public.agency_specialisms
  for each row
  execute function private.mark_agency_embedding_stale();

revoke all on function private.mark_agency_embedding_stale() from public;
revoke all on function private.agency_embedding_source(public.agencies) from public;
revoke all on function public.agencies_to_embed(integer) from public, anon, authenticated;
revoke all on function public.save_agency_embeddings(jsonb) from public, anon, authenticated;
grant execute on function public.agencies_to_embed(integer) to service_role;
grant execute on function public.save_agency_embeddings(jsonb) to service_role;
