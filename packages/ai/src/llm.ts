import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

/**
 * The language model Folio writes with: summaries, takeaways, the character list, answers and
 * explanations. One interface so tests (and a future provider) can stand in for Claude.
 */
export type Effort = "low" | "medium" | "high";

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface LlmRequest {
  system: string;
  prompt: string;
  /** Earlier turns, oldest first, for follow-up questions. */
  history?: { role: "user" | "assistant"; content: string }[];
  maxTokens?: number;
  effort?: Effort;
}

export interface Llm {
  name: string;
  text(req: LlmRequest): Promise<{ text: string; usage: LlmUsage }>;
  json<S extends z.ZodType>(req: LlmRequest & { schema: S }): Promise<{ data: z.infer<S>; usage: LlmUsage }>;
}

export class AiError extends Error {
  constructor(
    message: string,
    public retryable: boolean,
  ) {
    super(message);
  }
}

const FALLBACK_BETA = "server-side-fallback-2026-07-01";

/** Claude through the official SDK. Refusals fall back server-side to a model chosen by category. */
export function claude({ apiKey, model = "claude-opus-5-5", client }: { apiKey?: string; model?: string; client?: Anthropic }): Llm {
  const api = client ?? new Anthropic({ apiKey, maxRetries: 3 });

  function base(req: LlmRequest) {
    return {
      model,
      max_tokens: req.maxTokens ?? 16000,
      system: req.system,
      messages: [...(req.history ?? []), { role: "user" as const, content: req.prompt }],
      output_config: { effort: req.effort ?? "medium" },
      betas: [FALLBACK_BETA],
      fallbacks: "default" as const,
    };
  }

  function usageOf(u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }): LlmUsage {
    return { inputTokens: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), outputTokens: u.output_tokens };
  }

  function check(stop: string | null) {
    if (stop === "refusal") throw new AiError("Claude declined to write this. Edit the text by hand, or try again later.", false);
    if (stop === "max_tokens") throw new AiError("Claude ran out of room before finishing. Try again.", true);
  }

  async function call<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof AiError) throw err;
      if (err instanceof Anthropic.AuthenticationError) throw new AiError("Claude rejected the API key. Check ANTHROPIC_API_KEY.", false);
      if (err instanceof Anthropic.RateLimitError) throw new AiError("Claude is rate limiting Folio. Try again in a minute.", true);
      if (err instanceof Anthropic.BadRequestError) throw new AiError(`Claude couldn't take this request: ${err.message}`, false);
      if (err instanceof Anthropic.APIConnectionError) throw new AiError("Couldn't reach Claude. Check the network and try again.", true);
      if (err instanceof Anthropic.APIError) throw new AiError(`Claude answered ${err.status ?? "with an error"}. Try again.`, (err.status ?? 500) >= 500);
      throw err;
    }
  }

  return {
    name: `Claude (${model})`,
    text: (req) =>
      call(async () => {
        const msg = await api.beta.messages.stream(base(req)).finalMessage();
        check(msg.stop_reason);
        const text = msg.content
          .filter((b) => b.type === "text")
          .map((b) => (b as { text: string }).text)
          .join("")
          .trim();
        if (!text) throw new AiError("Claude returned an empty answer. Try again.", true);
        return { text, usage: usageOf(msg.usage) };
      }),
    json: (req) =>
      call(async () => {
        const msg = await api.beta.messages.parse({ ...base(req), output_config: { effort: req.effort ?? "medium", format: betaZodOutputFormat(req.schema) } });
        check(msg.stop_reason);
        if (msg.parsed_output == null) throw new AiError("Claude's answer wasn't in the expected shape. Try again.", true);
        return { data: msg.parsed_output, usage: usageOf(msg.usage) };
      }),
  };
}
