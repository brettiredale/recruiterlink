-- ---------------------------------------------------------------------------
-- Better search (stage 5 of 5): learn from real searches.
--
-- private.search_log keeps one row for each first page of results a person
-- saw on the live site (/search), with what the site understood and how many
-- agencies it found. A press on a result card marks the search as clicked.
-- No IP address, user agent or account is stored, and rows older than 90
-- days are removed by the weekly report job.
--
-- The weekly report (/api/cron/search-report) lists the searches that found
-- nothing and the searches that found agencies but got no click: the words to
-- teach the search next.
--
-- Written and read only with the server's secret key.
-- ---------------------------------------------------------------------------

create table private.search_log (
  id uuid primary key,
  searched_at timestamptz not null default now(),
  query text not null check (char_length(query) between 1 and 200),
  place text check (char_length(place) <= 200),
  specialism text check (char_length(specialism) <= 100),
  keywords text check (char_length(keywords) <= 200),
  read_by_ai boolean not null default false,
  exact boolean not null default false,
  results integer not null check (results >= 0),
  clicked_at timestamptz
);

comment on table private.search_log is
  'One row per first page of live search results: the query (lowercase), the place, specialism and keywords the site read from it, whether the AI reader was used, how many agencies were shown, and when a result was first clicked. No visitor details. Written by public.record_search and public.mark_searches_clicked; kept 90 days.';

create index search_log_searched_at_idx on private.search_log (searched_at);

alter table private.search_log enable row level security;

-- One row per weekly report sent, so the email goes out at most once in six
-- days however often the job is called.
create table private.search_report_runs (
  sent_at timestamptz primary key default now()
);

comment on table private.search_report_runs is
  'When the weekly search report was sent. Read and written by public.claim_search_report.';

alter table private.search_report_runs enable row level security;

-- search: {"id": "<uuid>", "query": "...", "place": "spain/madrid",
--          "specialism": "nursing", "keywords": "...", "read_by_ai": true,
--          "exact": false, "results": 12}
create function public.record_search(search jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q text := left(lower(btrim(regexp_replace(coalesce(search->>'query', ''), '\s+', ' ', 'g'))), 200);
begin
  if jsonb_typeof(search) <> 'object' or q = '' then
    return;
  end if;
  if coalesce(search->>'id', '') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception 'search id must be a uuid' using errcode = '22023';
  end if;

  insert into private.search_log (id, query, place, specialism, keywords, read_by_ai, exact, results)
  values (
    (search->>'id')::uuid,
    q,
    nullif(left(search->>'place', 200), ''),
    nullif(left(search->>'specialism', 100), ''),
    nullif(left(lower(btrim(search->>'keywords')), 200), ''),
    coalesce((search->>'read_by_ai')::boolean, false),
    coalesce((search->>'exact')::boolean, false),
    greatest(coalesce((search->>'results')::integer, 0), 0)
  )
  on conflict (id) do nothing;
end
$$;

-- Marks searches as clicked (the first click counts). At most 200 ids, and
-- only searches from the last day, so an old id cannot change history.
create function public.mark_searches_clicked(ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  marked integer;
begin
  if coalesce(cardinality(ids), 0) = 0 then
    return 0;
  end if;
  if cardinality(ids) > 200 then
    raise exception 'at most 200 ids' using errcode = '22023';
  end if;

  update private.search_log s
     set clicked_at = now()
   where s.id = any (ids)
     and s.clicked_at is null
     and s.searched_at > now() - interval '1 day';

  get diagnostics marked = row_count;
  return marked;
end
$$;

-- True when no report was sent in the last six days, and records this one.
create function public.claim_search_report()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One caller at a time, so two calls at once cannot both send.
  lock table private.search_report_runs in exclusive mode;
  if exists (select 1 from private.search_report_runs r where r.sent_at > now() - interval '6 days') then
    return false;
  end if;
  insert into private.search_report_runs (sent_at) values (now());
  return true;
end
$$;

-- The numbers for the weekly report: searches since `since`.
--   totals:       searches, zero_results, no_click (found agencies, no click),
--                 clicked, read_by_ai
--   zero_results: the 15 most common queries that found nothing
--   no_click:     the 15 most common queries that found agencies but were
--                 never clicked
create function public.search_log_report(since timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with recent as (
    select * from private.search_log s where s.searched_at >= since
  ),
  by_query as (
    select r.query,
           count(*)::integer as searches,
           count(*) filter (where r.results = 0)::integer as zero_results,
           count(r.clicked_at)::integer as clicks,
           max(r.results)::integer as most_results,
           bool_or(r.read_by_ai) as read_by_ai
    from recent r
    group by r.query
  )
  select jsonb_build_object(
    'totals', (
      select jsonb_build_object(
        'searches', count(*),
        'zero_results', count(*) filter (where r.results = 0),
        'no_click', count(*) filter (where r.results > 0 and r.clicked_at is null),
        'clicked', count(r.clicked_at),
        'read_by_ai', count(*) filter (where r.read_by_ai)
      )
      from recent r
    ),
    'zero_results', coalesce((
      select jsonb_agg(jsonb_build_object('query', q.query, 'searches', q.zero_results, 'read_by_ai', q.read_by_ai)
                       order by q.zero_results desc, q.query)
      from (select * from by_query b where b.zero_results > 0
            order by b.zero_results desc, b.query limit 15) q
    ), '[]'::jsonb),
    'no_click', coalesce((
      select jsonb_agg(jsonb_build_object('query', q.query, 'searches', q.searches, 'results', q.most_results, 'read_by_ai', q.read_by_ai)
                       order by q.searches desc, q.query)
      from (select * from by_query b where b.most_results > 0 and b.clicks = 0
            order by b.searches desc, b.query limit 15) q
    ), '[]'::jsonb)
  );
$$;

-- Removes searches older than keep_days (at least 7). Returns how many.
create function public.purge_search_log(keep_days integer default 90)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from private.search_log s
   where s.searched_at < now() - make_interval(days => greatest(coalesce(keep_days, 90), 7));
  get diagnostics removed = row_count;
  return removed;
end
$$;

revoke all on function public.record_search(jsonb) from public, anon, authenticated;
revoke all on function public.mark_searches_clicked(uuid[]) from public, anon, authenticated;
revoke all on function public.claim_search_report() from public, anon, authenticated;
revoke all on function public.search_log_report(timestamptz) from public, anon, authenticated;
revoke all on function public.purge_search_log(integer) from public, anon, authenticated;
grant execute on function public.record_search(jsonb) to service_role;
grant execute on function public.mark_searches_clicked(uuid[]) to service_role;
grant execute on function public.claim_search_report() to service_role;
grant execute on function public.search_log_report(timestamptz) to service_role;
grant execute on function public.purge_search_log(integer) to service_role;
