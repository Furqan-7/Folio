import { describe, expect, it } from "vitest";
import { elevenLabsTts, openAiTts, TtsError } from "../src/audio/tts";

const respond = (status: number, body: unknown, seen: { url?: string; init?: RequestInit } = {}) =>
  (async (url: string, init: RequestInit) => {
    seen.url = url;
    seen.init = init;
    return new Response(typeof body === "string" || body instanceof Uint8Array ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;

describe("OpenAI speech", () => {
  it("sends the voice and model and returns the MP3", async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    const tts = openAiTts({ apiKey: "k", fetch: respond(200, new Uint8Array([1, 2, 3]), seen) });
    const out = await tts.synthesize("Hello.", "nova");
    expect(out.audio).toEqual(Buffer.from([1, 2, 3]));
    expect(seen.url).toBe("https://api.openai.com/v1/audio/speech");
    expect(JSON.parse(seen.init!.body as string)).toMatchObject({ model: "tts-1", voice: "nova", input: "Hello.", response_format: "mp3" });
    expect((seen.init!.headers as Record<string, string>).authorization).toBe("Bearer k");
  });

  it("marks rate limits retryable and bad keys final", async () => {
    const limited = await openAiTts({ apiKey: "k", fetch: respond(429, "slow down") }).synthesize("x", "nova").catch((e) => e);
    expect(limited).toBeInstanceOf(TtsError);
    expect(limited.retryable).toBe(true);
    const bad = await openAiTts({ apiKey: "k", fetch: respond(401, "no") }).synthesize("x", "nova").catch((e) => e);
    expect(bad.retryable).toBe(false);
    expect(bad.message).toContain("Check the API key");
  });
});

describe("ElevenLabs with timestamps", () => {
  it("returns per-character start times when they match the input", async () => {
    const tts = elevenLabsTts({
      apiKey: "k",
      fetch: respond(200, { audio_base64: Buffer.from([9]).toString("base64"), alignment: { characters: ["H", "i", "."], character_start_times_seconds: [0, 0.1, 0.2] } }),
    });
    const out = await tts.synthesize("Hi.", "voice");
    expect(out.audio).toEqual(Buffer.from([9]));
    expect(out.charStarts).toEqual([0, 0.1, 0.2]);
    const off = await elevenLabsTts({
      apiKey: "k",
      fetch: respond(200, { audio_base64: "", alignment: { characters: ["H"], character_start_times_seconds: [0] } }),
    }).synthesize("Hi.", "voice");
    expect(off.charStarts).toBeUndefined();
  });
});
