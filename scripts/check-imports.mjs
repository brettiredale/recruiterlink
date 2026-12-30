/**
 * Read-only quality audit of published, unclaimed imports. Prints counts,
 * never source text. Run with node --env-file=.env.local scripts/check-imports.mjs.
 * Add --refresh to regenerate the duplicate signatures after a content refresh.
 * The first listing for each body stays eligible. A change in wording releases
 * its copies individually. No per-page scans of the directory are needed.
 */
import { createClient } from "@supabase/supabase-js";
import { writeFile } from "node:fs/promises";
import { getSiteReaderHeaders, getSupabaseConfig } from "../src/lib/env.ts";
import { isAgencyIndexable } from "../src/lib/indexability.ts";
import { assessImport, copyKey } from "../src/lib/data/import-quality.ts";

const { url, publishableKey } = getSupabaseConfig();
if (new URL(url).hostname !== "ipfjjrngsjixgbmkezzg.supabase.co") throw Error("Wrong project");
const db = createClient(url, publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: getSiteReaderHeaders() },
});
const seen = new Set();
const copies = new Set();
const stats = { imports: 0, basic: 0, failed: 0, redacted: 0, duplicate: 0, eligible: 0 };
let expected;
for (let start = 0; ; start += 1000) {
  const { data, error, count } = await db.from("agencies")
    .select("slug,cityId:city_id,website,description", start === 0 ? { count: "exact" } : {})
    .eq("status", "published").eq("is_claimed", false).not("legacy_slug", "is", null)
    .order("created_at").order("slug").range(start, start + 999);
  if (error) throw Error(error.message);
  expected ??= count;
  for (const row of data) {
    stats.imports++;
    const result = assessImport(row.slug, row.description);
    if (result.failed) stats.failed++;
    else if (result.description !== row.description) stats.redacted++;
    if (!isAgencyIndexable(row)) continue;
    stats.basic++;
    if (!isAgencyIndexable({ ...row, description: result.description })) continue;
    const body = copyKey("", result.description);
    if (seen.has(body)) {
      copies.add(copyKey(row.slug, row.description));
      stats.duplicate++;
    } else {
      seen.add(body);
      stats.eligible++;
    }
  }
  if (stats.imports >= expected || data.length < 1000) break;
}
if (!expected || stats.imports !== expected) throw Error("Incomplete import scan");
console.log(stats);
if (process.argv.includes("--refresh")) {
  const target = new URL("../src/lib/data/import-duplicates.ts", import.meta.url);
  const lines = [...copies].sort().map((key) => `  "${key}",`);
  await writeFile(target, [
    "// Derived signatures only. Regenerate with scripts/check-imports.mjs --refresh.",
    "export const DUPLICATE_COPY = new Set<string>([", ...lines, "]);", "",
  ].join("\n"));
}
