@AGENTS.md

# RecruiterLink

Global directory of recruitment agencies, for commercial use. Ground-up
rebuild that replaced an earlier Lovable-built site. Live on recruiterlink.com
since 12 Nov 2026. Goals: strong search engine
and AI-assistant visibility, and daily automated listing updates from an
external bot through a connector.

## Where things live

- Hosting: Vercel project `recruiterlink`, team `brettiredales-projects`.
  It serves recruiterlink.com (`www` redirects to the bare domain).
  Pushes to `main` publish automatically to the live site.
- Database: Supabase project `RecruiterLink`, ref `ipfjjrngsjixgbmkezzg`,
  London (eu-west-2), organisation LOVELIO. Live database only; there is no
  separate test database yet, so testing touches live data.
- Old data: schema `legacy` in the database holds an untouched, private copy
  of the old site's agency table (`legacy.recruitment_agencies`, 25,640 rows,
  loaded and verified 12 Nov 2026). Build the clean public tables from it
  with migrations. Never expose it through the API or edit it in place.
- Logos: storage bucket `agency-logos` (public read) holds 25,357 logos
  copied from the old site on 12 Nov 2026, each named
  `<agency id>.<jpg|png|gif|webp>` using the agency's id in
  `legacy.recruitment_agencies`. 283 agencies have none: 5 had no logo
  address, 272 pointed at the source's generic placeholder, 2 were SVG
  (deliberately not accepted) and 4 source files no longer exist. Show an
  initials placeholder for those.
- Edge function `copy-legacy-logos` is a retired one-off (it answers 410).
  The owner can delete it in the Supabase dashboard; do not reuse it.
- Migrations: `supabase/migrations/`, one file per migration applied to the
  database, named `<version>_<name>.sql` to match Supabase's own record.
- Old site: repository `brettiredale/RecruiterLink-Live` (archived on GitHub
  13 Nov 2026, read-only) and Vercel project `recruiterlink2`, which no
  longer serves recruiterlink.com. Reference only. Do not change it, and do
  not copy its code across.

## How changes go live

- The site is live. Every code change goes to a branch and its Vercel
  preview and is tested (lint, types, build, and a run of the affected pages).
- Standing approval (owner, 29 Nov 2026): "no more asking for permission
  on things on this project". Claude pushes, merges to `main`, and applies
  tested migrations without asking, then reports what went live. Test each
  migration in a rolled-back run first. Keys, payments and credentials stay
  with the owner.
- Notes-only changes to this file skip the preview: they may go on `main`
  directly. Code changes still go to a branch and preview first.
- The owner is not technical. Explain things in plain language, and give
  click-by-click steps for anything they must do in Vercel, Supabase or
  GitHub.

## Decisions already made by the owner

- Agency logos from the old export are to be copied into our own storage.
- The agencies that claimed a listing or paid on the old site carry over
  with that status. They will need new logins at launch.
- Dropped or held back from the old data: founded year (wrong), guessed
  `info@` emails (kept private, unverified, never shown or mailed),
  scraped testimonials (not republished).
- Old web addresses (`/agencies/<slug>`) must redirect to their new pages.

## Design direction (owner chose concept 5)

- Design canvas with all concepts: https://claude.ai/artifact/Sq6WkJvqxw5ygdNzzTZQWC
  (private to the owner). The owner chose concept 5 as the direction; a
  revised home page and a city page (Madrid) are on that canvas.
- Palette, taken from mention-me.com at the owner's request: navy `#21174B`,
  hot pink `#FF3EB5`, indigo `#4C57E6`, lavender `#EAEBFB`, pale `#F6F7FE`,
  cream `#FFF7D9`, pink tint `#FFE2F4`. Small text never sits white-on-pink
  or pink-on-white (too faint); use navy on pink, or `#C4127F` for small
  pink text.
- Heading font: Plus Jakarta Sans (owner's choice, 12 Nov 2026; they rejected
  Bricolage Grotesque). Body font Inter, small capital labels Space Mono.
- No "I am hiring / I am job hunting" switch: the owner removed it. Home
  headline: "Find the perfect recruitment agency for your next hire or job
  search".
- Home leads with an AI text and voice search, then many featured agencies.
- Premium listing price: $49 USD a month or $490 USD a year. Free listing is
  a card plus a detailed page. Premium adds images, video, team and
  leadership profiles, customer testimonials.
- Premium limits (owner approved 13 Nov 2026): 8 images, 1 video as a
  YouTube or Vimeo link (no video uploads), 12 team profiles,
  6 testimonials.

## Search engine structure (agreed approach)

- Every country, city and city-plus-specialism gets its own fixed address
  with the same content for every visitor. These are the pages that rank.
- The home page may show the visitor's country first (from their IP), but
  only as a personalised section on a page whose core is the same for
  everyone. Never redirect by IP: search engine crawlers mostly visit from
  the US and would never see the other countries.
