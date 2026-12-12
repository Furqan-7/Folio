import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AiError, chapterText, chunkText, claude, copiedRuns, openAiEmbedder, voyageEmbedder } from "../src";

describe("chunkText", () => {
  it("breaks at paragraphs and keeps offsets into the text", () => {
    const html = "<p>One two three.</p><p>Four five six.</p><p>" + "Long sentence here. ".repeat(20) + "</p>";
    const { text, blockStarts } = chapterText(html);
    const chunks = chunkText(text, blockStarts, 120);
    expect(chunks[0]).toEqual({ start: 0, end: "One two three.Four five six.".length });
    for (const c of chunks) {
      expect(c.end - c.start).toBeLessThanOrEqual(120);
      expect(text.slice(c.start, c.end)).toBe(text.slice(c.start, c.end).trim());
    }
    expect(chunks.at(-1)!.end).toBe(text.trimEnd().length);
  });
});

describe("copiedRuns", () => {
  const source = "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.";
  it("finds a long run copied from the book", () => {
    const draft = "The novel opens by saying a single man in possession of a good fortune must be in want of a wife, which sets the tone.";
    expect(copiedRuns(draft, [source], 12)).toEqual(["a single man in possession of a good fortune must be in want of a wife"]);
  });
  it("lets short quotes and paraphrase through", () => {
    const draft = "The famous opening jokes that any rich bachelor is assumed to be looking for a wife, a 'truth universally acknowledged'.";
    expect(copiedRuns(draft, [source], 12)).toEqual([]);
  });
});

function fakeFetch(handler: (url: string, body: any) => { status?: number; json: unknown }) {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const out = handler(String(url), init?.body ? JSON.parse(String(init.body)) : null);
    return new Response(JSON.stringify(out.json), { status: out.status ?? 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
}

describe("embedders", () => {
  const vec = (k: number) => Array.from({ length: 1024 }, (_, i) => (i === k ? 1 : 0));
  it("Voyage: sends the input type and size, returns vectors in order", async () => {
    let sent: any;
    const e = voyageEmbedder({
      apiKey: "k",
      fetch: fakeFetch((_u, body) => {
        sent = body;
        return { json: { data: [{ index: 1, embedding: vec(1) }, { index: 0, embedding: vec(0) }], usage: { total_tokens: 7 } } };
      }),
    });
    const out = await e.embed(["a", "b"], "query");
    expect(sent).toMatchObject({ input_type: "query", output_dimension: 1024, model: "voyage-3.5" });
    expect(out.vectors[0]![0]).toBe(1);
    expect(out.tokens).toBe(7);
  });
  it("OpenAI: a 429 is retryable", async () => {
    const e = openAiEmbedder({ apiKey: "k", fetch: fakeFetch(() => ({ status: 429, json: { error: "slow down" } })) });
    await expect(e.embed(["a"], "document")).rejects.toMatchObject({ retryable: true });
  });
});

describe("claude", () => {
  const message = (content: unknown[], stop_reason = "end_turn") => ({
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 5 },
  });
  const client = (handler: (body: any) => { status?: number; json: unknown }) =>
    new Anthropic({ apiKey: "k", maxRetries: 0, fetch: fakeFetch((_u, body) => handler(body)) });

  it("asks for structured output with server-side fallbacks, and parses it", async () => {
    let sent: any;
    const llm = claude({
      client: client((body) => {
        sent = body;
        return { json: message([{ type: "text", text: JSON.stringify({ answer: "Yes.", sources: [2] }) }]) };
      }),
    });
    const out = await llm.json({ system: "s", prompt: "p", schema: z.object({ answer: z.string(), sources: z.array(z.number()) }) });
    expect(out.data).toEqual({ answer: "Yes.", sources: [2] });
    expect(out.usage).toEqual({ inputTokens: 10, outputTokens: 5 });
    expect(sent.model).toBe("claude-opus-5-5");
    expect(sent.fallbacks).toBe("default");
    expect(sent.output_config.format.type).toBe("json_schema");
  });

  it("turns a refusal into a clear, final error", async () => {
    const llm = claude({ client: client(() => ({ json: message([], "refusal") })) });
    const err = await llm.json({ system: "s", prompt: "p", schema: z.object({ a: z.string() }) }).catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.retryable).toBe(false);
  });

  it("marks overload as retryable", async () => {
    const llm = claude({ client: client(() => ({ status: 529, json: { type: "error", error: { type: "overloaded_error", message: "busy" } } })) });
    const err = await llm.json({ system: "s", prompt: "p", schema: z.object({ a: z.string() }) }).catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.retryable).toBe(true);
  });
});
