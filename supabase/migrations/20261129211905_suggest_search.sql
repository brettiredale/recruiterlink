-- ---------------------------------------------------------------------------
-- Better search (stage 2 of 5): suggestions as you type.
--
-- public.suggest_search returns up to 8 places, specialisms and agencies
-- whose name starts with what the visitor has typed so far, best first. The
-- search box shows them in a list; picking one opens that page directly.
--
-- Order: how well the name matches (the whole name, then the start of it,
-- then the start of a later word, then a close spelling), then countries,
-- cities and specialisms before agencies, then the bigger or premium ones.
-- Uses private.search_key and private.agency_search_names from
-- 20261129205544_find_agencies_name_matching.
-- ---------------------------------------------------------------------------

-- The cleaned city name, kept by Postgres. Cleaning 3,365 names on every
-- keystroke took 200 ms; reading the stored value takes about 6 ms.
alter table public.cities
  add column search_key text generated always as (private.search_key(name)) stored;

create function public.suggest_search(typed text, max_rows integer default 8)
returns table (
  kind text,            -- 'country', 'city', 'specialism' or 'agency'
  name text,
  slug text,
  country_slug text,    -- cities and agencies
  country_name text,    -- cities and agencies
  region_code text,     -- cities and agencies, where the country has states
  city_name text,       -- agencies
  agency_count integer, -- countries, cities and specialisms
  is_premium boolean    -- agencies
)
language sql
stable
security definer
set search_path = ''
as $$
  -- Fewer than 2 letters gives no row here, so nothing below runs.
  with q as (
    select k from (select private.search_key(typed) as k) t where length(k) >= 2
  ),
  -- 3 = the whole name, 2 = the start of it, 1 = the start of a later word.
  countries(kind, name, slug, country_slug, country_name, region_code, city_name, agency_count, is_premium, fit, kind_order) as (
    select 'country'::text as kind, co.name, co.slug, null::text as country_slug,
           null::text as country_name, null::text as region_code, null::text as city_name,
           s.n as agency_count, false as is_premium,
           case when key = q.k then 3 when key like q.k || '%' then 2 else 1 end as fit,
           1 as kind_order
    from q, public.countries co
    cross join lateral (select private.search_key(co.name) as key) x
    cross join lateral (
      select count(*)::integer as n from public.agencies a
      where a.country_id = co.id and a.status = 'published'
    ) s
    where (key like q.k || '%' or ' ' || key like '% ' || q.k || '%') and s.n > 0
  ),
  cities(kind, name, slug, country_slug, country_name, region_code, city_name, agency_count, is_premium, fit, kind_order) as (
    select 'city'::text, ci.name, ci.slug, co.slug, co.name, r.code, null::text,
           s.n, false,
           case when ci.search_key = q.k then 3
                when ci.search_key like q.k || '%' then 2 else 1 end,
           2
    from q, public.cities ci
    join public.countries co on co.id = ci.country_id
    left join public.regions r on r.id = ci.region_id
    cross join lateral (
      select count(*)::integer as n from public.agencies a
      where a.city_id = ci.id and a.status = 'published'
    ) s
    where (ci.search_key like q.k || '%' or ' ' || ci.search_key like '% ' || q.k || '%')
      and s.n > 0
  ),
  specialisms(kind, name, slug, country_slug, country_name, region_code, city_name, agency_count, is_premium, fit, kind_order) as (
    select 'specialism'::text, sp.name, sp.slug, null::text, null::text, null::text, null::text,
           s.n, false,
           case when key = q.k then 3 when key like q.k || '%' then 2 else 1 end,
           3
    from q, public.specialisms sp
    cross join lateral (select private.search_key(sp.name) as key) x
    cross join lateral (
      select count(*)::integer as n
      from public.agency_specialisms y
      join public.agencies a on a.id = y.agency_id
      where y.specialism_id = sp.id and a.status = 'published'
    ) s
    where (key like q.k || '%' or ' ' || key like '% ' || q.k || '%') and s.n > 0
  ),
  -- Agency names: the trigram index on agency_search_names finds them. A
  -- name that only contains the text inside a word (fit 0) shows only when
  -- no name or word starts with it.
  agency_hits as (
    select n.agency_id, n.search_name,
           case when n.search_name = q.k
                  or replace(n.search_name, ' ', '') = replace(q.k, ' ', '') then 3
                when n.search_name like q.k || '%'
                  or replace(n.search_name, ' ', '') like replace(q.k, ' ', '') || '%' then 2
                when ' ' || n.search_name like '% ' || q.k || '%' then 1
                else 0 end as fit
    from q, private.agency_search_names n
    where n.search_name like '%' || q.k || '%'
       or (position(' ' in q.k) > 0
           and replace(n.search_name, ' ', '') like replace(q.k, ' ', '') || '%')
  ),
  -- Close spellings ("recrutment") only when no name contains the text.
  -- The check is slow, so Postgres skips it when there are other hits.
  agency_close as (
    select n.agency_id, n.search_name, 0 as fit
    from q, private.agency_search_names n
    where not exists (select 1 from agency_hits)
      and length(q.k) >= 4 and position(' ' in q.k) = 0
      and q.k operator(extensions.<%) n.search_name
  ),
  agencies(kind, name, slug, country_slug, country_name, region_code, city_name, agency_count, is_premium, fit, kind_order) as (
    select 'agency'::text, a.name, a.slug, co.slug, co.name, r.code, ci.name,
           null::integer, a.is_premium,
           h.fit, 4
    from (select * from agency_hits union all select * from agency_close) h
    join public.agencies a on a.id = h.agency_id and a.status = 'published'
    join public.countries co on co.id = a.country_id
    left join public.cities ci on ci.id = a.city_id
    left join public.regions r on r.id = ci.region_id
    where h.fit > 0
       or not exists (select 1 from agency_hits h2 where h2.fit > 0)
    order by h.fit desc, a.is_premium desc, length(h.search_name), a.sort_name
    limit 5
  ),
  everything as (
    (select * from countries order by fit desc, agency_count desc limit 2)
    union all
    (select * from cities order by fit desc, agency_count desc limit 3)
    union all
    (select * from specialisms order by fit desc, agency_count desc limit 3)
    union all
    select * from agencies
  )
  select e.kind, e.name, e.slug, e.country_slug, e.country_name, e.region_code,
         e.city_name, e.agency_count, e.is_premium
  from everything e
  order by e.fit desc, e.kind_order, e.agency_count desc nulls last,
           e.is_premium desc, length(e.name), e.name
  limit least(greatest(coalesce(max_rows, 8), 1), 12)
$$;

comment on function public.suggest_search(text, integer) is
  'Search-box suggestions: countries, cities, specialisms and agencies whose name starts with the typed text (or a later word of it does), best first, at most 12. Only places and specialisms with published agencies, and published agencies. Security definer so it can read private.agency_search_names.';

revoke all on function public.suggest_search(text, integer) from public;
grant execute on function public.suggest_search(text, integer) to anon, authenticated, service_role;
