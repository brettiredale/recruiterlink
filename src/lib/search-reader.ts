import "server-only";
import { cacheLife } from "next/cache";
import { z } from "zod";
import { chatJson } from "@/lib/openai";
import type { KnownSpecialism, SearchReader, SearchReading } from "@/lib/search-query";

/**
 * Stage 4 of better search: a small OpenAI model reads a typed sentence
 * ("someone to hire a CFO for my startup, Berlin") and picks out the job,
 * the place and, when it asks for a whole field, the specialism.
 * search-query.ts checks the answer against real places and specialisms.
 * Each new search costs about $0.0001; the same search is read once a week.
 */

/** Give up after this and search with the rules alone. */
const READ_TIMEOUT_MS = 2500;

const SYSTEM_PROMPT = `You read searches typed into RecruiterLink, a directory of recruitment agencies. Work out what the visitor wants and answer in JSON.

is_agency_name: true when the text is, or looks like, the name of a company or brand, even misspelt or partial ("hays", "tribe28", "yor team", "michael page london", "robert walters"). When true, set place and specialism to null and keywords to "".

place: the city, state, region or country the visitor wants agencies in, as its usual English name, for example "Berlin", "Miami, FL", "Germany". Fix obvious misspellings. Use null when the text names no place. Never guess a place that is not in the text. "Near me" or "local" is not a place.

specialism: a slug from the list, only when the search asks for that whole field or a plain synonym of it ("coders" means software-development, "law firms" means legal). For one particular job inside a field ("nanny", "CFO", "welder", "night-shift nurses"), use null and put the job in keywords.

keywords: 1 to 3 English words for the job or industry the visitor wants to hire for or find work in, as a recruitment agency's website would write them, for example "nannies", "CFO", "offshore oil". Translate other languages into English. Leave out place names and words such as recruiter, agency, find, need, best, help, company. Use "" when nothing is left.`;

function readingSchema(slugs: readonly string[]) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["is_agency_name", "place", "specialism", "keywords"],
    properties: {
      is_agency_name: { type: "boolean" },
      place: { type: ["string", "null"] },
      specialism: { anyOf: [{ type: "string", enum: [...slugs] }, { type: "null" }] },
      keywords: { type: "string" },
    },
  };
}

const Answer = z.object({
  is_agency_name: z.boolean(),
  place: z.string().nullable(),
  specialism: z.string().nullable(),
  keywords: z.string(),
});

/**
 * The reading of one search, kept for a week. It throws on failure, so a
 * failure is never kept and the next visitor tries again.
 */
async function readCached(query: string, slugs: string[]): Promise<SearchReading> {
  "use cache";
  cacheLife("weeks");
  const answer = Answer.parse(
    await chatJson({
      system: `${SYSTEM_PROMPT}\n\nSpecialism slugs: ${slugs.join(", ")}`,
      user: query,
      schemaName: "search_reading",
      schema: readingSchema(slugs),
      maxTokens: 120,
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    }),
  );
  return {
    isAgencyName: answer.is_agency_name,
    place: answer.place,
    specialism: answer.specialism,
    keywords: answer.keywords,
  };
}

/** A SearchReader for these specialisms. It returns null when OpenAI fails. */
export function searchReader(specialisms: readonly KnownSpecialism[]): SearchReader {
  const slugs = specialisms.map((item) => item.slug).sort();
  return async (query) => {
    try {
      return await readCached(query.toLowerCase(), slugs);
    } catch (error) {
      console.warn("Search reading skipped:", error instanceof Error ? error.message : error);
      return null;
    }
  };
}
