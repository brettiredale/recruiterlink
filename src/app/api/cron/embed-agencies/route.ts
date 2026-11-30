import { getCronSecret } from "@/lib/env";
import { embedTexts, OpenAIError } from "@/lib/openai";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/** Stop starting new batches after this, so the job ends before maxDuration. */
const TIME_BUDGET_MS = 240_000;
const BATCH_SIZE = 200;

/**
 * GET /api/cron/embed-agencies: makes the missing or out-of-date meaning
 * fingerprints (see public.agencies_to_embed). Runs daily from vercel.json.
 * Safe to call again at any time: with nothing to do it makes no OpenAI call.
 * When CRON_SECRET is set, only calls that send it are accepted.
 */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const secret = getCronSecret();
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Not allowed." }, { status: 401, headers });
  }

  const started = Date.now();
  const supabase = getSupabaseAdminClient();
  let embedded = 0;
  let batches = 0;
  let remaining = true;
  let stoppedBy: string | null = null;

  try {
    while (Date.now() - started < TIME_BUDGET_MS) {
      const { data: rows, error } = await supabase.rpc("agencies_to_embed", { max_rows: BATCH_SIZE });
      if (error) throw new Error(`agencies_to_embed: ${error.message}`);
      if (!rows || rows.length === 0) {
        remaining = false;
        break;
      }

      const vectors = await embedTexts(rows.map((r) => r.source));
      const { data: saved, error: saveError } = await supabase.rpc("save_agency_embeddings", {
        rows: rows.map((r, i) => ({
          agency_id: r.agency_id,
          source_hash: r.source_hash,
          embedding: vectors[i],
        })),
      });
      if (saveError) throw new Error(`save_agency_embeddings: ${saveError.message}`);
      embedded += saved ?? 0;
      batches += 1;
      if (rows.length < BATCH_SIZE) {
        remaining = false;
        break;
      }
    }
  } catch (error) {
    // A 429 is the rate limit or no credit left: keep what was saved and stop.
    stoppedBy = error instanceof OpenAIError ? `openai ${error.status}` : "error";
    console.error("Embedding job stopped:", error);
  }

  return Response.json(
    { embedded, batches, remaining, stoppedBy, seconds: Math.round((Date.now() - started) / 1000) },
    { status: stoppedBy && embedded === 0 ? 502 : 200, headers },
  );
}
