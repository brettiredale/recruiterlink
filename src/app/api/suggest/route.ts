import type { NextRequest } from "next/server";
import { getSearchSuggestions } from "@/lib/directory";

/**
 * Suggestions for the search box: countries, cities, specialisms and
 * agencies whose name starts with the typed text, best first.
 * GET /api/suggest?q=<text>
 */
export async function GET(request: NextRequest) {
  const typed = (request.nextUrl.searchParams.get("q") ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 80)
    .toLowerCase();
  if (typed.length < 2) {
    return Response.json({ suggestions: [] });
  }
  const suggestions = await getSearchSuggestions(typed);
  return Response.json(
    { suggestions },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } },
  );
}
