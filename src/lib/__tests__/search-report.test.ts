import assert from "node:assert/strict";
import { test } from "node:test";
import { clickedSearches, parseCardEvents } from "../card-events.ts";
import { buildSearchReportEmail, isPrefetchRequest, toSearchRecord, type SearchReport } from "../search-report.ts";

const AGENCY = "0b9c2a52-2c55-4bd4-9a51-3a3f7b2b8c11";
const SEARCH = "6F1E2D3C-4B5A-4978-8695-a4b3c2d1e0f9";

test("search clicks keep their search id; views and other places drop it", () => {
  const events = parseCardEvents({
    events: [
      { agency: AGENCY, source: "search", kind: "click", search: SEARCH },
      { agency: AGENCY, source: "search", kind: "view", search: SEARCH },
      { agency: AGENCY, source: "city", kind: "click", search: SEARCH },
      { agency: AGENCY, source: "search", kind: "click", search: "not-a-uuid" },
      { agency: AGENCY, source: "search", kind: "click", search: SEARCH },
    ],
  });
  assert.ok(events);
  assert.equal(events[0].search, SEARCH.toLowerCase());
  assert.equal(events[1].search, undefined);
  assert.equal(events[2].search, undefined);
  assert.equal(events[3].search, undefined);
  assert.deepEqual(clickedSearches(events), [SEARCH.toLowerCase()]);
});

test("toSearchRecord writes the place as country/city and trims", () => {
  const record = toSearchRecord("id", {
    query: "  nurses in Madrid ",
    place: { country: { slug: "spain" }, city: { slug: "madrid" } },
    specialismSlug: "nursing",
    keywords: " ",
    readByAi: true,
    exact: false,
    results: 12.7,
  });
  assert.deepEqual(record, {
    id: "id",
    query: "nurses in Madrid",
    place: "spain/madrid",
    specialism: "nursing",
    keywords: null,
    read_by_ai: true,
    exact: false,
    results: 12,
  });
  const countryOnly = toSearchRecord("id", {
    query: "x",
    place: { country: { slug: "spain" }, city: null },
    specialismSlug: null,
    keywords: "cfo",
    readByAi: false,
    exact: true,
    results: -1,
  });
  assert.equal(countryOnly.place, "spain");
  assert.equal(countryOnly.results, 0);
});

test("prefetches are not logged", () => {
  const h = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });
  assert.equal(isPrefetchRequest(h({})), false);
  assert.equal(isPrefetchRequest(h({ "next-router-prefetch": "1" })), true);
  assert.equal(isPrefetchRequest(h({ "sec-purpose": "prefetch;prerender" })), true);
  assert.equal(isPrefetchRequest(h({ purpose: "prefetch" })), true);
});

const range = { from: new Date("2026-11-23T07:00:00Z"), to: new Date("2026-11-30T07:00:00Z") };

test("the report email lists totals and the searches to fix", () => {
  const report: SearchReport = {
    totals: { searches: 40, zero_results: 10, no_click: 6, clicked: 24, read_by_ai: 8 },
    zero_results: [{ query: "enfermeras en madrid", searches: 3, read_by_ai: true }],
    no_click: [{ query: "<b>coders</b>", searches: 2, results: 20, read_by_ai: false }],
  };
  const email = buildSearchReportEmail(report, range);
  assert.equal(email.subject, "Search report: 10 searches found nothing (23 Nov 2026 to 30 Nov 2026)");
  assert.match(email.text, /No results: 10 \(25%\)/);
  assert.match(email.text, /TOP SEARCHES WITH NO RESULTS\n3 times: enfermeras en madrid \(read by AI\)/);
  assert.match(email.text, /2 times: <b>coders<\/b>, 20 results/);
  assert.match(email.html, /q=enfermeras\+en\+madrid/);
  assert.ok(!email.html.includes("<b>coders</b>"), "queries are escaped");
});

test("a quiet week still sends a short report", () => {
  const email = buildSearchReportEmail(
    { totals: { searches: 0, zero_results: 0, no_click: 0, clicked: 0, read_by_ai: 0 }, zero_results: [], no_click: [] },
    range,
  );
  assert.equal(email.subject, "Search report: no searches (23 Nov 2026 to 30 Nov 2026)");
  assert.match(email.text, /None this week\./);
});
