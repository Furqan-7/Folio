import { z } from "zod";

/**
 * Voices Folio can generate audio with. Audio is generated once per chapter and voice, stored, and
 * served to every listener (the spec's cost note). Books without generated audio can still be heard
 * with the device's own voice, for free.
 *
 * tier "basic" voices are on the free plan, "premium" voices need Premium (see PLAN_LIMITS.voices).
 * Provider voice ids are the providers' own stock voices; change them here.
 */
export interface VoiceInfo {
  id: string;
  provider: "openai" | "elevenlabs";
  providerVoice: string;
  label: string;
  gender: "female" | "male" | "neutral";
  accent: string;
  tier: "basic" | "premium";
}

export const VOICES: VoiceInfo[] = [
  {
    id: "openai-nova",
    provider: "openai",
    providerVoice: "nova",
    label: "Nova",
    gender: "female",
    accent: "American",
    tier: "basic",
  },
  {
    id: "openai-onyx",
    provider: "openai",
    providerVoice: "onyx",
    label: "Onyx",
    gender: "male",
    accent: "American",
    tier: "basic",
  },
  {
    id: "openai-fable",
    provider: "openai",
    providerVoice: "fable",
    label: "Fable",
    gender: "male",
    accent: "British",
    tier: "basic",
  },
  {
    id: "openai-shimmer",
    provider: "openai",
    providerVoice: "shimmer",
    label: "Shimmer",
    gender: "female",
    accent: "American",
    tier: "basic",
  },
  {
    id: "elevenlabs-george",
    provider: "elevenlabs",
    providerVoice: "JBFqnCBsd6RMkjVDRZzb",
    label: "George",
    gender: "male",
    accent: "British",
    tier: "premium",
  },
  {
    id: "elevenlabs-rachel",
    provider: "elevenlabs",
    providerVoice: "21m00Tcm4TlvDq8ikWAM",
    label: "Rachel",
    gender: "female",
    accent: "American",
    tier: "premium",
  },
];

export const voiceById = (id: string) => VOICES.find((v) => v.id === id);

/** The browser's or phone's built-in voice. Never stored, always free. */
export const DEVICE_VOICE = "device";

export const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
/** Minutes, or "chapter" to stop at the end of the current chapter. */
export const SLEEP_TIMERS = [5, 15, 30, 45, 60, "chapter"] as const;
export const SKIP_SECONDS = 15;

/** No voice chosen yet: a Folio narration when the book has one, else the device voice. */
export const AUTO_VOICE = "auto";

export const audioSettingsSchema = z.object({
  voiceId: z.string().max(60).default(AUTO_VOICE),
  /** For the device voice: the browser's voiceURI. */
  deviceVoice: z.string().max(200).nullable().default(null),
  speed: z.number().min(0.75).max(2).default(1),
  autoplayNext: z.boolean().default(true),
});
export type AudioSettings = z.infer<typeof audioSettingsSchema>;

export const generateAudioSchema = z.object({
  voiceId: z
    .string()
    .refine((v) => !!voiceById(v), "Choose one of Folio's voices."),
});

/** Sentence timings stored next to each audio file, for read-along. t is seconds; s and e are text offsets. */
export interface SentenceTiming {
  t: number;
  s: number;
  e: number;
}

/**
 * Sentences of a chapter as [start, end) offsets into its text (the same offsets the reader uses).
 * Whitespace-only stretches are skipped. Very long sentences are cut at a comma or a space so no
 * piece goes over maxChars. blockStarts are the offsets where paragraphs and headings begin: no
 * sentence runs across one, even when the HTML has no whitespace between blocks.
 */
const ABBREVIATION = /(?:^|[\s(“"‘'])(?:Mr|Mrs|Ms|Messrs|Mme|Mlle|Dr|St|Prof|Rev|Hon|Capt|Col|Gen|Lt|Sgt|Gov|Sen|Rep|Mt|cf|viz|i\.e|e\.g)\.\s*$/;

export function splitSentences(
  text: string,
  maxChars = 600,
  blockStarts: number[] = [],
): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  const push = (start: number, end: number) => {
    while (start < end && /\s/.test(text[start]!)) start++;
    while (end > start && /\s/.test(text[end - 1]!)) end--;
    if (end <= start) return;
    while (end - start > maxChars) {
      const window = text.slice(start, start + maxChars);
      let cut = Math.max(
        window.lastIndexOf(", "),
        window.lastIndexOf("; "),
        window.lastIndexOf(": "),
      );
      if (cut < maxChars / 3) cut = window.lastIndexOf(" ");
      if (cut <= 0) cut = maxChars - 1;
      out.push({ start, end: start + cut + 1 });
      start += cut + 1;
      while (start < end && /\s/.test(text[start]!)) start++;
    }
    if (end > start) out.push({ start, end });
  };
  const seg = new Intl.Segmenter("en", { granularity: "sentence" });
  const cuts = [
    ...new Set([
      0,
      ...blockStarts.filter((b) => b > 0 && b < text.length),
      text.length,
    ]),
  ].sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++)
    segmentBlock(cuts[i]!, cuts[i + 1]!);
  return out;

  function segmentBlock(blockStart: number, blockEnd: number) {
    // The segmenter ends sentences after titles like "Dr." and "Mrs."; join those back on.
    const parts: { index: number; segment: string }[] = [];
    for (const raw of seg.segment(text.slice(blockStart, blockEnd))) {
      const prev = parts[parts.length - 1];
      if (prev && ABBREVIATION.test(prev.segment)) prev.segment += raw.segment;
      else parts.push({ index: raw.index, segment: raw.segment });
    }
    for (const raw of parts) {
      const s = { index: raw.index + blockStart, segment: raw.segment };
      // A segment can span a paragraph break with no full stop (headings); split there too.
      let from = s.index;
      const piece = s.segment;
      const breaks = /\n\s*\n|\n(?=\s*\S)/g;
      let m: RegExpExecArray | null;
      while ((m = breaks.exec(piece))) {
        push(from, s.index + m.index);
        from = s.index + m.index + m[0].length;
      }
      push(from, s.index + piece.length);
    }
  }
}

/** Groups consecutive sentences into chunks of at most maxChars, for providers with an input limit. */
export function chunkSentences(
  sentences: { start: number; end: number }[],
  maxChars: number,
) {
  const chunks: {
    start: number;
    end: number;
    sentences: { start: number; end: number }[];
  }[] = [];
  for (const s of sentences) {
    const last = chunks.at(-1);
    if (last && s.end - last.start <= maxChars) {
      last.end = s.end;
      last.sentences.push(s);
    } else chunks.push({ start: s.start, end: s.end, sentences: [s] });
  }
  return chunks;
}
