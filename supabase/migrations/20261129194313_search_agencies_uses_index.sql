-- Search timed out on the live site (29 Nov 2026, "tribe").
--
-- Cause: the agencies table has row level security, and the `@@` text-search
-- operator is not "leakproof". Postgres therefore checks the visitor rule
-- (status = 'published') on every row first and cannot use the
-- `agencies_search_idx` GIN index. Every search read all ~26,600 agencies
-- (about 75,000 buffers) and could pass the 3-second limit for visitors.
--
-- Fix: run the function as its owner (security definer) so the index is used.
-- This shows nothing new: visitors can already read every column of a
-- published agency, and the function itself keeps the
-- status = 'published' filter. The search text is now compared in WHERE,
-- so the planner sees it as an index condition.

create or replace function public.search_agencies(
  search_query text,
  country_slug text default null,
  city_slug text default null,
  result_limit integer default 20,
  result_offset integer default 0
)
returns setof public.agencies
language sql
stable
security definer
set search_path = ''
as $$
  select a.*
  from public.agencies a
  where a.status = 'published'
    and a.search_vector @@ websearch_to_tsquery('english'::regconfig, extensions.unaccent(coalesce(search_agencies.search_query, '')))
    and (search_agencies.country_slug is null
         or a.country_id = (select co.id from public.countries co where co.slug = search_agencies.country_slug))
    and (search_agencies.city_slug is null
         or a.city_id in (
              select ci.id
              from public.cities ci
              join public.countries co on co.id = ci.country_id
              where ci.slug = search_agencies.city_slug
                and (search_agencies.country_slug is null or co.slug = search_agencies.country_slug)))
  order by a.is_premium desc,
           ts_rank(a.search_vector, websearch_to_tsquery('english'::regconfig, extensions.unaccent(coalesce(search_agencies.search_query, '')))) desc,
           a.sort_name,
           a.id
  limit least(greatest(coalesce(search_agencies.result_limit, 20), 1), 100)
  offset greatest(coalesce(search_agencies.result_offset, 0), 0)
$$;

comment on function public.search_agencies(text, text, text, integer, integer) is
  'Full-text search over published agencies, optionally within a country and city (by slug). Premium first, then relevance. At most 100 rows per call. Security definer so the GIN index is used (row level security blocks it otherwise); it returns published agencies only.';

revoke all on function public.search_agencies(text, text, text, integer, integer) from public;
grant execute on function public.search_agencies(text, text, text, integer, integer) to anon, authenticated, service_role;
