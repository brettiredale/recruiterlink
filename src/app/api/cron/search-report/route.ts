import { NOTIFICATION_RECIPIENTS } from "@/features/requests/notify";
import { sendEmail } from "@/lib/email/send";
import { getCronSecret } from "@/lib/env";
import { buildSearchReportEmail, type SearchReport } from "@/lib/search-report";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * GET /api/cron/search-report: emails last week's searches with no results
 * or no clicks (private.search_log) to the site owner, then removes
 * searches older than 90 days. Runs on Mondays at 07:00 UTC from
 * vercel.json. It sends at most once in six days however often it is
 * called (public.claim_search_report). When CRON_SECRET is set, only calls
 * that send it are accepted.
 */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const secret = getCronSecret();
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Not allowed." }, { status: 401, headers });
  }
  if (process.env.VERCEL_ENV !== "production") {
    return Response.json({ sent: false, reason: "only on the live site" }, { headers });
  }

  const supabase = getSupabaseAdminClient();
  const { data: claimed, error: claimError } = await supabase.rpc("claim_search_report");
  if (claimError) {
    console.error("claim_search_report failed", claimError.message);
    return Response.json({ error: "claim failed" }, { status: 502, headers });
  }
  if (!claimed) {
    return Response.json({ sent: false, reason: "already sent in the last 6 days" }, { headers });
  }

  const to = new Date();
  const from = new Date(to.getTime() - WEEK_MS);
  const { data, error } = await supabase.rpc("search_log_report", { since: from.toISOString() });
  if (error || !data) {
    console.error("search_log_report failed", error?.message);
    return Response.json({ error: "report failed" }, { status: 502, headers });
  }

  const report = data as unknown as SearchReport;
  const message = buildSearchReportEmail(report, { from, to });
  const sent = await sendEmail({ to: [...NOTIFICATION_RECIPIENTS], ...message });

  const { data: purged, error: purgeError } = await supabase.rpc("purge_search_log", { keep_days: 90 });
  if (purgeError) console.error("purge_search_log failed", purgeError.message);

  return Response.json(
    { sent, searches: report.totals.searches, purged: purged ?? null },
    { status: sent ? 200 : 502, headers },
  );
}
