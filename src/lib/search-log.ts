import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { isProbablyBot } from "@/lib/card-events";
import { hasSupabaseSecretKey } from "@/lib/env";
import { isPrefetchRequest, toSearchRecord, type SearchLogEntry } from "@/lib/search-report";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Logs one search in private.search_log after the page is sent. Only on the
 * live site, and not for bots or link prefetches (the same rules as card
 * events). Returns the search's id, which result clicks send back to mark
 * it clicked, or undefined when the search is not logged.
 */
export async function logSearch(entry: SearchLogEntry): Promise<string | undefined> {
  if (process.env.VERCEL_ENV !== "production" || !hasSupabaseSecretKey()) return undefined;
  const request = await headers();
  if (isProbablyBot(request.get("user-agent")) || isPrefetchRequest(request)) return undefined;

  const id = crypto.randomUUID();
  const search = toSearchRecord(id, entry);
  after(async () => {
    const { error } = await getSupabaseAdminClient().rpc("record_search", { search });
    if (error) console.error("record_search failed", error.message);
  });
  return id;
}
