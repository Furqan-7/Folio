/**
 * Text-to-speech providers. Each turns up to maxChars of text into MP3. Providers that report when
 * each character is spoken (ElevenLabs) give exact read-along timings; for the others the worker
 * spreads a chunk's time over its sentences by length.
 */
export interface TtsResult {
  audio: Buffer;
  /** Seconds from the start of this audio at which each input character is spoken, if known. */
  charStarts?: number[];
}

export interface TtsProvider {
  name: string;
  maxChars: number;
  synthesize(text: string, providerVoice: string): Promise<TtsResult>;
}

export class TtsError extends Error {
  constructor(
    message: string,
    public retryable: boolean,
  ) {
    super(message);
  }
}

type Fetch = typeof fetch;

async function failure(provider: string, res: Response): Promise<TtsError> {
  const body = (await res.text().catch(() => "")).slice(0, 300);
  const retryable = res.status === 429 || res.status >= 500;
  const hint = res.status === 401 ? " Check the API key." : res.status === 429 ? " Rate limited or out of credit." : "";
  return new TtsError(`${provider} answered ${res.status}.${hint} ${body}`.trim(), retryable);
}

async function call(provider: string, doFetch: Fetch, url: string, init: RequestInit) {
  try {
    return await doFetch(url, { ...init, signal: AbortSignal.timeout(120_000) });
  } catch (err) {
    throw new TtsError(`Couldn't reach ${provider}: ${(err as Error).message}`, true);
  }
}

/** OpenAI speech: https://platform.openai.com/docs/api-reference/audio/createSpeech (input limit 4096). */
export function openAiTts({ apiKey, model = "tts-1", fetch: doFetch = fetch }: { apiKey: string; model?: string; fetch?: Fetch }): TtsProvider {
  return {
    name: "OpenAI",
    maxChars: 4000,
    async synthesize(text, voice) {
      const res = await call("OpenAI", doFetch, "https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({ model, voice, input: text, response_format: "mp3" }),
      });
      if (!res.ok) throw await failure("OpenAI", res);
      return { audio: Buffer.from(await res.arrayBuffer()) };
    },
  };
}

/** ElevenLabs with timestamps: https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps */
export function elevenLabsTts({
  apiKey,
  model = "eleven_multilingual_v2",
  fetch: doFetch = fetch,
}: {
  apiKey: string;
  model?: string;
  fetch?: Fetch;
}): TtsProvider {
  return {
    name: "ElevenLabs",
    maxChars: 2500,
    async synthesize(text, voice) {
      const res = await call("ElevenLabs", doFetch, `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=mp3_44100_128`, {
        method: "POST",
        headers: { "xi-api-key": apiKey, "content-type": "application/json" },
        body: JSON.stringify({ text, model_id: model }),
      });
      if (!res.ok) throw await failure("ElevenLabs", res);
      const data = (await res.json()) as { audio_base64: string; alignment?: { characters: string[]; character_start_times_seconds: number[] } };
      const a = data.alignment;
      return {
        audio: Buffer.from(data.audio_base64, "base64"),
        charStarts: a && a.characters.length === text.length ? a.character_start_times_seconds : undefined,
      };
    },
  };
}
