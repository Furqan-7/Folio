import { and, asc, audioJobs, audioTracks, books, chapters, eq, type Db, type ImportLogEntry } from "@folio/db";
import { chunkSentences, splitSentences, voiceById, type SentenceTiming } from "@folio/shared";
import type { Storage } from "@folio/storage";
import { readMp3 } from "./mp3";
import { chapterText } from "./text";
import { TtsError, type TtsProvider } from "./tts";

export interface AudioContext {
  db: Db;
  storage: Storage;
  providers: Partial<Record<"openai" | "elevenlabs", TtsProvider>>;
}

export interface AudioOutcome {
  status: "done" | "failed" | "retry";
  error?: string;
}

class AudioError extends Error {}

/**
 * Generates a book's audio in one voice, chapter by chapter. Each finished chapter is stored and
 * recorded at once, so a retry carries on where the last attempt stopped and never pays twice.
 */
export async function runAudio(ctx: AudioContext, audioJobId: string, isLastAttempt = true): Promise<AudioOutcome> {
  const { db, storage } = ctx;
  const job = await db.query.audioJobs.findFirst({ where: eq(audioJobs.id, audioJobId) });
  if (!job) return { status: "failed", error: "Audio job not found." };
  if (job.status === "done") return { status: "done" };

  const log: ImportLogEntry[] = [...job.log];
  const note = (message: string, level: ImportLogEntry["level"] = "info") => log.push({ at: new Date().toISOString(), level, message });
  const save = (patch: Partial<typeof audioJobs.$inferInsert>) =>
    db.update(audioJobs).set({ ...patch, log, updatedAt: new Date() }).where(eq(audioJobs.id, audioJobId));
  let characters = job.characters;

  note("Started.");
  await save({ status: "running", error: null });
  try {
    const voice = voiceById(job.voiceId);
    if (!voice) throw new AudioError(`Unknown voice “${job.voiceId}”.`);
    const provider = ctx.providers[voice.provider];
    if (!provider) {
      throw new AudioError(
        voice.provider === "openai" ? "OpenAI isn't set up: add OPENAI_API_KEY to the worker's environment." : "ElevenLabs isn't set up: add ELEVENLABS_API_KEY to the worker's environment.",
      );
    }
    const book = await db.query.books.findFirst({ where: eq(books.id, job.bookId) });
    if (!book) throw new AudioError("The book no longer exists.");
    // AI audio counts as an audiobook: only for books whose rights check passes.
    if (book.status === "taken_down" || !book.rightsCheck?.publishable) {
      throw new AudioError(`“${book.title}” hasn't passed its rights check, so no audio is generated for it.`);
    }

    const list = await db.select().from(chapters).where(eq(chapters.bookId, book.id)).orderBy(asc(chapters.number));
    const done = new Set(
      (await db.select({ chapterId: audioTracks.chapterId }).from(audioTracks).innerJoin(chapters, eq(chapters.id, audioTracks.chapterId)).where(and(eq(chapters.bookId, book.id), eq(audioTracks.voiceId, voice.id)))).map(
        (r) => r.chapterId,
      ),
    );
    await save({ chaptersTotal: list.length, chaptersDone: done.size });
    if (done.size) note(`${done.size} of ${list.length} chapters already have audio in this voice; skipping them.`);
    const run = audioJobId.slice(0, 8);

    for (const ch of list) {
      if (done.has(ch.id)) continue;
      const key = storage.keyFromUrl(ch.textUrl);
      if (!key) throw new AudioError(`Chapter ${ch.number}'s text isn't in Folio's storage (${ch.textUrl}).`);
      const { text, blockStarts } = chapterText((await storage.getPublic(key)).toString("utf8"));
      const sentences = splitSentences(text, Math.min(600, provider.maxChars), blockStarts);
      if (sentences.length === 0) {
        note(`Chapter ${ch.number} has no text to read; skipped.`, "warn");
        continue;
      }
      const parts: Buffer[] = [];
      const timings: SentenceTiming[] = [];
      let offset = 0;
      for (const chunk of chunkSentences(sentences, provider.maxChars)) {
        const input = text.slice(chunk.start, chunk.end);
        const res = await provider.synthesize(input, voice.providerVoice);
        characters += input.length;
        const audio = readMp3(res.audio);
        const span = chunk.end - chunk.start;
        for (const s of chunk.sentences) {
          const rel = s.start - chunk.start;
          const at = res.charStarts?.[rel] ?? (audio.duration * rel) / span;
          timings.push({ t: Math.round((offset + at) * 1000) / 1000, s: s.start, e: s.end });
        }
        parts.push(audio.data);
        offset += audio.duration;
      }
      const base = `books/${book.id}/audio/${voice.id}/${run}/${String(ch.number).padStart(3, "0")}`;
      const audioUrl = await storage.putPublic(`${base}.mp3`, Buffer.concat(parts), "audio/mpeg");
      const timestampsUrl = await storage.putPublic(`${base}.json`, JSON.stringify(timings), "application/json");
      await db
        .insert(audioTracks)
        .values({ chapterId: ch.id, voiceId: voice.id, audioUrl, durationSec: offset, timestampsUrl })
        .onConflictDoUpdate({ target: [audioTracks.chapterId, audioTracks.voiceId], set: { audioUrl, durationSec: offset, timestampsUrl } });
      done.add(ch.id);
      note(`Chapter ${ch.number}: ${Math.round(offset / 60)} min of audio.`);
      await save({ chaptersDone: done.size, characters });
    }
    note(`Done. ${characters.toLocaleString("en")} characters sent to ${provider.name} in total.`);
    await save({ status: "done", characters });
    return { status: "done" };
  } catch (err) {
    const retryable = err instanceof TtsError && err.retryable && !isLastAttempt;
    const message = err instanceof TtsError || err instanceof AudioError ? err.message : `Unexpected error: ${(err as Error).message}`;
    note(retryable ? `${message} Will retry; finished chapters are kept.` : message, "error");
    await save({ status: retryable ? "queued" : "failed", error: retryable ? null : message, characters });
    return { status: retryable ? "retry" : "failed", error: message };
  }
}
