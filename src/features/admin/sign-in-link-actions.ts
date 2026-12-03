"use server";

import { getAccount } from "@/features/account/data";
import { linkOrigin } from "@/features/account/origin";
import { parseEmail } from "@/features/account/validate";
import { confirmSignInPath } from "@/lib/routes";
import { hasSupabaseSecretKey } from "@/lib/env";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export type SignInLinkState =
  | { step: "form"; email?: string; error?: string }
  | { step: "made"; email: string; link: string };

/**
 * For agencies whose company email holds back our sign-in emails (Microsoft
 * 365 quarantine, for example). The site admin makes a one-time sign-in link
 * here and sends it from their own mailbox. It is the same link the sign-in
 * email carries: it works once, expires like the emailed code, and still
 * needs one press on /account/confirm. Only the site admin may make one.
 */
export async function makeSignInLink(_previous: SignInLinkState, formData: FormData): Promise<SignInLinkState> {
  const typed = String(formData.get("email") ?? "").trim().slice(0, 254);
  const account = await getAccount();
  if (!account?.is_admin) {
    return { step: "form", email: typed, error: "Your admin sign-in has ended. Sign in again, then try once more." };
  }
  const email = parseEmail(typed);
  if (!email) return { step: "form", email: typed, error: "Enter the person's email address, for example name@agency.com." };
  if (!hasSupabaseSecretKey()) return { step: "form", email, error: "Sign-in is not switched on here." };

  try {
    const link = await getSupabaseAdminClient().auth.admin.generateLink({ type: "magiclink", email });
    if (link.error) throw link.error;
    const { hashed_token: tokenHash } = link.data.properties;
    const origin = await linkOrigin();
    console.info("Admin made a sign-in link for", email, "as", account.email);
    return {
      step: "made",
      email,
      link: `${origin}${confirmSignInPath}?token_hash=${encodeURIComponent(tokenHash)}`,
    };
  } catch (error) {
    console.error("makeSignInLink failed:", error);
    return { step: "form", email, error: "Sorry, the link could not be made. Please try again in a minute." };
  }
}