- Every city with an agency gets a page (owner's requirement), with a city
  photo, all its agencies and a specialism filter.
- Only cities with three or more agencies are submitted to search engines
  (owner's decision, 12 Nov 2026). The rest carry a noindex until they reach
  three. Work this out from live agency counts, never a stored flag, so
  cities qualify by themselves as listings are added. At the time of the
  decision that was 885 of 3,191 cities, holding 89% of agencies.
- City photos are AI-generated (owner's requirement), starting with the 270
  cities that have ten or more agencies. Label each as AI-generated: EU
  rules on realistic synthetic images of real places have applied since
  2 Aug 2026. Service recommended to the owner: fal.ai (one key, several
  models), with a small side-by-side test before the full run. Not yet set
  up; needs the owner's account and key via the secure credential form.

## Rules

- Supabase and Vercel tools are pre-approved in `.claude/settings.json` so
  the owner is not asked each time. That approval cannot be limited to one
  project, and the same account holds the owner's other live businesses.
  Only ever use these tools on Supabase project `ipfjjrngsjixgbmkezzg` and
  Vercel project `recruiterlink`. Never run them against any other project
  without the owner asking for it by name.
- Never commit keys, `.env` files or data exports. Agency and job seeker
  data contains personal details.
- Search engines are allowed since launch: `SITE_INDEXABLE=true` is set on
  the Vercel Production environment only (see `src/lib/site.ts`). Do not
  remove it, or set it on Preview or Development, without the owner's say-so.
- Every public page must be delivered as complete HTML from the server,
  never assembled in the browser. This is the main reason for the rebuild.
- Database changes go through Supabase migrations, never ad hoc edits.
- Before committing: `npm run lint`, `npx tsc --noEmit` and `npm run build`
  must all pass.

## Working on the owner's computer (since 13 Nov 2026)

- The owner now works on this project in the Claude desktop app, in the
  folder `~/recruiterlink`, not in Claude cloud sessions.
- The folder is linked to Vercel project `recruiterlink` (`.vercel/`, not
  committed) and the Vercel CLI is signed in, so Claude can read and change
  the project's settings and environment variables directly (`vercel env`,
  `vercel domains`, and the Vercel connector). Ask the owner before any
  change that affects the live site.
- Supabase: the Supabase connector reaches project `ipfjjrngsjixgbmkezzg`.
  The Supabase CLI is not signed in on this computer.
- Local settings: `vercel env pull .env.local --yes` downloads the
  Development values (the Supabase address and publishable key). The
  Supabase secret key and Resend key are set for Production and Preview
  only, so sign-in emails, logo uploads and form emails do not work locally.
- Run the site with `npm run dev` (also in `.claude/launch.json`).
- `/api/health` reports whether a deployment's Supabase settings work.

## Database

Built from `legacy.recruitment_agencies` by the migrations of 12 Nov 2026.
The public (anyone with the site's key) can read published data and write
nothing; every table has row level security.

- Site reader lock (9 Dec 2026, migration `20261209120000_require_site_reader`):
  the publishable key alone reads nothing. PostgREST runs
  `public.require_site_reader()` before every request and refuses anon and
  authenticated calls without the header `x-recruiterlink-reader` (SHA-256
  checked). Both server clients send it from `RECRUITERLINK_READER_SECRET`
  (Vercel recruiterlink, all environments; `.env.local`). Lovelio's agency
  database sync sends it too (Vercel `lovelio-website2`, Production). Storage,
  Auth and the secret-key client are not affected. Rotate: change both Vercel
  values and the hash in the function together. Off switch:
  `alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';`
- Firewall rule "Linux desktop browsers cannot read agency pages" (9 Dec 2026):
  deny on `/agencies/*` when the user agent contains `X11; Linux`. Added
  for a scraper that runs real Linux Chrome through residential proxies and
  passes the bot challenge. Googlebot, Bingbot, phones and ChromeOS are not hit.

- Public tables: `countries` (242, every inhabited ISO country since
  migration `20261201094858_all_countries`; only the 31 with published
  agencies show on public pages: `listCountries` and `getCountryBySlug`
  filter on `agency_count > 0`, so a country with none 404s; the new-listing
  form and its save action use `getAllCountries`), `cities` (3,165; slug
  unique within its country, optional `photo_path`), `specialisms` (44 fixed
  sectors; name, slug, sort_order), `agencies` (25,640: 25,497 `published`,
  143 `hidden` duplicates that point at the kept one in `duplicate_of`),
  `agency_specialisms`, `slug_redirects` (every old-site slug to the agency
  it should now reach).
- `agencies` columns that matter for pages: `slug` (new, e.g.
  `caroo-manchester`), `legacy_slug`, `website` (always `https://<host>`),
  `domain`, `description`, `introduction`, `logo_path` (file in bucket
  `agency-logos`; null means initials placeholder), `plan` (`free` or
  `premium`), `is_claimed`, `status`. Kept by the database: `is_premium`,
  `sort_name`, `quality_score` (premium 8 + claimed 4 + logo 2 +
  description 1), `search_vector` and `updated_at` (triggers).
- Schema `private` (the API cannot reach it): `agency_private` (unverified
  emails, old plan and status, Stripe ids, claim details, old user ids) and
  the audit tables for the clean-up: `legacy_specialism_map` and
  `specialism_rules` (old labels to specialisms), `legacy_city_map`,
  `legacy_agency_overrides`, `text_cleaning_rules` (removal of the false
  "established in 2020" claims). Helper functions also live there.
- Count views, all live and counting published agencies only:
  `country_stats`, `city_stats` (has `is_indexable`: true at 3 or more
  agencies, never stored), `specialism_stats`, `city_specialism_stats`,
  `country_specialism_stats`, `directory_totals`.
- Search: function `find_agencies(search_query, country_slug, city_slug,
  result_limit, result_offset)`. Tiers: exact name, name starts with,
  a name word starts with, name contains, close name (typo, one-word
  queries), full-text with the rare words in the name, other full-text.
  Premium first within a tier. Names are kept in
  `private.agency_search_names` (trigger on agencies). Typo fixes and word
  rarity come from `private.search_words`; rebuild it after a large import
  with `select private.refresh_search_words();` (about 17 s).
- Search by meaning (stage 3, live 30 Nov 2026): `searchAgencies` embeds
  the query with OpenAI `text-embedding-3-small` at 512 numbers
  (`src/lib/openai.ts`, 1.5 s limit, words alone on failure) and passes it
  as `query_embedding`. The 150 closest agencies within cosine distance
  0.70 join the last tier, mixed with full-text by reciprocal rank fusion.
  Agency fingerprints live in `private.agency_embeddings` (pgvector HNSW);
  triggers mark them `stale` when name, texts, place or specialisms
  change. `/api/cron/embed-agencies` refills them daily at 03:00 UTC
  (`vercel.json`); a full rebuild of 26,643 costs about $0.30.
  `CRON_SECRET` is not set yet, so the route is open (it does nothing when
  all are current).
  The old `search_agencies` is no longer called.
- Sentence reading (stage 4, 30 Nov 2026): when the rules in
  `src/lib/search-query.ts` find no specialism, `planSearch` asks
  `searchReader` (`src/lib/search-reader.ts`) to read the text with
  OpenAI `gpt-6-luna` (`READER_MODEL` in `src/lib/openai.ts`, no
  reasoning, Structured Outputs, 2.5 s limit, `"use cache"` for a week per
  search). It returns agency-name yes/no, place, specialism slug and
  English keywords; `applyReading` keeps only a place that resolves and a
  real specialism, and a place after " in " always wins. Failures fall back
  to the rules. Results then show "Search your exact words instead"
  (`exact=1` skips the reader). About $0.0001 per new search. When OpenAI
  retires the model (see its deprecations page), change `READER_MODEL`.
- Search log (stage 5, 30 Nov 2026): `logSearch` (`src/lib/search-log.ts`)
  writes the first page of each live /search to `private.search_log`
  (query in lowercase, place, specialism, keywords, read by AI, exact,
  result count) with `public.record_search`. Only production, never bots
  or prefetches, no visitor details. A result click sends the search id
  with the card event; `public.mark_searches_clicked` sets `clicked_at`.
  `/api/cron/search-report` (Mondays 07:00 UTC) emails the top searches
  with no results and with results but no click to
  `NOTIFICATION_RECIPIENTS`, then purges rows older than 90 days.
  `public.claim_search_report` lets it send at most once in 6 days, so a
  manual call uses up that week's email.
- To list premium first then by name: `order by is_premium desc, sort_name`.
- Types: `src/lib/database.types.ts` (regenerate after any migration).
- Data layer for pages, `src/lib/data` (import from `@/lib/data`); plain
  async functions with no caching of their own, so call them inside
  `"use cache"` functions or components: `getDirectoryTotals`,
  `listCountries`, `getCountryBySlug`, `listAllCountries`, `listCitiesForCountry`,
  `listIndexableCities`, `getCityBySlugs`, `listSpecialisms`,
  `getSpecialismBySlug`, `listSpecialismsForCity`,
  `listSpecialismsForCountry`, `listAgenciesForCity`,
  `listAgenciesForCountry`, `getAgencyBySlug`, `resolveLegacySlug`,
  `listFeaturedAgencies`, `searchAgencies`, `agencyLogoUrl`. The Supabase
  client is `getSupabaseServerClient()` in `src/lib/supabase/server.ts`.
- Known limits of the old data: "Human Resources" and "Consulting &
  Advisory" are tagged on most agencies (the old site applied them almost
  everywhere), United States cities carry no state, and 8 published
  agencies have no city.

## Site structure

The public pages, built 12 Nov 2026. Addresses are built only in
`src/lib/routes.ts`; the canonical host is `https://recruiterlink.com`
(no www, as the old site used), recorded as `siteUrl` in `src/lib/site.ts`.

- Routes: `/` home; `/countries`; `/<country>`; `/<country>/<city>`;
  `/<country>/<city>/<specialism>`; later pages of a city or city +
  specialism list at `.../page/<n>` (24 agencies a page, premium first);
  `/specialisms` and `/specialisms/<slug>`; `/agencies/<slug>`;
  `/search?q=`; `/for-agencies`; `/about`; `/contact`; `/legal`;
  `/sitemap.xml` (index) with `/sitemaps/<name>.xml`; `/robots.txt`;
  `/llms.txt`; `/opengraph-image`. There is no `/cities` page and no login.
- Country slugs sit at the top level. Fixed pages always win in the router;
  `RESERVED_TOP_LEVEL_SLUGS` in `src/lib/routes.ts` lists the words a
  country can never use, and a test fails if a new folder in `src/app` is
  not on it. Unknown addresses answer a real 404.
- Rendering: every directory page exports `ensureStatic = "navigation"`, so
  it is built once as complete HTML and stored; an address not built yet
  waits for the whole page (so 404s and redirects carry the right status).
  Paging uses `/page/<n>` rather than `?page=` for that reason. Only two
  things run per visit: `/search`, and the home page's directory section,
  which reads Vercel's `x-vercel-ip-country` header (worldwide fallback for
  unknown countries and countries with fewer than 13 agencies for everyone).
- Caching: pages read data only through the cached readers in
  `src/lib/directory.ts` (lifetime one day), tagged as in
  `src/lib/cache-tags.ts`. After data changes call
  `revalidateDirectory(...)` in `src/lib/revalidate.ts`, the one helper for
  refreshing pages (agencies, cities, countries, or everything). The daily
  update connector is not built; it should call this helper.
- Indexability (`src/lib/indexability.ts`, under the `SITE_INDEXABLE`
  switch): countries and cities need 3 agencies. City + specialism pages
  need at least 3 agencies, fewer than the city and a non-generic sector.
  Agency pages need a city, a web address and 80 visible characters of
  description. Agency sitemaps prioritise these complete listings from the
  new site and those claimed by agencies. Other complete imports are still
  indexable through directory links. For unclaimed imports we omit the old
  tag-generated introductions on the public site. Failed source summaries
  also lose external links and EmploymentAgency markup. We remove stale
  headcount, financial and registry claims from imported descriptions.
  After refreshing old listings run
  `node --env-file=.env.local scripts/check-imports.mjs --refresh` to
  regenerate duplicate signatures. The script reads published listings only
  and prints aggregate counts. Editing a duplicate releases it individually.
  List pages 2 and up, `/search`, `/legal` and the generic specialisms' pages
  are noindex, follow, each with its own canonical. Sitemaps list only
  indexable pages; robots.txt names the sitemap only when the switch is on.
- Generic specialisms: `GENERIC_SPECIALISM_SLUGS` in
  `src/lib/specialisms.ts` ("human-resources", "consulting-advisory").
  Shown last, not used as an agency's tags when it has others, left out of
  popular searches and FAQ answers, noindex. Headings such as "IT
  recruitment agencies in Madrid" come from the helpers in the same file.
- Old-site addresses (`src/lib/legacy-redirects.ts`): fixed patterns are
  permanent redirects in `next.config.ts`; `/recruiters-in/<location>[/
  <specialization>]` is resolved against the database by route handlers;
  `/agencies/recruitment-...` is looked up in `slug_redirects` by the
  agency page. The www host redirects to the bare domain.
- Search (`src/lib/search-query.ts`): plain rules, no AI. The text after
  the last " in " is tried as a city or country; what is left is matched to
  a specialism or searched as keywords with `find_agencies`.
- Forms: `/for-agencies` and `/contact` store requests in
  `public.listing_requests` (the public can insert and nothing else; a
  trigger allows 3 an hour per email and 200 an hour in all; a hidden
  honeypot field drops bots). Nobody is notified: the owner reads the table
  in Supabase. Payments and logins do not exist.
- City photos: `CityHero` shows `cities.photo_path` from bucket
  `city-photos` with the "AI-generated image" label, else a gradient.
- Tests: `npm test` (Node's built-in runner, no extra packages) covers
  routes and reserved words, specialism wording, indexability, search
  parsing, redirect mapping, FAQ text and form validation. Files tested
  this way import each other with the `.ts` ending.
- Structured data: Organization + WebSite (home), BreadcrumbList (inner
  pages), ItemList (lists), EmploymentAgency (agency pages), FAQPage. Only
  database facts; no ratings, reviews, founding years or staff numbers.

## City photos (status 29 Nov 2026, after third run)

- Storage bucket `city-photos` (public read, JPEG/WebP, 1.5 MB limit, no public write or list) holds AI-generated photos named `<city id>.jpg` (1600x900), recorded in `cities.photo_path`.
- Every city with ten or more published agencies has a photo (282 cities in all have one). The third run (29 Nov 2026, on the owner's computer) added 33 cities and redid Montreal, Allentown and Edison: 39 requests to `fal-ai/nano-banana-pro`, about $6.60 of an agreed $10 budget. Do not generate more without a top-up AND an agreed budget.
- Cost: budget about 17 cents an image ("1K", web search on, about 17 seconds each). Never use FLUX 3. Three requests in the third run broke mid-download (IncompleteRead) and were retried; count them as billed.
- About 70 photos are still FLUX 3, the rest nano-banana-pro. Auckland, Amersfoort, Sharjah and Baltimore were cropped by hand (wrong bridge, white borders, a brand sign). Small-town and suburb images are plausible for the region, not verified views.
- Edge function `upload-city-photo` is a retired one-off (answers 410). Its working source is kept at `supabase/functions/upload-city-photo/working-source.reference.ts.txt`. To run again: make a random token, deploy the working source with its SHA-256 hash (verify_jwt on, call it with the legacy anon JWT plus `x-job-token`), upload, then deploy the stub again. No secret key is needed.
- Scripts are in `scripts/city-photos/` (`gen2.py` is the capped nano-banana-only generator; `meta.py` holds prompts and region hints). `gen2.py` sends no fal.ai key: add `Authorization: Key <key>`. On the owner's computer the key is in `~/.config/recruiterlink/fal.key` (never in the repo). `cities.json` is not in the repo: build it from the database.
- Cities have a region (`cities.region_id`); use it, not the hints in `meta.py`. `meta.py` says Arlington is in Texas, but city 3168 is Arlington, Virginia.
- City pages cache for a day, so new photos appear on the next deploy or within a day. Vercel's cache-tag purge answers "CDN Cache Namespace not found" for this project.

## Launch (owner's go-ahead given 12 Nov 2026)

- The owner reviewed the site and asked for it to go live on recruiterlink.com and for the remaining city photos to be finished (once they top up fal.ai).
- (History: before 13 Nov 2026, in cloud sessions, Claude could not change Vercel settings. That no longer applies; see "Working on the owner's computer".) The owner did three things in Vercel: add `SITE_INDEXABLE=true` (Production only) to project `recruiterlink`, redeploy, then move `recruiterlink.com` and `www.recruiterlink.com` from project `recruiterlink2` to `recruiterlink`. After that, confirm with `/api/health`, `/robots.txt` (must allow and name the sitemap) and a legacy agency address on the real domain.
- Once live, the "from launch day" rule applied: changes went to a preview and waited for the owner's approval. Replaced on 29 Nov 2026 by the standing approval (see "How to work"): test on a preview, then merge without asking.
- Still owed after launch: a notification when the form is used, a separate test database, payments, logins, the bot connector, the AI part of search, and the Firecrawl content refresh the owner asked about.
- Form notifications (owner's instruction, 12 Nov 2026): every agency sign-up and contact request is stored in `public.listing_requests` and then emailed to `brett@recruiterlink.com` and `brettiredale@gmail.com` through Resend (`src/features/requests/notify.ts`, sender `notifications@recruiterlink.com`, domain verified in Resend). It needs `RESEND_API_KEY` in Vercel (the owner adds it; Claude cannot). Without the key the request is still stored and a warning is logged. DNS for recruiterlink.com is at Namecheap BasicDNS (moved off Cloudflare 12 Nov 2026); the mailbox runs on MXroute.
- LAUNCHED 12 Nov 2026: recruiterlink.com now serves this project (domain moved in Vercel by the owner, `www` redirects to the bare domain, `SITE_INDEXABLE=true` on Production). Verified on the real domain: robots.txt allows crawling and names the sitemap, `/api/health` is ok, an old `/agencies/recruitment-...` address lands on the new agency page with `index, follow` and the right canonical. The "from launch day" rule then applied: code changes went to a branch and its Vercel preview and waited for the owner's approval before reaching `main`. Since 29 Nov 2026 the standing approval replaces it: changes still go to a branch and preview first, then Claude merges without asking.
- Branded emails (owner approved 12 Nov 2026, live): every system email is built by `renderEmail` in `src/lib/email/template.ts` (tables, inline styles, Arial, no images, a plain-text copy alongside; header is the wordmark as text, "Recruiter" white and "Link" in the logo pink `#EE1E80` on navy). Use it for every future email. Each form now sends two emails: the notification to the owner's two addresses, and a confirmation to the person who filled in the form (replies go to `brett@recruiterlink.com`).
- Stripe (account Magic Hire Technologies, live; read back 12 Nov 2026): one product `prod_VcGWJLqazg5MzC` "RecruiterLink Premium" with prices `price_1Ub1zeAuVFaJ0APtBChvitAJ` ($49 a month) and `price_1Ub22WAuVFaJ0APtUHkJeyrU` ($490 a year), created by the owner. Claude can read Stripe through the session's key but must not create or change anything there; the owner does that by hand. Payments are not built yet.

## Agency accounts (built 12 Nov 2026; owner approved and live the same day)

- The owner chose nothing explicitly between sign-up designs A/B/C but said "please build" after A ("one box") was recommended; A is what is built.
- Sign-in has no passwords. `/account/sign-in` takes a work email; the server creates a one-time code with the Supabase admin API (`generateLink`, type `magiclink`, which also creates the account on first use) and emails it with Resend in the branded layout. The person types the 8-digit code, or presses the email's button, which lands on `/account/confirm` and needs one more press (company email scanners open links and would use them up). Both are checked with `verifyOtp({ type: "email" })`. Limits: 5 emails an hour per address, 15 per visitor, 400 in all; 8 code attempts an hour per address.
- Needs `SUPABASE_SECRET_KEY` in Vercel (Production and Preview). Without it sign-in says it is not switched on. The secret key is used only in `src/lib/supabase/admin.ts` for sign-in codes, logo files, blog image files and (later) payments, always after the caller has been confirmed (the session client for people, the database's key check for the blog API).
- Sessions: `@supabase/ssr` cookies. `src/proxy.ts` runs only for `/account*` and `/admin*`, renews the session and sends signed-out visitors to sign-in. `getSupabaseSessionClient()` (`src/lib/supabase/session.ts`) acts as the signed-in person. Account pages are noindex, disallowed in robots.txt and never cached.
- Claiming: a listing belongs to whoever confirms an email address on the same domain as the listing's website (`agencies.domain`, exact match). If exactly one unmanaged listing is on the domain it is claimed at sign-in; otherwise the account page lists the matches to choose from. If a colleague already manages it, a request goes to the owners to approve. Personal addresses (Gmail and similar; list in `private.personal_email_domains`) can sign in but claim nothing: they send their agency's details and a site admin links them by hand. Since 17 Dec 2026 those requests are listed at `/admin/review` under "Claim requests" (`ClaimRequests.tsx`, `admin_list_claim_requests`, `admin_settle_claim_request`; `listing_requests.handled_at` and `decision`): approve links and emails the person; turning down emails them only if a reason is typed. Before that they were only emailed to the owner.
- New agencies (domain not listed): a form at `/account/new-listing`; the website must be on the email's domain; stored in `public.listing_submissions` and held until the site admin publishes it at `/admin/review` (which creates the city if new, the agency and the ownership, then refreshes every page). The sign-in code is 8 digits (the Supabase project setting). The Firecrawl/AI auto-fill of the listing text is not built yet (the logo is, see below); its keys are in Vercel (see "AI service").
- Admin (owner's instruction 13 Nov 2026, to match the Brainy sites): everything for running the site is under `/admin`, open only to `brettiredale@gmail.com` (the one row in `private.site_admins`; `brett@recruiterlink.com` was removed and is now an ordinary account that still manages `the-recruiter-link` and still gets the form notification emails). Signed-out visitors to any `/admin` page go to `/admin/sign-in` (same 8-digit code sign-in, worded for the admin, `next=admin` carried through the code and the email's button so it returns to `/admin`); anyone signed in with another address sees "not the administrator's account" and a sign-out. `requireAdmin()` in `src/features/admin/guard.ts` guards every admin page; every `admin_*` database function checks again. The listing review page is `/admin/review`; `/account/review` redirects there (older emails link to it).
- New-listing logos (owner approved, live 13 Nov 2026): after `submitNewListing` replies, `after()` runs `lookForSubmissionLogo` (`src/features/account/submission-logo.ts`): Firecrawl v2 `branding` read of the agency's website first, then logo.dev (`LOGO_DEV_PUBLISHABLE_KEY`, the public `pk_` key, Production and Preview). `logo-finder.ts` refuses favicons (<48 px), photos (>250 colours), and white logos invisible on white; every logo is redrawn as a square PNG (512 px, ≤1 MB) and stored as `<submission id>-<timestamp>.png` in `agency-logos`. Columns `logo_path`, `logo_source`, `logo_checked_at` on `listing_submissions` (migration `20261113164304_submission_logos`); `set_submission_logo` is secret-key only; trigger `listing_submissions_carry_logo` copies the logo to the agency on approval; turning a listing down deletes the file. `/admin/review` shows the logo, its source, and a "Look for a logo again" button. Tested on 7 agency sites (all found); the signed-in review page and a real sign-up were not tested by Claude.
- Editing: introduction (300), description (80 to 4,000), up to 8 specialisms, and the logo (PNG/JPEG/WebP up to 1 MB, checked by content, stored as `<agency id>-<timestamp>.<ext>` in `agency-logos`). Name, website and location are changed by the team only. About 1,050 old listings carry more than 8 specialisms and must untick some to save.
- Database: tables `agency_members`, `agency_access_requests`, `listing_submissions` (people read only their own rows; nobody writes directly). Every change goes through functions that take the caller from the session: `my_account`, `my_listing`, `claim_listing`, `claim_single_match`, `decide_access_request`, `update_my_listing`, `submit_new_listing`, `admin_*`; and for the server's secret key only: `allow_login_email`, `allow_code_attempt`, `set_agency_logo`, `agency_owner_emails`. The Supabase security advisor warns that signed-in users can run these; that is intended, each checks the caller itself.
- Code: `src/features/account/` (actions, data, emails, validation with tests, forms) and `src/app/account/`. Shared email code moved to `src/lib/email/` (`template.ts`, `send.ts`).
- Tested 12 Nov 2026 on a local copy with a real sign-in as `brett@recruiterlink.com` (that account now exists and owns the listing `the-recruiter-link`): link confirmation, automatic claim, the account, editor and review pages, a refused and a successful save, sign-out. Database rules tested with pretend users in a rolled-back run. Then tested on the Vercel preview with the secret key in place: the sign-in email arrives in the branded design, a wrong code is refused, the email's button signs in, and logo upload, replace and remove work (a fake image is refused). Not tested by Claude: typing a correct code (Claude cannot read the mailbox; the owner tried the preview before approving), and the emails for access requests, new listings and review decisions, which need a second person or a new agency.
- Still to build: the Firecrawl/AI auto-fill.
- Microsoft 365 quarantine (3 Dec 2026): j.stravers@sire-search.com never saw two sign-in codes that Resend reports as "delivered". Delivered only means Microsoft accepted them; the company's filter then quarantined them (not junk). The code screen now says so and points to /contact. `/admin/sign-in-link` (site admin only, `src/features/admin/sign-in-link-actions.ts`) makes the same one-time `/account/confirm` link the email carries, for the admin to send from their own mailbox; it expires like the code (about an hour). To check delivery, list emails in Resend with the Brainy `.env.local` key (same Resend account). The SIRE listing `sire-life-sciences` (Leiden) was created by hand for that request; it is claimed automatically at their first sign-in.

## Premium listings (live 17 Nov 2026)

- After a claim, `src/features/account/actions.ts` sends the agency to `/account/listings/<id>/premium?claimed=1` (free vs Premium side by side, four benefit cards, their real place in the city list via `listing_position`). Skip link always visible.
- Checkout: `src/features/premium/actions.ts` (`startPremiumCheckout`, `openBillingPortal`) over `src/lib/stripe.ts` (fetch, no SDK, API version pinned `2026-05-27.dahlia`). Prices on prod_VcGWJLqazg5MzC: $49/month `price_1Ub1zeAuVFaJ0APtBChvitAJ`, $490/year `price_1Ub22WAuVFaJ0APtUHkJeyrU`. Every session sends `managed_payments[enabled]=false`. Return page `/premium/done` reads the session back.
- Webhook `/api/stripe/webhook`: verifies `STRIPE_WEBHOOK_SECRET` (503 while unset), reads the subscription back from Stripe, then `set_agency_premium_from_stripe` sets `agencies.plan`. Events: checkout.session.completed and customer.subscription.created/updated/deleted/paused/resumed. Endpoint is set up by the owner in Stripe; Claude never changes Stripe.
- Content: migration `20261117150806_premium_listings` (agency_videos, agency_photos, agency_team_members, agency_testimonials; bucket `agency-media`). Limits 1 video, 8 photos (2 MB), 12 team, 6 testimonials. Write functions (`set_my_video`, `add_my_photo`, `add_my_team_member`, `add_my_testimonial`, `remove_my_premium_item`, `my_premium_content`) check membership and plan: call them with the session client. Public read only while published + premium. Editor `PremiumEditor.tsx` on the listing page; public sections `PremiumShowcase.tsx` on `/agencies/<slug>`.
- Given Premium (Grok Bot `set_agency_premium`, e.g. Lovelio clients) and paid Premium live side by side: `set_agency_premium_from_stripe` never turns off a listing with `premium_comped_at` set (migration `20261117163027`), and the listing page shows "Manage billing" only when the listing has a Stripe customer.
- Tested: database rules with a pretend member in a rolled-back run (free refused, limits, non-member refused, lapse hides content), webhook signature refusal on the preview, signed-out redirects; the owner tried the signed-in flow on the preview. Not tested: a real payment, the webhook with its secret, the public showcase with real content.

## Visitor statistics

- Plausible (owner's account, added at the owner's request 12 Nov 2026): the script `https://plausible.io/js/pa-M4OyjrooNNHgCJBNLSh4m.js` is loaded by `Analytics` in `src/app/layout.tsx`, only when `VERCEL_ENV` is `production`, so previews and local runs are not counted. It sets no cookies, so no cookie banner is needed for it.
- Agency card views and clicks (built 17 Nov 2026; owner approved and live the same day, commit 90debf7): `TrackCards` (`src/components/TrackCards.tsx`) wraps the agency cards on search results, city pages, country pages, the home page and the "similar agencies" list on an agency page. A view = a card at least half on screen; a click = a press on it (middle-click too). Each counts once per card per page address. The browser sends batches to `/api/card-events`, which drops robots by user agent and refuses other sites, and writes only when `VERCEL_ENV` is `production` (previews answer with the header `X-Card-Events: not-counted`). Daily totals per agency and place live in `private.agency_card_stats` (migration `20261117145241_agency_card_stats`), written by `record_card_events` (service role only). The admin page `/admin/listings` searches every listing and shows views, clicks and click rate by period and place, through `admin_agency_card_stats` (site admins only). Not rate limited: a determined script could inflate a card's numbers.

## Bing and AI assistants (built and live 15 Nov 2026, owner approved; commit 0915146)

Step 1 of the owner's 5-step traffic plan. Steps 2 to 5 are not approved yet.

- `robots.txt` (`src/app/robots.ts`) names 12 AI crawlers (`AI_CRAWLERS`) in their own group. A named group replaces the `*` group for that crawler, so it carries the same `DISALLOW` list. Change both together.
- `/llms-full.txt` (`src/app/llms-full.txt/route.ts`): the long guide for AI assistants, about 567 KB. It lists the same pages as the sitemaps (every indexable country, city and city + specialism page, with real agency counts), the home FAQ and up to 40 published articles in full. `/llms.txt` links to it.
- IndexNow (Bing, Yandex, Seznam, Naver; Google does not take part): the key is `INDEXNOW_KEY` in `src/lib/indexnow.ts`, served at `/indexnow-key.txt`. It is public by design, not a secret. `announcePages(paths)` pings after the response and only when the site is indexable (production). It runs when a listing is saved or approved (`src/features/account/actions.ts`) and when an article is published or changed (`src/features/blog/bot.ts`, `admin-actions.ts`). A new page type must call it too.
- `node scripts/indexnow-sitemap.mjs` sends every sitemap address in one go (`--dry-run` only counts). First run 15 Nov 2026: 30,848 addresses in 4 batches, all accepted. The first batch got HTTP 403 because Bing had not yet read the new key file; sending it again a minute later got 200. Run the script again after a bulk change to many pages.
- Bing Webmaster Tools: the `msvalidate.01` tag is in the page head (`metadata.verification` in `src/app/layout.tsx`), the same code as the owner's other sites. The owner still has to add recruiterlink.com there and submit `https://recruiterlink.com/sitemap.xml`.
- Plausible "AI Referral" event (`AI_REFERRAL_JS` in `src/app/layout.tsx`): sent once per visit when the visitor comes from ChatGPT, Gemini, Copilot, Perplexity or Claude (by `utm_source` or referrer), with the property `source`. Paid clicks are left out. The owner still has to add the custom event goal "AI Referral" in Plausible, or the events are not shown.
- Tested: lint, types, 100 unit tests, production build; robots, key file, head tag and guide on a local production build and on the live site; 60 of 60 sampled guide links answer 200; the event code against 9 sample visits. Not tested: the automatic ping on a real listing edit or article publish, and the Plausible event in a real browser (both run on production only).
- Local build trap: on a Mac with many cores `npm run build` fails with "Could not load specialisms: canceling statement due to statement timeout". 13 build workers overload the `specialism_stats` view (about 450 ms alone) past the anon role's 3 second limit. Vercel builds are fine. For a local build add `cpus: 4` under `experimental` in `next.config.ts` for that run, then `git checkout next.config.ts`.

## Blog, admin area and Grokbot connector (built 13 Nov 2026; owner approved and live 13 Nov 2026 together with the admin sign-in)

The owner asked for a blog in the same format, structure and design as the Brainy job boards' blogs (repo `brettiredale/brainy`: `app/blog`, `components/blog`, `components/admin/BlogPostEditor.tsx`, `lib/mcp`), with images and video, an admin section, and an MCP + API so Grokbot can post, edit and remove articles. Same structure as Brainy, drawn in RecruiterLink's own palette and fonts.

- Public pages: `/blog` (cards: cover 16:9 or brand panel, date, reading time, title, summary, "Read article"; 24 a page, later pages at `/blog/page/<n>`, noindex), `/blog/<slug>` (breadcrumbs, title, date, reading time, byline (author or RecruiterLink), cover, summary as lead, article, topic tags, an agency search box where Brainy has its subscribe box, "More from RecruiterLink"). BlogPosting + BreadcrumbList + ItemList JSON-LD. Home page shows "Latest articles" above the FAQ (nothing until a post exists); footer links Blog; sitemap file `blog` (only when posts exist); llms.txt lists the latest 30. An old slug redirects (308) to the post's new slug.
- Not built from Brainy: the blog subscribe box (Brainy's uses its job-alert emails; RecruiterLink has no newsletter yet) and author pages.
- Articles are one markdown text (`src/features/blog/markdown.ts`, same renderer as Brainy): raw HTML is escaped, links/images limited to https/http/mailto/site paths, a YouTube or Vimeo link alone on a line becomes a player, `![alt](url "caption")` gives a captioned picture, tables scroll on phones.
- Database (migrations `20261113092024_create_blog`, `20261113092349_add_blog_word_count`): `public.blog_posts` (public reads published rows, never `created_by`/`updated_by`), `public.blog_slug_redirects` (kept by a trigger), `private.blog_post_archive` (full copy of every deleted post, to restore by hand), `private.api_keys` (SHA-256 of each key only) and `private.api_key_calls` (rate limits: 120 reads/min, 30 writes/min, 600 writes/day per key). Writes only through functions: `admin_*` (signed-in site admin, `private.site_admins`) and `bot_*` (the raw API key is passed in and checked by the database on every call; granted to anon on purpose, the key is the credential). Storage bucket `blog-images` (public read, 8 MB, PNG/JPEG/WebP/GIF, no SVG, written only with the secret key after the caller is confirmed).
- Admin area `/admin` (the site admin only, see "Admin" under Agency accounts: signed out or another address goes to `/admin/sign-in`; noindex, robots disallow, proxy keeps the session): overview, `/admin/blog` (all posts with filters), `/admin/blog/new` and `/admin/blog/<id>` (editor: toolbar, Google Docs paste conversion, picture upload by button/paste/drop with in-browser shrinking to 2,400 px, picture from address with description and caption, YouTube/Vimeo, live preview, draft/published, date, cover with description, Ctrl+S, unsaved-changes warning, delete with confirmation), `/admin/connect` (make, list and revoke Grokbot keys; the key and connector address are shown once). The account page links to it for admins. The old site's `/admin/*` redirect to the home page was removed so the new admin area works.
- Grokbot: MCP at `/api/mcp/<key>` (key in the address, for Grok) or `/api/mcp` with `Authorization: Bearer <key>`. Tools: get_site_overview, list_blog_posts, get_blog_post, create_blog_post, update_blog_post, delete_blog_post (needs confirm_slug), upload_blog_image. The standing brief is `src/features/mcp/instructions.ts`. The same actions as REST at `/api/v1/blog/posts[/<slug>]` and `/api/v1/blog/images`, described at `/api/v1/openapi.json`. Both doors call `src/features/blog/bot.ts`.
- Caching: blog readers are `"use cache"` tagged `blog`; every write calls `refreshBlog()` (`revalidateTag("blog", { expire: 0 })`) so changes show at once. `getSupabaseServerClient()` now fetches with `cache: "no-store"`: without it the framework also kept raw database answers for 15 minutes under no tag, so a page rebuilt straight after a change could be rebuilt from the old answer and stored again (found while testing; it affected directory pages too).
- Tested 13 Nov 2026 on a local production build against the live database with a temporary key (deleted afterwards, with all test posts): every MCP tool and REST call including errors (bad/revoked key, rate limit, short article, duplicate slug, http cover, wrong confirm), slug redirect, draft hidden, unpublish, immediate refresh of post/list/home, sitemap, llms.txt, phone and desktop layouts; the editor in a real browser on a temporary page (typing, toolbar, every pop-up, Google Docs paste, preview, validation, signed-out save keeps the text). Database rules tested with pretend users in rolled-back runs. Not testable from Claude's sandbox: storing image files (needs the secret key, only on Vercel) and signing in to the admin pages (the code goes to the owner's inbox). Check both on the Vercel preview.


## AI service (owner's choice 13 Nov 2026)

- The owner chose OpenAI, not Anthropic, for every AI feature here (listing auto-fill, the Firecrawl content refresh, the AI part of search). In their words: "I prefer to use OpenAI where possible." Use a small, low-cost OpenAI model. There is no `ANTHROPIC_API_KEY` and none is wanted.
- Keys in Vercel project `recruiterlink` (added by the owner 13 Nov 2026, each its own `RecruiterLink` key, Sensitive, Production and Preview): `FIRECRAWL_API_KEY`, `OPENAI_API_KEY`. The OpenAI key sits in its own OpenAI project with a monthly budget limit.

## Open questions from the cloud handover (13 Nov 2026)

Carried over from `HANDOVER-open-questions.md` on branch `handover-open-questions`. Take the owner through them one at a time and update this list.

1. Premium limits: ANSWERED (see Design direction).
2. Firecrawl and AI keys: ANSWERED (see AI service).
3. Stripe keys in Vercel: ANSWERED. `STRIPE_SECRET_KEY` (Sensitive, Production and Preview) added 13 Nov 2026 = restricted key `recruiterlink-vercel` on Magic Hire Technologies (acct_1UBJbnAuVFaJ0APt), Stripe's "Recurring subscriptions and billing" template. The `RecruiterLink` key tagged Agent is Claude's read-only key, not the site's. `STRIPE_WEBHOOK_SECRET` is added when the webhook route is built. Every Checkout Session must pass `managed_payments: { enabled: false }` (Managed Payments is on by default on this account).
4. Test rows: ANSWERED. The owner said delete; the 3 rows in `public.listing_requests` (email `claude-form-test@example.com`) were deleted 29 Nov 2026, leaving 7 real requests.
5. City photos: ANSWERED. The owner topped up fal.ai with a $10 budget; on 29 Nov 2026 the 33 missing cities got photos and Montreal, Allentown and Edison were redone (about $6.60).
6. Logo pink vs button pink: ANSWERED. On 29 Nov 2026 the owner chose to leave them as they are (logo `#EE1E80`, buttons `#ff3eb5`). Revisit only in a rebrand.
7. Social sharing image: ANSWERED. On 29 Nov 2026 it was switched to the new logo. `src/app/opengraph-image.tsx` now draws the logo shapes exported from `src/components/Wordmark.tsx`, so both stay in step.
8. Plausible: ANSWERED. On 29 Nov 2026 the owner confirmed a live visit shows in the Plausible dashboard.
9. Live sign-in: ANSWERED. On 29 Nov 2026 the owner signed in on the live site with the email code; it worked.
10. Contact form confirmation: ANSWERED. On 29 Nov 2026 the owner sent a test through /contact; the "We have received your request" email landed in the Gmail inbox. SPF (send.), DKIM (resend._domainkey) and DMARC (p=none) are in place.
11. Search Console sitemaps: ANSWERED. Google had read only `sitemap.xml` (12 Nov 2026), not the child sitemaps. On 29 Nov 2026 `sitemap.xml` and all 9 child sitemaps under `/sitemaps/` were submitted as full URLs (the property is a domain property, so `https://recruiterlink.com/...` is required). All 10 show Success; 32,380 pages discovered. Home page indexing was re-requested. Check the Pages report again about 6 Dec 2026; indexing takes weeks.
12. Separate test database: ANSWERED. On 29 Nov 2026 the owner chose to leave it as is: no test database, testing stays on live data with care (delete test rows after, use rolled-back runs). For a risky schema change, offer a short-lived Supabase branch ($0.01344 an hour on the Pro plan, starts with no data) and delete it after; ask the owner first. A permanent second project costs $10 a month.
13. Supabase permission: ANSWERED. The connector covers all 15 projects in the LOVELIO organisation, not only RecruiterLink. On 29 Nov 2026 the owner chose to set the Supabase tools that change things (including `execute_sql`, `apply_migration`, branch, project and edge-function tools) to "Needs approval" in the Claude app; read-only tools stay "Always allow". The owner changes this setting; Claude never changes its own permissions. The app may still prompt per call; the standing approval (see "How to work") covers the decision itself.
