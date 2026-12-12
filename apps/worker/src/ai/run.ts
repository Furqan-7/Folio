import {
  AiError,
  chapterNotesSchema,
  chapterPrompt,
  chapterText,
  chunkText,
  companionPrompt,
  companionSchema,
  copiedRuns,
  longSummaryPrompt,
  shortSummaryPrompt,
  SUMMARY_SYSTEM,
  takeawaysPrompt,
  takeawaysSchema,
  type BookInfo,
  type ChapterNotes,
  type Embedder,
  type Llm,
  type LlmUsage,
  withBreaks,
} from "@folio/ai";
import { aiJobs, and, asc, authors, bookChunks, bookInsights, books, chapters, eq, inArray, ne, summaries, type Chapter, type Db, type ImportLogEntry } from "@folio/db";
import { chunkSentences, CHUNK_CHARS, COPY_RUN_WORDS, splitSentences, voiceById, type InsightKind } from "@folio/shared";
import type { Storage } from "@folio/storage";
import { readMp3 } from "../audio/mp3";
import { TtsError, type TtsProvider } from "../audio/tts";

export interface AiContext {
  db: Db;
  storage: Storage;
  llm: Llm | null;
  embedder: Embedder | null;
  tts: Partial<Record<"openai" | "elevenlabs", TtsProvider>>;
}

export interface AiOutcome {
  status: "done" | "failed" | "retry";
  error?: string;
}

class JobError extends Error {}

/** Work saved on the job as it goes, so a retry carries on instead of paying twice. */
interface SummariesState {
  notes?: Record<string, ChapterNotes>;
  short?: boolean;
  long?: boolean;
  takeaways?: boolean;
  companion?: boolean;
}

/**
 * Runs one AI job for a book. Everything written for readers is stored as a draft: an admin
 * reviews it (with the copying check's findings) before anyone sees it.
 */
