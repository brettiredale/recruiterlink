-- ---------------------------------------------------------------------------
-- Better search (stage 1 of 5): agency names match the way people type them.
--
-- Problems on the live site (29 Nov 2026):
--   * "tribe" did not find Tribe28; "yor" did not find YorTeam. Full-text
--     search only matches whole words.
--   * Typos ("tribbe", "yorteem", "hays recrutment") found nothing useful.
--   * Common words ranked as high as rare ones, so "hays recruitment"
--     listed any agency with "recruitment" in its name before Hays.
--
-- This adds public.find_agencies, a new search that the site calls instead
-- of public.search_agencies. The old function stays, so this migration does
-- not change what the live site shows until the new code is deployed.
--
-- Results come in tiers, best first. Premium agencies lead within a tier,
-- so an exact name match always beats a premium listing that only mentions
-- the word in its description.
--   7  the name is the query ("hays" -> Hays, "yor team" -> YorTeam)
--   6  the name starts with it ("tribe" -> Tribe28, "yor" -> YorTeam)
--   5  a later word of the name starts with it ("team" -> The Team Agency)
--   4  the name contains it ("tribe" -> NewTribe, Temptribe)
--   3  the name is close to it, for typos ("yorteem" -> YorTeam)
--   2  the words are found, and the name holds the rarest of them
--      ("hays recruitment" -> Hays: "hays" is rare, "recruitment" is not)
--   1  the words are found elsewhere (city, specialisms, description)
-- Misspelt words are also corrected against the words in the directory
-- ("recrutment" -> "recruitment") and the corrected text is searched too.
-- ---------------------------------------------------------------------------

create extension if not exists pg_trgm with schema extensions;

-- unaccent() is not marked immutable, so it cannot be used in an index or a
-- generated column. Naming the dictionary makes the result fixed.
create function private.unaccent_immutable(value text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, value)
$$;

