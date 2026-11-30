import "server-only";
import { getOpenAIKey } from "@/lib/env";

/** OpenAI's small, low-cost embedding model, cut to 512 numbers. */
export const EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 512;

export class OpenAIError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "OpenAIError";
  }
}

/**
 * Meaning fingerprints (embeddings) for up to 2048 texts, in the same order.
 * Throws OpenAIError when the key is missing or OpenAI refuses (status 429
 * means the rate limit or the account's credit ran out).
 */
export async function embedTexts(
  texts: string[],
  options: { signal?: AbortSignal } = {},
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const key = getOpenAIKey();
  if (!key) throw new OpenAIError("OPENAI_API_KEY is not set.", 0);

  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      dimensions: EMBEDDING_DIMENSIONS,
      input: texts,
    }),
    signal: options.signal,
    cache: "no-store",
  });
  if (!res.ok) {
    // OpenAI's error text names the problem but never echoes the key.
    const detail = await res.text().catch(() => "");
    throw new OpenAIError(`OpenAI embeddings failed (${res.status}): ${detail.slice(0, 300)}`, res.status);
  }
  const body = (await res.json()) as { data?: { index: number; embedding: number[] }[] };
  const vectors = new Array<number[]>(texts.length);
  for (const item of body.data ?? []) vectors[item.index] = item.embedding;
  if (vectors.some((v) => !Array.isArray(v) || v.length !== EMBEDDING_DIMENSIONS)) {
    throw new OpenAIError("OpenAI returned an unexpected embeddings answer.", 502);
  }
  return vectors;
}

/**
 * OpenAI's most efficient model for small, high-volume tasks (reading a
 * search). Check https://developers.openai.com/api/docs/deprecations when
 * OpenAI retires it.
 */
export const READER_MODEL = "gpt-6-luna";

/**
 * Asks the reader model for JSON that matches `schema` (Structured
 * Outputs), with no reasoning step so the answer comes fast. Throws
 * OpenAIError when the key is missing, OpenAI refuses, or the answer is not
 * JSON.
 */
export async function chatJson(options: {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  signal?: AbortSignal;
}): Promise<unknown> {
  const key = getOpenAIKey();
  if (!key) throw new OpenAIError("OPENAI_API_KEY is not set.", 0);

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: READER_MODEL,
      reasoning_effort: "none",
      max_completion_tokens: options.maxTokens,
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.user },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: options.schemaName, strict: true, schema: options.schema },
      },
    }),
    signal: options.signal,
    cache: "no-store",
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new OpenAIError(`OpenAI chat failed (${res.status}): ${detail.slice(0, 300)}`, res.status);
  }
  const body = (await res.json()) as {
    choices?: { message?: { content?: string | null; refusal?: string | null } }[];
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new OpenAIError("OpenAI returned no answer.", 502);
  try {
    return JSON.parse(content);
  } catch {
    throw new OpenAIError("OpenAI returned an answer that is not JSON.", 502);
  }
}

/** The fingerprint as pgvector text, "[0.1,0.2,...]". */
export function toVectorText(vector: number[]): string {
  return `[${vector.join(",")}]`;
}
