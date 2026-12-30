import { createHash } from "node:crypto";
import { stripTags } from "../text.ts";
import { DUPLICATE_COPY } from "./import-duplicates.ts";

// Only used on unclaimed imports. There is no English word-count test:
// short descriptions and non-English listings can both be very specific.
const failedSource = [
  /\b(?:scraped (?:content|website|data)|limited information available|website is (?:still under construction|not yet active)|HTTP ERROR 500|based on their (?:name and location|branding and domain))\b/i,
  /\b(?:provided|available|limited|actual|current|their|the) (?:website|web page|site) content\b/i,
  /\b(?:the provided (?:content|text|website|information)|content provided|website content (?:available|provided|is limited)|no information about (?:their|the agency))\b/i,
  /\b(?:(?:without access to|unable to access|access to) (?:their |the )?(?:actual |full |main )?(?:website|site|web page)|website (?:is |was )?(?:currently )?(?:inaccessible|unavailable|under construction)|expired website|(?:404|500) error (?:page|message))\b/i,
  /\b(?:domain (?:is (?:currently )?parked|for sale|name suggests)|parked domain|registered (?:with|through) GoDaddy|does not contain active (?:business|recruitment|content))\b/i,
  /\b(?:not a|rather than a|does not appear to (?:be|function as) (?:for )?a) (?:legitimate )?(?:recruitment|staffing|employment) (?:agency|firm|company)\b/i,
  /\b(?:based on (?:the |their )?(?:company|agency|domain|firm|business)(?:'s)? name|(?:company|agency|firm|business)(?:'s)? name suggests)\b/i,
  /\b(?:specific (?:details|information)|details about their)\b[^.!?\n]{0,175}\b(?:not (?:publicly |readily |extensively |widely )?(?:available|documented|provided|highlighted|outlined)|unavailable|limited|could not be (?:determined|verified))\b/i,
  /\b(?:as an AI language model|cannot access (?:the|this) website|lorem ipsum dolor sit amet)\b/i,
];

// Old automated summaries included financial estimates, dated employee
// counts and company registry snippets. Keep the service information.
const unsupportedClaim = /\b(?:annual revenue|estimated revenue|revenues? (?:of|is|exceeds|between|estimated|ranging)|turnover of|workforce of (?:over |around )?\d+|\d+ (?:full.time )?employees\b|company registration number|registered office|companies house|SIC code|incorporated on)\b/i;
// An individually reviewed mismatch describing an investment institute
// unrelated to the listing. Only that exact text on that page is held.
const mismatchedCopy = new Set(["9ceeea3be3f054fbdccef8c2"]);
const sentences = new Intl.Segmenter("en", { granularity: "sentence" });

/** A correction to either the listing or its text automatically releases it. */
export function copyKey(slug: string, description: string): string {
  const text = stripTags(description).toLowerCase().normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return createHash("sha256").update(slug + "\n" + text).digest("hex").slice(0, 24);
}

export function assessImport(slug: string, description: string | null) {
  const text = stripTags(description ?? "");
  const key = copyKey(slug, text);
  const line = text.replace(/\s+/g, " ");
  const failed = mismatchedCopy.has(key) || failedSource.some((pattern) => pattern.test(line));
  const duplicate = DUPLICATE_COPY.has(key);
  if (!text || failed) return { description: null, failed, duplicate };
  if (!unsupportedClaim.test(text)) return { description, failed, duplicate };

  const clean = Array.from(sentences.segment(text), (part) => part.segment)
    .filter((sentence) => !unsupportedClaim.test(sentence))
    .join("").trim();
  return { description: clean || null, failed, duplicate };
}
