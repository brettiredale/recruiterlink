/**
 * Search log (better search, stage 5): the record the search page writes to
 * private.search_log, and the weekly report email built from
 * public.search_log_report. Pure, so it can be tested; the server side is in
 * src/lib/search-log.ts and src/app/api/cron/search-report/route.ts.
 */

import { renderEmail, type EmailRow } from "./email/template.ts";
import { siteUrl } from "./site.ts";

/** What the search page understood from one search, and what it showed. */
export type SearchLogEntry = {
  query: string;
  place: { country: { slug: string }; city: { slug: string } | null } | null;
  specialismSlug: string | null;
  keywords: string;
  readByAi: boolean;
  exact: boolean;
  results: number;
};

/** The JSON public.record_search takes. */
export function toSearchRecord(id: string, entry: SearchLogEntry) {
  return {
    id,
    query: entry.query.trim().slice(0, 200),
    place: entry.place
      ? entry.place.city
        ? `${entry.place.country.slug}/${entry.place.city.slug}`
        : entry.place.country.slug
      : null,
    specialism: entry.specialismSlug,
    keywords: entry.keywords.trim().slice(0, 200) || null,
    read_by_ai: entry.readByAi,
    exact: entry.exact,
    results: Math.max(0, Math.trunc(entry.results)),
  };
}

/** Link prefetches and speculative loads are not searches a person made. */
export function isPrefetchRequest(headers: { get(name: string): string | null }): boolean {
  return (
    headers.get("next-router-prefetch") !== null ||
    headers.get("x-middleware-prefetch") !== null ||
    /prefetch|prerender/i.test(headers.get("sec-purpose") ?? "") ||
    /prefetch/i.test(headers.get("purpose") ?? "")
  );
}

/** The answer of public.search_log_report. */
export type SearchReport = {
  totals: {
    searches: number;
    zero_results: number;
    no_click: number;
    clicked: number;
    read_by_ai: number;
  };
  zero_results: { query: string; searches: number; read_by_ai: boolean }[];
  no_click: { query: string; searches: number; results: number; read_by_ai: boolean }[];
};

function count(n: number, one: string, many: string): string {
  return `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
}

function share(part: number, whole: number): string {
  return whole > 0 ? ` (${Math.round((part / whole) * 100)}%)` : "";
}

function searchHref(query: string): string {
  return `${siteUrl}/search?${new URLSearchParams({ q: query }).toString()}`;
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The weekly email: totals, then the searches to fix first. */
export function buildSearchReportEmail(report: SearchReport, range: { from: Date; to: Date }) {
  const t = report.totals;
  const period = `${DAY.format(range.from)} to ${DAY.format(range.to)}`;
  const subject =
    t.searches === 0
      ? `Search report: no searches (${period})`
      : `Search report: ${count(t.zero_results, "search", "searches")} found nothing (${period})`;

  const aiNote = (readByAi: boolean) => (readByAi ? " (read by AI)" : "");
  const zeroRows: EmailRow[] = report.zero_results.map((item) => ({
    label: count(item.searches, "time", "times"),
    value: `${item.query}${aiNote(item.read_by_ai)}`,
    href: searchHref(item.query),
  }));
  const noClickRows: EmailRow[] = report.no_click.map((item) => ({
    label: count(item.searches, "time", "times"),
    value: `${item.query}, ${count(item.results, "result", "results")}${aiNote(item.read_by_ai)}`,
    href: searchHref(item.query),
  }));

  const { html, text } = renderEmail({
    preheader:
      t.searches === 0
        ? "Nobody searched on the live site this week."
        : `${count(t.searches, "search", "searches")}, ${t.zero_results.toLocaleString("en")} with no results.`,
    eyebrow: "Weekly search report",
    heading: `Searches, ${period}`,
    paragraphs: [
      "These are the searches people made on recruiterlink.com, first page only. Searches that found nothing, or found agencies nobody clicked, show what to teach the search next.",
    ],
    rows: [
      { label: "Searches", value: t.searches.toLocaleString("en") },
      { label: "No results", value: `${t.zero_results.toLocaleString("en")}${share(t.zero_results, t.searches)}` },
      { label: "Results, no click", value: `${t.no_click.toLocaleString("en")}${share(t.no_click, t.searches)}` },
      { label: "Clicked a result", value: `${t.clicked.toLocaleString("en")}${share(t.clicked, t.searches)}` },
      { label: "Read by AI", value: `${t.read_by_ai.toLocaleString("en")}${share(t.read_by_ai, t.searches)}` },
    ],
    sections: [
      { title: "Top searches with no results", rows: zeroRows, empty: "None this week." },
      { title: "Top searches with results but no click", rows: noClickRows, empty: "None this week." },
    ],
    footnote:
      "Searches by bots, previews and link prefetches are not counted. Searches are kept for 90 days, with no visitor details.",
  });
  return { subject, html, text };
}
