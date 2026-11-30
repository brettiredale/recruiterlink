-- ---------------------------------------------------------------------------
-- Better search (stage 3 of 5): search by meaning, part 2.
--
-- public.find_agencies takes an optional query_embedding: the meaning
-- fingerprint of what the visitor typed (made by the site with OpenAI
-- text-embedding-3-small, 512 numbers). The 150 agencies closest in meaning
-- (private.agency_embeddings, from 20261130053302_agency_embeddings) join
-- the lowest tier, so "people to staff a hospital ward" finds nursing
-- agencies with no word in common. Within that tier, word matches and
-- meaning matches are mixed by rank. Name matches still come first, and a
-- null fingerprint searches on words alone, exactly as before.
-- ---------------------------------------------------------------------------

-- Load pg_trgm and pgvector first, so the function may set their options.
select extensions.similarity('a', 'a'), '[1]'::extensions.vector;

drop function public.find_agencies(text, text, text, integer, integer);

create function public.find_agencies(
  search_query text,
  country_slug text default null,
  city_slug text default null,
  result_limit integer default 20,
  result_offset integer default 0,
  query_embedding extensions.vector default null
)
returns setof public.agencies
language plpgsql
stable
security definer
set search_path = ''
set pg_trgm.word_similarity_threshold = 0.5
-- Search by meaning: look further than the default 40 nearest, and keep
-- looking when the country or city filter removes some of them.
set hnsw.ef_search = 200
set hnsw.iterative_scan = relaxed_order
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
  meaning_sql text;
  -- Meaning matches count only when at least this close (cosine distance:
  -- 0 is the same meaning, 1 unrelated).
  max_distance constant float8 := 0.70;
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

  -- The 150 agencies closest in meaning to the query, when the site sent
  -- the query's fingerprint (public.agencies_to_embed has the agencies').
  if query_embedding is null then
    meaning_sql := 'select null::uuid as id, null::bigint as meaning_pos where false';
  else
    meaning_sql := $m$
      select m.id, row_number() over (order by m.distance) as meaning_pos
      from (
        select e.agency_id as id, e.embedding operator(extensions.<=>) $12 as distance
        from private.agency_embeddings e
        join public.agencies a on a.id = e.agency_id
        where a.status = 'published'
          and ($4::bigint is null or a.country_id = $4)
          and ($5::bigint[] is null or a.city_id = any ($5))
        order by e.embedding operator(extensions.<=>) $12
        limit 150
      ) m
      where m.distance <= $13
    $m$;
  end if;

  return query execute format($sql$
    -- "materialized" makes each step run once; otherwise Postgres repeats
    -- the tier and text checks for every place they are used.
    with name_hits as materialized (
      select n.agency_id as id from private.agency_search_names n where %s
    ),
    text_hits as materialized (
      select x.id, x.text_rank,
             row_number() over (order by x.text_rank desc, x.id) as text_pos
      from (
        select a.id, ts_rank(a.search_vector, $3) as text_rank
        from public.agencies a
        where a.status = 'published' and a.search_vector @@ $3
          and ($4::bigint is null or a.country_id = $4)
          and ($5::bigint[] is null or a.city_id = any ($5))
      ) x
    ),
    meaning_hits as materialized (
      %s
    ),
    found as materialized (
      select a.id, n.search_name, a.is_premium, a.sort_name,
             h.id is not null as name_hit,
             t.id is not null as text_hit,
             coalesce(t.text_rank, 0) as text_rank,
             m.id is not null as meaning_hit,
             -- Words and meaning together (reciprocal rank fusion): high
             -- in either list scores well, high in both scores best.
             coalesce(1.0 / (60 + t.text_pos), 0)
               + coalesce(1.0 / (60 + m.meaning_pos), 0) as blend
      from (select id from name_hits
            union select id from text_hits
            union select id from meaning_hits) c
      join public.agencies a on a.id = c.id
      join private.agency_search_names n on n.agency_id = a.id
      left join name_hits h on h.id = c.id
      left join text_hits t on t.id = c.id
      left join meaning_hits m on m.id = c.id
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
              when f.text_hit or f.meaning_hit then 1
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
          when f.text_hit or f.meaning_hit then 1
          else 0
        end as tier
      from scored f
    ),
    ranked as (
      select t.id,
             row_number() over (
               order by t.tier desc,
                        t.is_premium desc,
                        case when t.tier = 1 then t.blend end desc nulls last,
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
  $sql$, name_match, meaning_sql, score_sql)
  using k, k_fixed, tsq, want_country, want_cities, one_word, words,
        total_weight, weights,
        least(greatest(coalesce(result_limit, 20), 1), 100),
        greatest(coalesce(result_offset, 0), 0),
        query_embedding, max_distance;
end
$$;

comment on function public.find_agencies(text, text, text, integer, integer, extensions.vector) is
  'Search over published agencies, optionally within a country and city (by slug). Exact, starting and partial name matches first, then close names (typos), then full-text matches with rare words in the name, then the rest of the word matches mixed with agencies close in meaning (query_embedding, OpenAI text-embedding-3-small at 512 numbers; null searches on words alone); premium first within each tier. Misspelt words are corrected from private.search_words. At most 100 rows per call. Security definer so the indexes are used (row level security blocks them otherwise); it returns published agencies only.';

revoke all on function public.find_agencies(text, text, text, integer, integer, extensions.vector) from public;
grant execute on function public.find_agencies(text, text, text, integer, integer, extensions.vector) to anon, authenticated, service_role;
