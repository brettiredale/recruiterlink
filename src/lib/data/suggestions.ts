import { cityLabel } from "@/lib/regions";
import { agencyPath, cityPath, countryPath, specialismPath } from "@/lib/routes";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { unwrapRows } from "./shared";

/** One line of the list under the search box. */
export type SearchSuggestion = {
  kind: "country" | "city" | "specialism" | "agency";
  name: string;
  /** The page the suggestion opens. */
  href: string;
  /** Where it is: "London, United Kingdom" for an agency, the country for a city. */
  place: string | null;
  /** Published agencies, for countries, cities and specialisms. */
  agencyCount: number | null;
  isPremium: boolean;
};

const KINDS = new Set<SearchSuggestion["kind"]>(["country", "city", "specialism", "agency"]);

/**
 * Countries, cities, specialisms and agencies whose name starts with the
 * typed text (or a later word of it does), best first. Fewer than 2 letters
 * gives an empty list. See public.suggest_search.
 */
export async function suggestSearch(typed: string): Promise<SearchSuggestion[]> {
  const text = typed.trim().slice(0, 80);
  if (text.length < 2) return [];
  const rows = unwrapRows(
    await getSupabaseServerClient().rpc("suggest_search", { typed: text, max_rows: 8 }),
    "search suggestions",
  );
  const suggestions: SearchSuggestion[] = [];
  for (const row of rows) {
    const kind = row.kind as SearchSuggestion["kind"];
    if (!KINDS.has(kind)) continue;
    let href: string;
    let place: string | null = null;
    if (kind === "country") {
      href = countryPath(row.slug);
    } else if (kind === "city") {
      if (!row.country_slug) continue;
      href = cityPath(row.country_slug, row.slug);
      place = [row.region_code, row.country_name].filter(Boolean).join(", ") || null;
    } else if (kind === "specialism") {
      href = specialismPath(row.slug);
    } else {
      href = agencyPath(row.slug);
      const city = row.city_name
        ? cityLabel({ name: row.city_name, regionCode: row.region_code })
        : null;
      place = [city, row.country_name].filter(Boolean).join(", ") || null;
    }
    suggestions.push({
      kind,
      name: row.name,
      href,
      place,
      agencyCount: row.agency_count,
      isPremium: row.is_premium === true,
    });
  }
  return suggestions;
}
