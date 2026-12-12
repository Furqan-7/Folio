import { EMBEDDING_DIMENSIONS } from "@folio/shared";
import { AiError } from "./llm";

/** Turns passages and questions into vectors for the "Ask the book" index. */
export interface Embedder {
  name: string;
  /** Stored with each passage, so a change of model shows the index needs rebuilding. */
  model: string;
  embed(texts: string[], kind: "document" | "query"): Promise<{ vectors: number[][]; tokens: number }>;
}

type Fetch = typeof fetch;

async function post(provider: string, doFetch: Fetch, url: string, key: string, body: unknown) {
  let res: Response;
  try {
    res = await doFetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (err) {
    throw new AiError(`Couldn't reach ${provider}: ${(err as Error).message}`, true);
  }
  if (!res.ok) {
    const text = (await res.text().catch(() => "")).slice(0, 300);
    const hint = res.status === 401 ? " Check the API key." : res.status === 429 ? " Rate limited." : "";
    throw new AiError(`${provider} answered ${res.status}.${hint} ${text}`.trim(), res.status === 429 || res.status >= 500);
  }
  return (await res.json()) as { data: { embedding: number[]; index: number }[]; usage?: { total_tokens?: number } };
}

async function batched(texts: string[], size: number, fn: (batch: string[]) => Promise<{ vectors: number[][]; tokens: number }>) {
  const vectors: number[][] = [];
  let tokens = 0;
  for (let i = 0; i < texts.length; i += size) {
    const out = await fn(texts.slice(i, i + size));
    vectors.push(...out.vectors);
    tokens += out.tokens;
  }
  for (const v of vectors) if (v.length !== EMBEDDING_DIMENSIONS) throw new AiError(`Embeddings came back with ${v.length} dimensions, not ${EMBEDDING_DIMENSIONS}.`, false);
  return { vectors, tokens };
}

/** Voyage AI (the embeddings Anthropic recommends alongside Claude). */
export function voyageEmbedder({ apiKey, model = "voyage-3.5", fetch: doFetch = fetch }: { apiKey: string; model?: string; fetch?: Fetch }): Embedder {
  return {
    name: "Voyage AI",
    model,
    embed: (texts, kind) =>
      batched(texts, 64, async (input) => {
        const json = await post("Voyage AI", doFetch, "https://api.voyageai.com/v1/embeddings", apiKey, {
          input,
          model,
          input_type: kind,
          output_dimension: EMBEDDING_DIMENSIONS,
        });
        return { vectors: [...json.data].sort((a, b) => a.index - b.index).map((d) => d.embedding), tokens: json.usage?.total_tokens ?? 0 };
      }),
  };
}

/** OpenAI embeddings, for setups that already have an OpenAI key for narration. */
export function openAiEmbedder({ apiKey, model = "text-embedding-3-small", fetch: doFetch = fetch }: { apiKey: string; model?: string; fetch?: Fetch }): Embedder {
  return {
    name: "OpenAI",
    model,
    embed: (texts) =>
      batched(texts, 96, async (input) => {
        const json = await post("OpenAI", doFetch, "https://api.openai.com/v1/embeddings", apiKey, { input, model, dimensions: EMBEDDING_DIMENSIONS });
        return { vectors: [...json.data].sort((a, b) => a.index - b.index).map((d) => d.embedding), tokens: json.usage?.total_tokens ?? 0 };
      }),
  };
}

/** Picks the embedder from whichever key is set (Voyage first). */
export function embedderFromEnv(env: { VOYAGE_API_KEY?: string; OPENAI_API_KEY?: string; EMBEDDINGS_PROVIDER?: string }): Embedder | null {
  const want = env.EMBEDDINGS_PROVIDER;
  if ((want === "voyage" || !want) && env.VOYAGE_API_KEY) return voyageEmbedder({ apiKey: env.VOYAGE_API_KEY });
  if ((want === "openai" || !want) && env.OPENAI_API_KEY) return openAiEmbedder({ apiKey: env.OPENAI_API_KEY });
  return null;
}
