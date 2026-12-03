/**
 * Every public address of the site is built here, so links, canonical
 * addresses, sitemaps and redirects can never disagree.
 */

/** Agencies shown per page on city and city + specialism pages. */
export const AGENCIES_PER_PAGE = 24;

/**
 * First path segments that belong to fixed pages. Country pages live at the
 * top level (`/spain`), so a country must never be given one of these as its
 * slug. Fixed routes always win over `/[country]` in the router; the country
 * page also refuses these words itself, and a test checks that every folder
 * in `src/app` is listed here.
 */
export const RESERVED_TOP_LEVEL_SLUGS = [
  "about",
  "account",
  "admin",
  "agencies",
  "api",
  "blog",
  "contact",
  "countries",
  "for-agencies",
  "indexnow-key.txt",
  "legal",
  "llms-full.txt",
  "llms.txt",
  "opengraph-image",
  "recruiters-in",
  "recruitment-agency-events",
  "robots.txt",
  "search",
  "sitemap.xml",
  "sitemaps",
  "specialisms",
  // Not routes today, but kept free for later or used by the framework.
  "_next",
  "cities",
  "favicon.ico",
  "login",
  "page",
  "sitemap",
  "styleguide",
] as const;

const reserved = new Set<string>(RESERVED_TOP_LEVEL_SLUGS);

/** True when a first path segment can never be a country. */
export function isReservedTopLevelSlug(slug: string): boolean {
  return reserved.has(slug.toLowerCase());
}

/** The only shape a slug can have: lowercase letters, digits and hyphens. */
export function isValidSlug(slug: string): boolean {
  return slug.length <= 120 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export const homePath = "/";
export const countriesPath = "/countries";
export const specialismsPath = "/specialisms";
export const searchPath = "/search";
export const forAgenciesPath = "/for-agencies";
export const registerInterestPath = "/for-agencies#register";

// Agency accounts. Private pages: never indexed, never in a sitemap.
export const accountPath = "/account";
export const signInPath = "/account/sign-in";
export const confirmSignInPath = "/account/confirm";
export const newListingPath = "/account/new-listing";

export function accountListingPath(agencyId: string): string {
  return `/account/listings/${agencyId}`;
}

/** The Premium pitch, shown straight after a claim and from the editor. */
export function premiumUpsellPath(agencyId: string): string {
  return `/account/listings/${agencyId}/premium`;
}

/** Where Stripe Checkout returns to after a Premium payment. */
export function premiumDonePath(agencyId: string): string {
  return `/account/listings/${agencyId}/premium/done`;
}

export function countryPath(countrySlug: string): string {
  return `/${countrySlug}`;
}

export function cityPath(countrySlug: string, citySlug: string): string {
  return `/${countrySlug}/${citySlug}`;
}

export function citySpecialismPath(
  countrySlug: string,
  citySlug: string,
  specialismSlug: string,
): string {
  return `/${countrySlug}/${citySlug}/${specialismSlug}`;
}

export function specialismPath(specialismSlug: string): string {
  return `/specialisms/${specialismSlug}`;
}

export function agencyPath(agencySlug: string): string {
  return `/agencies/${agencySlug}`;
}

export function searchResultsPath(query: string): string {
  return `/search?q=${encodeURIComponent(query).replace(/%20/g, "+")}`;
}

/**
 * Address of a page of a long list. Page 1 is the list's own address;
 * later pages add `/page/N`, so every page is a fixed address that can be
 * built once and cached like any other page.
 */
export function pagedPath(basePath: string, page: number): string {
  return page <= 1 ? basePath : `${basePath}/page/${page}`;
}

/**
 * Reads the `N` of a `/page/N` address. Returns null unless it is a whole
 * number from 2 upwards written without padding ("2", not "02" or "2.0"):
 * page 1 lives at the list's own address, and each page has one address.
 */
export function parsePageSegment(segment: string): number | null {
  if (!/^[1-9][0-9]{0,5}$/.test(segment)) return null;
  const page = Number(segment);
  return page >= 2 ? page : null;
}

// The blog.
export const blogPath = "/blog";

export function blogPostPath(slug: string): string {
  return `/blog/${slug}`;
}

/** Page N of the blog's list (page 1 is /blog itself). */
export function blogPagePath(page: number): string {
  return pagedPath(blogPath, page);
}

// The admin area (site admins only). Private: never indexed or in a sitemap.
export const adminPath = "/admin";
/** Where the admin signs in. Signed-out visitors to any /admin page land here. */
export const adminSignInPath = "/admin/sign-in";
/** New listings waiting to be published (moved here from /account/review). */
export const reviewPath = "/admin/review";
export const adminBlogPath = "/admin/blog";
export const adminNewPostPath = "/admin/blog/new";
export const adminConnectPath = "/admin/connect";
/** Every listing with its card views and clicks. */
export const adminListingsPath = "/admin/listings";
/** Makes a one-time sign-in link the admin sends from their own mailbox. */
export const adminSignInLinkPath = "/admin/sign-in-link";

export function adminPostPath(id: string): string {
  return `/admin/blog/${id}`;
}

/** The recruitment agency events page (Lovelio widget). */
export const recruitmentAgencyEventsPath = "/recruitment-agency-events";
