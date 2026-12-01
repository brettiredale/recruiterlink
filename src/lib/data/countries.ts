import { getSupabaseServerClient } from "@/lib/supabase/server";
import { unwrapMaybe, unwrapRows } from "./shared";
import type { CountryWithCounts } from "./types";

const COLUMNS = "country_id, name, slug, iso2, agency_count, city_count";

type Row = {
  country_id: number | null;
  name: string | null;
  slug: string | null;
  iso2: string | null;
  agency_count: number | null;
  city_count: number | null;
};

function toCountry(row: Row): CountryWithCounts {
  return {
    id: row.country_id!,
    name: row.name!,
    slug: row.slug!,
    iso2: row.iso2,
    agencyCount: row.agency_count ?? 0,
    cityCount: row.city_count ?? 0,
  };
}

/**
 * Every country with at least one published agency, largest first, with its
 * agency and city counts. The countries table holds every country people
 * live in (so any agency can add a listing), but a country only gets a page,
 * a place in lists, sitemaps and search once it has an agency.
 */
export async function listCountries(): Promise<CountryWithCounts[]> {
  const rows = unwrapRows(
    await getSupabaseServerClient()
      .from("country_stats")
      .select(COLUMNS)
      .gt("agency_count", 0)
      .order("agency_count", { ascending: false })
      .order("name"),
    "countries",
  );
  return rows.map(toCountry);
}

/**
 * One country by its slug (e.g. "united-kingdom"), or null. A country with no
 * published agency is null too, exactly like an unknown slug.
 */
export async function getCountryBySlug(
  slug: string,
): Promise<CountryWithCounts | null> {
  const row = unwrapMaybe(
    await getSupabaseServerClient()
      .from("country_stats")
      .select(COLUMNS)
      .eq("slug", slug)
      .gt("agency_count", 0)
      .maybeSingle(),
    "country",
  );
  return row ? toCountry(row) : null;
}

export type CountryOption = { id: number; name: string; slug: string; iso2: string | null };

/**
 * Every country in the table, A to Z, whether or not it has agencies yet. Only
 * for choosing a country when a listing is added (account form and its
 * check); never for public pages.
 */
export async function listAllCountries(): Promise<CountryOption[]> {
  const rows = unwrapRows(
    await getSupabaseServerClient().from("countries").select("id, name, slug, iso2").order("name"),
    "all countries",
  );
  return rows.map((row) => ({ id: row.id, name: row.name, slug: row.slug, iso2: row.iso2 }));
}