export async function runAi(ctx: AiContext, aiJobId: string, isLastAttempt = true): Promise<AiOutcome> {
  const { db } = ctx;
  const job = await db.query.aiJobs.findFirst({ where: eq(aiJobs.id, aiJobId) });
  if (!job) return { status: "failed", error: "AI job not found." };
  if (job.status === "done") return { status: "done" };

  const log: ImportLogEntry[] = [...job.log];
  const params: Record<string, unknown> = { ...job.params };
  const usage = { input: job.inputTokens, output: job.outputTokens };
  const note = (message: string, level: ImportLogEntry["level"] = "info") => log.push({ at: new Date().toISOString(), level, message });
  const save = (patch: Partial<typeof aiJobs.$inferInsert> = {}) =>
    db
      .update(aiJobs)
      .set({ ...patch, params, log, inputTokens: usage.input, outputTokens: usage.output, updatedAt: new Date() })
      .where(eq(aiJobs.id, aiJobId));
  const count = (u: LlmUsage) => {
    usage.input += u.inputTokens;
    usage.output += u.outputTokens;
  };

  note("Started.");
  await save({ status: "running", error: null });
  try {
    const row = await db
      .select({ book: books, author: authors.name })
      .from(books)
      .innerJoin(authors, eq(authors.id, books.authorId))
      .where(eq(books.id, job.bookId))
      .limit(1);
    const found = row[0];
    if (!found) throw new JobError("The book no longer exists.");
    const { book } = found;
    if (book.status === "taken_down") throw new JobError(`“${book.title}” was taken down.`);
    const info: BookInfo = { title: book.title, author: found.author, translator: book.translatorName, year: book.publicationYear };
    const list = await db.select().from(chapters).where(eq(chapters.bookId, book.id)).orderBy(asc(chapters.number));
    const texts = new Map<string, { text: string; blockStarts: number[] }>();
    const textOf = async (ch: Chapter) => {
      let t = texts.get(ch.id);
      if (!t) {
        const key = ctx.storage.keyFromUrl(ch.textUrl);
        if (!key) throw new JobError(`Chapter ${ch.number}'s text isn't in Folio's storage (${ch.textUrl}).`);
        t = chapterText((await ctx.storage.getPublic(key)).toString("utf8"));
        texts.set(ch.id, t);
      }
      return t;
    };

    if (job.kind === "summaries") {
      const llm = ctx.llm;
      if (!llm) throw new JobError("Claude isn't set up: add ANTHROPIC_API_KEY to the worker's environment.");
      const state = (params.state ?? {}) as SummariesState;
      params.state = state;
      state.notes ??= {};
      const total = list.length + 4;
      await save({ stepsTotal: total, stepsDone: Object.keys(state.notes).length });

      // 1. Chapter by chapter: a summary, and notes on the people and places in it.
      for (const ch of list) {
        if (state.notes[ch.number]) continue;
        const { text } = await textOf(ch);
        if (!text.trim()) {
          state.notes[ch.number] = { summary: "", people: [], places: [] };
          continue;
        }
        const out = await llm.json({
          system: SUMMARY_SYSTEM,
          prompt: chapterPrompt(info, { number: ch.number, title: ch.title, total: list.length }, text),
          schema: chapterNotesSchema,
          effort: "medium",
        });
        count(out.usage);
        const notes = out.data;
        await replaceSummary(db, { bookId: book.id, chapterId: ch.id, length: "chapter", text: notes.summary.trim(), copied: copiedRuns(notes.summary, [withBreaks(text, (await textOf(ch)).blockStarts)], COPY_RUN_WORDS) });
        state.notes[ch.number] = notes;
        note(`Chapter ${ch.number}: summarised (${notes.summary.split(/\s+/).length} words, ${notes.people.length} people, ${notes.places.length} places).`);
        await save({ stepsDone: Object.keys(state.notes).length });
      }

      const digest = list
        .map((ch) => ({ number: ch.number, title: ch.title, summary: state.notes![ch.number]?.summary ?? "" }))
        .filter((c) => c.summary.trim());
      if (!digest.length) throw new JobError("None of the chapters had text to summarise.");
      const allText = async () =>
        Promise.all(
          list.map(async (ch) => {
            const t = await textOf(ch);
            return withBreaks(t.text, t.blockStarts);
          }),
        );
      let done = list.length;

      // 2. The 1-minute and 15-minute summaries, from the chapter summaries.
      for (const length of ["short", "long"] as const) {
        done++;
        if (state[length]) continue;
        const out = await llm.text({
          system: SUMMARY_SYSTEM,
          prompt: length === "short" ? shortSummaryPrompt(info, digest) : longSummaryPrompt(info, digest),
          effort: length === "long" ? "high" : "medium",
        });
        count(out.usage);
        await replaceSummary(db, { bookId: book.id, chapterId: null, length, text: out.text, copied: copiedRuns(out.text, await allText(), COPY_RUN_WORDS) });
        state[length] = true;
        note(`${length === "short" ? "1-minute" : "15-minute"} summary written (${out.text.split(/\s+/).length} words).`);
        await save({ stepsDone: done });
      }

      // 3. Key takeaways.
      done++;
      if (!state.takeaways) {
        const out = await llm.json({ system: SUMMARY_SYSTEM, prompt: takeawaysPrompt(info, digest), schema: takeawaysSchema, effort: "medium" });
        count(out.usage);
        const items = out.data.takeaways.map((t) => ({ title: t.title.trim(), body: t.body.trim() }));
        const copied = copiedRuns(items.map((t) => `${t.title}. ${t.body}`).join("\n"), await allText(), COPY_RUN_WORDS);
        await replaceInsight(db, book.id, "takeaways", items, copied);
        state.takeaways = true;
        note(`${items.length} takeaways written.`);
        await save({ stepsDone: done });
      }

      // 4. Characters and places, each tied to the chapter where it first appears.
      done++;
      if (!state.companion) {
        const raw = list.flatMap((ch) => {
          const n = state.notes![ch.number];
          if (!n) return [];
          return [
            ...n.people.map((p) => ({ chapter: ch.number, kind: "character" as const, name: p.name, description: p.description })),
            ...n.places.map((p) => ({ chapter: ch.number, kind: "place" as const, name: p.name, description: p.description })),
          ];
        });
        let entries: { name: string; kind: "character" | "place"; chapter: number; description: string }[] = [];
        if (raw.length) {
          const out = await llm.json({ system: SUMMARY_SYSTEM, prompt: companionPrompt(info, raw), schema: companionSchema, effort: "medium" });
          count(out.usage);
          const maxChapter = list.at(-1)?.number ?? 1;
          entries = out.data.entries
            .map((e) => ({ name: e.name.trim(), kind: e.kind, chapter: Math.min(Math.max(1, e.chapter), maxChapter), description: e.description.trim() }))
            .filter((e) => e.name && e.description)
            .sort((a, b) => a.chapter - b.chapter || a.name.localeCompare(b.name));
        }
        await replaceInsight(db, book.id, "companion", entries, []);
        state.companion = true;
        note(`${entries.filter((e) => e.kind === "character").length} characters and ${entries.filter((e) => e.kind === "place").length} places listed.`);
        await save({ stepsDone: done });
      }
      note(`Done. ${usage.input.toLocaleString("en")} tokens in, ${usage.output.toLocaleString("en")} out. Everything is waiting for review.`);
      await save({ status: "done", stepsDone: total });
      return { status: "done" };
    }

    if (job.kind === "index") {
      const embedder = ctx.embedder;
      if (!embedder) throw new JobError("No embeddings provider is set up: add VOYAGE_API_KEY (or OPENAI_API_KEY) to the worker's environment.");
      await save({ stepsTotal: list.length, stepsDone: 0 });
      // Rebuilt from scratch each time: passages from an old run never mix with new ones.
      await db.delete(bookChunks).where(eq(bookChunks.bookId, book.id));
      let passages = 0;
      for (const [i, ch] of list.entries()) {
        const { text, blockStarts } = await textOf(ch);
        const spans = chunkText(text, blockStarts, CHUNK_CHARS);
        if (spans.length) {
          const inputs = spans.map((s) => `${book.title}, ${ch.title}\n\n${text.slice(s.start, s.end)}`);
          const out = await embedder.embed(inputs, "document");
          usage.input += out.tokens;
          await db.insert(bookChunks).values(
            spans.map((s, k) => ({
              bookId: book.id,
              chapterId: ch.id,
              chapterNumber: ch.number,
              start: s.start,
              end: s.end,
              text: text.slice(s.start, s.end),
              embedding: out.vectors[k]!,
              model: embedder.model,
            })),
          );
          passages += spans.length;
        }
        await save({ stepsDone: i + 1 });
      }
      note(`Done. ${passages} passages indexed with ${embedder.name} (${embedder.model}).`);
      await save({ status: "done" });
      return { status: "done" };
    }

    if (job.kind === "summary_audio") {
      // A spoken summary counts as audio of the book: only for books that pass the rights check.
      if (!book.rightsCheck?.publishable) throw new JobError(`“${book.title}” hasn't passed its rights check, so no audio is generated for it.`);
      const summaryId = String(params.summaryId ?? "");
      const voice = voiceById(String(params.voiceId ?? ""));
      if (!voice) throw new JobError(`Unknown voice “${String(params.voiceId)}”.`);
      const provider = ctx.tts[voice.provider];
      if (!provider) throw new JobError(voice.provider === "openai" ? "OpenAI isn't set up: add OPENAI_API_KEY." : "ElevenLabs isn't set up: add ELEVENLABS_API_KEY.");
      const summary = await db.query.summaries.findFirst({ where: and(eq(summaries.id, summaryId), eq(summaries.bookId, book.id)) });
      if (!summary) throw new JobError("That summary no longer exists.");
      await save({ stepsTotal: 1 });
      const text = summary.text;
      const parts: Buffer[] = [];
      let seconds = 0;
      for (const chunk of chunkSentences(splitSentences(text, Math.min(600, provider.maxChars)), provider.maxChars)) {
        const input = text.slice(chunk.start, chunk.end);
        const res = await provider.synthesize(input, voice.providerVoice);
        usage.input += input.length;
        const mp3 = readMp3(res.audio);
        parts.push(mp3.data);
        seconds += mp3.duration;
      }
      const url = await ctx.storage.putPublic(`books/${book.id}/summaries/${summary.id}-${voice.id}-${aiJobId.slice(0, 8)}.mp3`, Buffer.concat(parts), "audio/mpeg");
      await db.update(summaries).set({ audioUrl: url, audioDurationSec: seconds }).where(eq(summaries.id, summary.id));
      note(`Done. ${Math.round(seconds)} seconds of audio in ${voice.label}; ${usage.input.toLocaleString("en")} characters sent to ${provider.name}.`);
      await save({ status: "done", stepsDone: 1 });
      return { status: "done" };
    }

    throw new JobError(`Unknown job kind “${job.kind}”.`);
  } catch (err) {
    const known = err instanceof AiError || err instanceof TtsError;
    const retryable = known && (err as AiError | TtsError).retryable && !isLastAttempt;
    const message = known || err instanceof JobError ? (err as Error).message : `Unexpected error: ${(err as Error).message}`;
    note(retryable ? `${message} Will retry; finished steps are kept.` : message, "error");
    await save({ status: retryable ? "queued" : "failed", error: retryable ? null : message });
    return { status: retryable ? "retry" : "failed", error: message };
  }
}

/** A new draft replaces earlier unpublished ones for the same slot. The published one stays until the new one is published. */
async function replaceSummary(
  db: Db,
  s: { bookId: string; chapterId: string | null; length: "short" | "long" | "chapter"; text: string; copied: string[] },
) {
  const slot = and(eq(summaries.bookId, s.bookId), eq(summaries.length, s.length), s.chapterId ? eq(summaries.chapterId, s.chapterId) : undefined, ne(summaries.status, "published"));
  await db.delete(summaries).where(slot);
  await db.insert(summaries).values({ bookId: s.bookId, chapterId: s.chapterId, length: s.length, text: s.text, copiedRuns: s.copied, status: "in_review" });
}

async function replaceInsight(db: Db, bookId: string, kind: InsightKind, data: unknown[], copied: string[]) {
  await db.delete(bookInsights).where(and(eq(bookInsights.bookId, bookId), eq(bookInsights.kind, kind), inArray(bookInsights.status, ["draft", "in_review", "rejected"])));
  await db.insert(bookInsights).values({ bookId, kind, data, copiedRuns: copied, status: "in_review" });
}