-- Text reduced to what matters for matching: lower case, no accents, words
-- separated by single spaces ("Yor-in B.V." -> "yor in b v").
create function private.search_key(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select trim(regexp_replace(
    lower(private.unaccent_immutable(coalesce(value, ''))),
    '[^[:alnum:]]+', ' ', 'g'))
$$;

-- Each agency's name as a search key, kept in its own table so a search does
-- not recompute it for thousands of rows. A separate table (rather than a new
-- column on agencies) means adding it never locks the agencies table against
-- visitors, and fills it without firing the agencies update triggers.
create table private.agency_search_names (
  agency_id uuid primary key references public.agencies (id) on delete cascade,
  search_name text not null
);

insert into private.agency_search_names (agency_id, search_name)
select a.id, private.search_key(a.name)
from public.agencies a;

create index agency_search_names_trgm_idx
  on private.agency_search_names
  using gin (search_name extensions.gin_trgm_ops);

-- Words that appear in the directory, with how many agencies use each. Used
-- to correct typos and to tell rare words from common ones. Built here from
-- names, introductions and descriptions; words of new agency names are added
-- by the trigger below. Rebuild with `select private.refresh_search_words();` after
-- a large import.
create table private.search_words (
  word text primary key,
  agencies integer not null
);

create index search_words_trgm_idx
  on private.search_words
  using gin (word extensions.gin_trgm_ops);

create function private.refresh_search_words()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  truncate private.search_words;
  insert into private.search_words (word, agencies)
  select s.word, s.ndoc
  from ts_stat($q$
    select to_tsvector('simple', private.search_key(
             a.name || ' ' || coalesce(a.introduction, '') || ' '
             || left(coalesce(a.description, ''), 20000)))
    from public.agencies a
    where a.status = 'published'
  $q$) s
  where length(s.word) between 2 and 40
    and s.word !~ '^[0-9]+$';
end
$$;

select private.refresh_search_words();

-- Keeps agency_search_names and the words of agency names up to date.
create function private.agencies_refresh_search_name()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  key text := private.search_key(new.name);
begin
  insert into private.agency_search_names (agency_id, search_name)
  values (new.id, key)
  on conflict (agency_id) do update set search_name = excluded.search_name;

  insert into private.search_words (word, agencies)
  select distinct w, 1
  from regexp_split_to_table(key, ' ') w
  where length(w) between 2 and 40
    and w !~ '^[0-9]+$'
  on conflict (word) do nothing;
  return null;
end
$$;

create trigger agencies_refresh_search_name
  after insert or update of name on public.agencies
  for each row execute function private.agencies_refresh_search_name();

-- The query with each misspelt word swapped for a common word that looks
-- like it. A word is only swapped when it is rare in the directory (fewer
-- than 3 agencies) and the replacement is used at least 20 times as often.
-- Takes and returns a search key (see private.search_key).
create function private.correct_search_words(key text)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(string_agg(coalesce(fix.word, q.word), ' ' order by q.n), '')
  from regexp_split_to_table(key, ' ') with ordinality q(word, n)
  left join private.search_words known on known.word = q.word
  left join lateral (
    select w.word
    from private.search_words w
    where length(q.word) >= 4
      and q.word !~ '[0-9]'
      and coalesce(known.agencies, 0) < 3
      and w.word operator(extensions.%) q.word
      and extensions.similarity(w.word, q.word) >= 0.45
      and w.agencies >= 20 * greatest(coalesce(known.agencies, 0), 1)
    order by extensions.similarity(w.word, q.word) desc, w.agencies desc, w.word
    limit 1
  ) fix on true
  where q.word <> ''
$$;

revoke all on function private.refresh_search_words() from public, anon, authenticated;
revoke all on function private.agencies_refresh_search_name() from public, anon, authenticated;
revoke all on function private.correct_search_words(text) from public, anon, authenticated;
revoke all on table private.search_words, private.agency_search_names from public, anon, authenticated;

create function public.find_agencies(
  search_query text,
  country_slug text default null,
  city_slug text default null,
  result_limit integer default 20,
  result_offset integer default 0
)
returns setof public.agencies
language plpgsql
stable
security definer
set search_path = ''
set pg_trgm.word_similarity_threshold = 0.5
as $$
declare
  k text := private.search_key(search_query);
  k_fixed text;
  one_word boolean;
  tsq tsquery;
  words text[];
  weights float8[];
  total_weight float8;
  agency_count float8;
  want_country bigint;
  want_cities bigint[];
  name_match text;
  score_sql text;
begin
  if k = '' then
    return;
  end if;
  k_fixed := nullif(private.correct_search_words(k), '');
  k_fixed := coalesce(k_fixed, k);
  one_word := position(' ' in k) = 0;

  tsq := websearch_to_tsquery('english'::regconfig, extensions.unaccent(search_query));
  if k_fixed <> k then
    tsq := tsq || plainto_tsquery('english'::regconfig, k_fixed);
  end if;

  if country_slug is not null then
    select co.id into want_country from public.countries co where co.slug = country_slug;
    if want_country is null then
      return;
    end if;
  end if;
  if city_slug is not null then
    select array_agg(ci.id) into want_cities
    from public.cities ci
    join public.countries co on co.id = ci.country_id
    where ci.slug = city_slug
      and (country_slug is null or co.slug = country_slug);
    if want_cities is null then
      return;
    end if;
  end if;

  -- How much each query word counts: rare words more than common ones
  -- (inverse document frequency).
  select greatest(count(*), 1) into agency_count
  from public.agencies a where a.status = 'published';
  select array_agg(q.word order by q.n),
         array_agg(ln(1 + agency_count / (1 + coalesce(w.agencies, 0))) order by q.n)
    into words, weights
  from (
    select distinct on (word) word, n
    from regexp_split_to_table(k_fixed, ' ') with ordinality t(word, n)
    where word <> ''
    order by word, n
  ) q
  left join private.search_words w on w.word = q.word;
  total_weight := coalesce((select sum(x) from unnest(weights) x), 0);

  -- Agencies whose name matches; the trigram index finds them.
  name_match := case
    when length(k) < 3 then 'n.search_name like $1 || ''%'''
    else 'n.search_name like ''%'' || $1 || ''%'''
  end;
  if k_fixed <> k and length(k_fixed) >= 3 then
    name_match := name_match || ' or n.search_name like ''%'' || $2 || ''%''';
  end if;
  if not one_word then
    -- "yor team" finds YorTeam.
    name_match := name_match
      || ' or replace(n.search_name, '' '', '''') like replace($1, '' '', '''') || ''%''';
  end if;
  if one_word and length(k) >= 3 then
    name_match := name_match || ' or $1 operator(extensions.<%) n.search_name';
  end if;

  -- Sum of the weights of the query words that start a word of the name.
  -- Written out as plain SQL, which is much faster per row than a subquery.
  select coalesce(string_agg(format(
           'case when '' '' || f.search_name like %L then %s else 0 end',
           '% ' || u.word || '%', u.weight), ' + '), '0')
    into score_sql
  from unnest(words, weights) u(word, weight);

  return query execute format($sql$
    -- "materialized" makes each step run once; otherwise Postgres repeats
    -- the tier and text checks for every place they are used.
    with name_hits as materialized (
      select n.agency_id as id from private.agency_search_names n where %s
    ),
    text_hits as materialized (
      select a.id, ts_rank(a.search_vector, $3) as text_rank
      from public.agencies a
      where a.status = 'published' and a.search_vector @@ $3
        and ($4::bigint is null or a.country_id = $4)
        and ($5::bigint[] is null or a.city_id = any ($5))
    ),
    found as materialized (
      select a.id, n.search_name, a.is_premium, a.sort_name,
             h.id is not null as name_hit,
             t.id is not null as text_hit,
             coalesce(t.text_rank, 0) as text_rank
      from (select id from name_hits union select id from text_hits) c
      join public.agencies a on a.id = c.id
      join private.agency_search_names n on n.agency_id = a.id
      left join name_hits h on h.id = c.id
      left join text_hits t on t.id = c.id
      where a.status = 'published'
        and ($4::bigint is null or a.country_id = $4)
        and ($5::bigint[] is null or a.city_id = any ($5))
    ),
    scored as (
      select f.*, %s as name_score,
             case when f.name_hit and $6
               then extensions.word_similarity($1, f.search_name) end as similarity
      from found f
    ),
    tiered as materialized (
      select f.*,
        -- The query is a whole word of the name ("ab" -> AB Werkt before Abax).
        f.name_hit and ' ' || f.search_name || ' ' like '%% ' || $1 || ' %%' as whole_word,
        case
          when not f.name_hit then
            case
              when f.text_hit and $8 > 0 and f.name_score >= 0.5 * $8 then 2
              when f.text_hit then 1
              else 0
            end
          when f.search_name in ($1, $2)
            or replace(f.search_name, ' ', '') in (replace($1, ' ', ''), replace($2, ' ', ''))
            then 7
          when f.search_name like $1 || '%%' or f.search_name like $2 || '%%'
            or replace(f.search_name, ' ', '') like replace($1, ' ', '') || '%%'
            then 6
          when ' ' || f.search_name like '%% ' || $1 || '%%'
            or ' ' || f.search_name like '%% ' || $2 || '%%'
            then 5
          when length($1) >= 3 and (f.search_name like '%%' || $1 || '%%'
                                    or f.search_name like '%%' || $2 || '%%')
            then 4
          when length($1) >= 3 and f.similarity >= 0.5 then 3
          when f.text_hit and $8 > 0 and f.name_score >= 0.5 * $8 then 2
          when f.text_hit then 1
          else 0
        end as tier
      from scored f
    ),
    ranked as (
      select t.id,
             row_number() over (
               order by t.tier desc,
                        t.is_premium desc,
                        case when t.tier = 3 then t.similarity end desc nulls last,
                        t.whole_word desc,
                        t.name_score desc,
                        case when t.tier >= 4 then length(t.search_name) end nulls last,
                        t.text_rank desc,
                        t.sort_name,
                        t.id) as position
      from tiered t
      where t.tier > 0
      order by position
      limit $10 offset $11
    )
    select a.*
    from ranked r
    join public.agencies a on a.id = r.id
    order by r.position
  $sql$, name_match, score_sql)
  using k, k_fixed, tsq, want_country, want_cities, one_word, words,
        total_weight, weights,
        least(greatest(coalesce(result_limit, 20), 1), 100),
        greatest(coalesce(result_offset, 0), 0);
end
$$;

comment on function public.find_agencies(text, text, text, integer, integer) is
  'Search over published agencies, optionally within a country and city (by slug). Exact, starting and partial name matches first, then close names (typos), then full-text matches with rare words in the name before the rest; premium first within each tier. Misspelt words are corrected from private.search_words. At most 100 rows per call. Security definer so the indexes are used (row level security blocks them otherwise); it returns published agencies only.';

revoke all on function public.find_agencies(text, text, text, integer, integer) from public;
grant execute on function public.find_agencies(text, text, text, integer, integer) to anon, authenticated, service_role;
