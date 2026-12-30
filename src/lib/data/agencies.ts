import { isAgencyIndexable } from "../indexability";
import { embedTexts, toVectorText } from "@/lib/openai";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  AGENCY_DETAIL_COLUMNS,
  AGENCY_SUMMARY_COLUMNS,
  normalisePaging,
  toAgencyDetail,
  toAgencySummary,
  unwrapMaybe,
  unwrapRows,
  type AgencyDetailRow,
  type AgencySummaryRow,
} from "./shared";
import type { AgencyDetail, AgencySummary, Page } from "./types";

type ListOptions = {
  /** Page number, starting at 1. */
  page?: number;
  /** Rows per page (default 24, at most 100). */
  pageSize?: number;
  /** Only agencies with this specialism (its id from `specialisms`). */
  specialismId?: number;
};

async function listAgencies(
  scope: { column: "city_id" | "country_id"; id: number },
  options: ListOptions,
  what: string,
): Promise<Page<AgencySummary>> {
  const { page, pageSize, from, to } = normalisePaging(
    options.page,
    options.pageSize,
  );
  const supabase = getSupabaseServerClient();

  // The extra inner join restricts the list to one specialism while the
  // normal embed still returns every specialism of each agency.
  const columns =
    options.specialismId === undefined
      ? AGENCY_SUMMARY_COLUMNS
      : `${AGENCY_SUMMARY_COLUMNS}, wanted:agency_specialisms!inner(specialism_id)`;

  let query = supabase
    .from("agencies")
    .select(columns, { count: "exact" })
    .eq(scope.column, scope.id)
    .eq("status", "published");
  if (options.specialismId !== undefined) {
    query = query.eq("wanted.specialism_id", options.specialismId);
  }

  const result = await query
    .order("is_premium", { ascending: false })
    .order("sort_name")
    .order("id")
    .range(from, to)
    .overrideTypes<AgencySummaryRow[], { merge: false }>();
  // Asking for a page past the end is answered with an error by the API;
  // for a list that simply means "no rows on that page".
  const pastTheEnd = result.error?.code === "PGRST103";
  const rows = pastTheEnd ? [] : unwrapRows(result, what);
  const total = result.count ?? 0;

  return {
    items: rows.map(toAgencySummary),
    total,
    page,
    pageSize,
    pageCount: Math.max(Math.ceil(total / pageSize), 1),
  };
}

/**
 * Published agencies in a city, premium first then by name, one page at a
 * time. Optionally only those with one specialism.
 */
export function listAgenciesForCity(
  cityId: number,
  options: ListOptions = {},
): Promise<Page<AgencySummary>> {
  return listAgencies(
    { column: "city_id", id: cityId },
    options,
    "agencies for the city",
  );
}

/** As `listAgenciesForCity`, for a whole country. */
export function listAgenciesForCountry(
  countryId: number,
  options: ListOptions = {},
): Promise<Page<AgencySummary>> {
  return listAgencies(
    { column: "country_id", id: countryId },
    options,
    "agencies for the country",
  );
}

/** One published agency by its slug, with city, country and specialisms. */
export async function getAgencyBySlug(
  slug: string,
): Promise<AgencyDetail | null> {
  const row = unwrapMaybe(
    await getSupabaseServerClient()
      .from("agencies")
      .select(AGENCY_DETAIL_COLUMNS)
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle()
      .overrideTypes<AgencyDetailRow | null, { merge: false }>(),
    "agency",
  );
  return row ? toAgencyDetail(row) : null;
}

/**
 * Where an old-site address should now go. Takes the slug from
 * `/agencies/<old slug>` and returns the new slug of the agency to redirect
 * to, or null when the old slug is unknown.
 */
export async function resolveLegacySlug(
  oldSlug: string,
): Promise<string | null> {
  const row = unwrapMaybe(
    await getSupabaseServerClient()
      .from("slug_redirects")
      .select("agency:agencies!inner(slug)")
      .eq("old_slug", oldSlug)
      .maybeSingle()
      .overrideTypes<{ agency: { slug: string } } | null, { merge: false }>(),
    "redirect",
  );
  return row?.agency.slug ?? null;
}

/**
 * Agencies to feature, for one country or (with `null`) worldwide: premium
 * listings first, then the best-scoring agencies that have a logo (claimed
 * ones, then those with a description). Order within a group is fixed but
 * arbitrary, so the same agencies show for every visitor.
 */
export async function listFeaturedAgencies(
  countryId: number | null,
  limit = 12,
): Promise<AgencySummary[]> {
  let query = getSupabaseServerClient()
    .from("agencies")
    .select(AGENCY_SUMMARY_COLUMNS)
    .eq("status", "published")
    // Listings with no city are incomplete (mostly old self-registered test
    // entries) and must never be showcased.
    .not("city_id", "is", null)
    .or("is_premium.eq.true,logo_path.not.is.null");
  if (countryId !== null) query = query.eq("country_id", countryId);
  const rows = unwrapRows(
    await query
      .order("is_premium", { ascending: false })
      .order("quality_score", { ascending: false })
      .order("id")
      .limit(Math.min(Math.max(Math.trunc(limit) || 12, 1), 100))
      .overrideTypes<AgencySummaryRow[], { merge: false }>(),
    "featured agencies",
  );
  return rows.map(toAgencySummary);
}

