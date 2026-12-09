/**
 * Settings the site needs in order to run. Real values live in Vercel;
 * `.env.example` lists them. Each is read lazily, so a missing value fails
 * with a clear message at the point of use rather than an obscure error later.
 */
function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing setting ${name}. Add it in Vercel under Settings > Environment Variables, or in .env.local for local work.`,
    );
  }
  return value;
}

// Each variable is named in full so the framework can make it available
// to browser code as well as the server.
export function getSupabaseConfig() {
  return {
    url: required(
      "NEXT_PUBLIC_SUPABASE_URL",
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
    publishableKey: required(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
  };
}

/**
 * Site reader secret. The database answers the publishable key only when this
 * travels with it as the `x-recruiterlink-reader` header (see
 * `public.require_site_reader`), so the key that ships to every browser
 * cannot download the directory on its own. Server only; never give it a
 * NEXT_PUBLIC_ prefix.
 */
export function getSiteReaderHeaders(): Record<string, string> {
  const secret = process.env.RECRUITERLINK_READER_SECRET;
  return secret ? { "x-recruiterlink-reader": secret } : {};
}

/**
 * The Supabase secret key. Server only: it can do anything in the database,
 * so it is never sent to a browser and is used for just three jobs (creating
 * sign-in codes, storing logo files, and recording payments).
 */
export function getSupabaseSecretKey(): string {
  return required("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY);
}

export function hasSupabaseSecretKey(): boolean {
  return Boolean(process.env.SUPABASE_SECRET_KEY);
}

/** Firecrawl key, for reading an agency's website. Server only; null when not set. */
export function getFirecrawlKey(): string | null {
  return process.env.FIRECRAWL_API_KEY || null;
}

/**
 * logo.dev publishable key (starts "pk_"). logo.dev treats it as public, but
 * it is only used on the server here, to fetch a logo once and store a copy.
 */
export function getLogoDevKey(): string | null {
  const key = process.env.LOGO_DEV_PUBLISHABLE_KEY;
  return key?.startsWith("pk_") ? key : null;
}

/**
 * Stripe secret key (a restricted key starting "rk_"). Server only. Used to
 * start Premium checkouts, read their result and open the billing portal.
 */
export function getStripeSecretKey(): string {
  return required("STRIPE_SECRET_KEY", process.env.STRIPE_SECRET_KEY);
}

/** Signing secret of the Stripe webhook endpoint ("whsec_..."). Server only. */
export function getStripeWebhookSecret(): string {
  return required("STRIPE_WEBHOOK_SECRET", process.env.STRIPE_WEBHOOK_SECRET);
}

/**
 * OpenAI key, for search by meaning (text-embedding-3-small). Server only;
 * null when not set, and search then works on words alone.
 */
export function getOpenAIKey(): string | null {
  return process.env.OPENAI_API_KEY || null;
}

/**
 * Secret that Vercel Cron sends as "Authorization: Bearer <secret>". When it
 * is set, the site's scheduled jobs refuse calls without it.
 */
export function getCronSecret(): string | null {
  return process.env.CRON_SECRET || null;
}