/**
 * Other agencies in the same city, for an agency's page: the ones that
 * follow it in name order, wrapping round to the start of the list. Every
 * agency therefore links to different neighbours, rather than all of a
 * city's pages linking to the same few.
 */
export async function listRelatedAgencies(
  agency: { id: string; sortName: string; cityId: number },
  limit = 6,
): Promise<AgencySummary[]> {
  const base = () =>
    getSupabaseServerClient()
      .from("agencies")
      .select(AGENCY_SUMMARY_COLUMNS)
      .eq("city_id", agency.cityId)
      .eq("status", "published")
      .neq("id", agency.id)
      .order("sort_name")
      .order("id")
      .limit(limit);

  const after = unwrapRows(
    await base()
      .gt("sort_name", agency.sortName)
      .overrideTypes<AgencySummaryRow[], { merge: false }>(),
    "related agencies",
  );
  if (after.length >= limit) return after.map(toAgencySummary);

  const fromStart = unwrapRows(
    await base()
      .lte("sort_name", agency.sortName)
      .overrideTypes<AgencySummaryRow[], { merge: false }>(),
    "related agencies",
  );
  const seen = new Set(after.map((row) => row.id));
  return [...after, ...fromStart.filter((row) => !seen.has(row.id))]
    .slice(0, limit)
    .map(toAgencySummary);
}

/**
 * Submit complete listings created on this site, plus imported listings
 * claimed by an agency. A changed timestamp alone (e.g. a logo update)
 * cannot prove that an imported description was checked. Substantive
 * unclaimed imports can still be indexed via the directory.
 *
 * Read candidates in stable creation order so new listings append to the
 * last file. Cache only the compact results, never thousands of descriptions.
 */
export async function listAgencySitemapEntries(): Promise<{ slug: string; updatedAt: string }[]> {
  const entries: { slug: string; updatedAt: string }[] = [];
  const db = getSupabaseServerClient();
  const batchSize = 1000;
  for (let from = 0; ; from += batchSize) {
    const rows = unwrapRows(
      await db
        .from("agencies")
        .select("slug, updated_at, cityId:city_id, website, description")
        .eq("status", "published")
        .or("legacy_slug.is.null,is_claimed.eq.true")
        .order("created_at")
        .order("id")
        .range(from, from + batchSize - 1),
      "agencies for the sitemap",
    );
    for (const row of rows) {
      if (isAgencyIndexable(row)) entries.push({ slug: row.slug, updatedAt: row.updated_at });
    }
    if (rows.length < batchSize) return entries;
  }
}

type SearchOptions = {
  /** Restrict to a country, by slug. */
  countrySlug?: string;
  /** Restrict to a city, by slug (best combined with `countrySlug`). */
  citySlug?: string;
  /** Rows to return (default 20, at most 100). */
  limit?: number;
  /** Rows to skip, for paging. */
  offset?: number;
};

/** Wait at most this long for OpenAI before searching on words alone. */
const EMBED_TIMEOUT_MS = 1500;

/**
 * The meaning fingerprint of a search, as pgvector text, or undefined when
 * the query is too short, the key is missing, or OpenAI is slow or refuses.
 */
async function embedQuery(text: string): Promise<string | undefined> {
  if (text.length < 3) return undefined;
  try {
    const [vector] = await embedTexts([text.slice(0, 500)], {
      signal: AbortSignal.timeout(EMBED_TIMEOUT_MS),
    });
    return toVectorText(vector);
  } catch (error) {
    console.warn("Search by meaning skipped:", error instanceof Error ? error.message : error);
    return undefined;
  }
}

/**
 * Search over published agencies (name, city, country, specialisms,
 * introduction and description), via public.find_agencies. Name matches
 * come first: exact, then starting with the query ("tribe" -> Tribe28,
 * "yor" -> YorTeam), then containing it, then close names for typos
 * ("yorteem" -> YorTeam). Then full-text matches, with rare words in the
 * name before the rest. Premium first within each of those tiers. Misspelt
 * words are corrected ("recrutment"); quotes and a leading minus work as in a
 * web search ("executive search" -london). Agencies close in meaning join the
 * full-text matches ("people to staff a hospital ward" finds nursing
 * agencies), when OpenAI answers in time; otherwise words alone are used.
 */
export async function searchAgencies(
  query: string,
  options: SearchOptions = {},
): Promise<AgencySummary[]> {
  const text = query.trim();
  if (!text) return [];
  const queryEmbedding = await embedQuery(text);
  const rows = unwrapRows(
    await getSupabaseServerClient()
      .rpc("find_agencies", {
        search_query: text,
        country_slug: options.countrySlug,
        city_slug: options.citySlug,
        result_limit: options.limit ?? 20,
        result_offset: options.offset ?? 0,
        query_embedding: queryEmbedding,
      })
      .select(AGENCY_SUMMARY_COLUMNS)
      .overrideTypes<AgencySummaryRow[], { merge: false }>(),
    "search results",
  );
  return rows.map(toAgencySummary);
}
