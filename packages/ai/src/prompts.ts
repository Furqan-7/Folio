import { SUMMARY_WORDS } from "@folio/shared";
import { z } from "zod";

/**
 * Every prompt Folio sends. Kept together so the rules (own words, no spoilers, nothing invented)
 * read the same everywhere.
 */

export interface BookInfo {
  title: string;
  author: string;
  translator?: string | null;
  year?: number | null;
}

const byline = (b: BookInfo) =>
  `"${b.title}" by ${b.author}${b.translator ? `, translated by ${b.translator}` : ""}${b.year ? ` (first published ${b.year})` : ""}`;

const OWN_WORDS = `Write entirely in your own words. Never copy sentences or long phrases from the book; a name or a famous short phrase of a few words in quotation marks is the most you may quote. Only say what the text supports: do not add facts from outside the book, and do not guess.`;

export const SUMMARY_SYSTEM = `You write summaries of public domain books for Folio, a reading app. Readers use them to decide what to read, to catch up, and to remember what they read.

${OWN_WORDS}

Style: clear, plain modern English; present tense for what happens in the book; no headings, lists or Markdown unless asked; no opinions about whether the book is good; no "In this chapter" or "This book" openers.`;

// ─── Chapters ───────────────────────────────────────────────────────────────

export const chapterNotesSchema = z.object({
  summary: z.string().describe(`About ${SUMMARY_WORDS.chapter} words: what happens or what is argued in this chapter.`),
  people: z
    .array(z.object({ name: z.string(), description: z.string().describe("Who they are, as the chapter shows them. One sentence.") }))
    .describe("Named people (or characters) who appear or are discussed in this chapter. Empty if none."),
  places: z
    .array(z.object({ name: z.string(), description: z.string().describe("What the place is, as the chapter shows it. One sentence.") }))
    .describe("Named places that matter in this chapter. Empty if none."),
});
export type ChapterNotes = z.infer<typeof chapterNotesSchema>;

export function chapterPrompt(book: BookInfo, chapter: { number: number; title: string; total: number }, text: string) {
  return `Book: ${byline(book)}
Chapter ${chapter.number} of ${chapter.total}: "${chapter.title}"

<chapter_text>
${text}
</chapter_text>

Write a summary of this chapter of about ${SUMMARY_WORDS.chapter} words, and list the named people and places in it. Describe people and places only as this chapter shows them: say nothing about what happens to them later. If the chapter is front or back matter (a preface, dedication, notes, an index), summarise what it is for in a sentence or two and leave the lists empty.`;
}

// ─── Whole book ─────────────────────────────────────────────────────────────

function chapterDigest(chapters: { number: number; title: string; summary: string }[]) {
  return chapters.map((c) => `<chapter number="${c.number}" title="${c.title.replace(/"/g, "'")}">\n${c.summary}\n</chapter>`).join("\n");
}

export function shortSummaryPrompt(book: BookInfo, chapters: { number: number; title: string; summary: string }[]) {
  return `Book: ${byline(book)}

Chapter summaries:
${chapterDigest(chapters)}

Write the book's 1-minute summary: one or two paragraphs, about ${SUMMARY_WORDS.short} words in total. Say what the book is about and why readers still come to it. Set up the premise and the main people, but do not give away the ending or major twists.`;
}

export function longSummaryPrompt(book: BookInfo, chapters: { number: number; title: string; summary: string }[]) {
  return `Book: ${byline(book)}

Chapter summaries:
${chapterDigest(chapters)}

Write the book's 15-minute summary: about ${SUMMARY_WORDS.long} words in plain paragraphs, following the book from beginning to end, including how it ends. It is for readers who want the whole book in brief, so cover the main events or arguments in order and the ideas that hold them together. Separate paragraphs with a blank line. No headings.`;
}

export const takeawaysSchema = z.object({
  takeaways: z
    .array(
      z.object({
        title: z.string().describe("A short line, under 12 words."),
        body: z.string().describe("Two to four sentences explaining the idea and where the book shows it."),
      }),
    )
    .describe("Five to eight key ideas."),
});

export function takeawaysPrompt(book: BookInfo, chapters: { number: number; title: string; summary: string }[]) {
  return `Book: ${byline(book)}

Chapter summaries:
${chapterDigest(chapters)}

List the book's key takeaways: the five to eight most important ideas, arguments or themes a reader should come away with. For a novel, these are its themes and what it shows about people; for non-fiction, its main arguments and lessons.`;
}

export const companionSchema = z.object({
  entries: z.array(
    z.object({
      name: z.string().describe("The name readers know them by."),
      kind: z.enum(["character", "place"]),
      chapter: z.number().int().describe("The earliest chapter number they appear in, from the notes."),
      description: z.string().describe("One or two sentences: who or what this is when first met. Nothing that happens later."),
    }),
  ),
});

export function companionPrompt(book: BookInfo, notes: { chapter: number; kind: "character" | "place"; name: string; description: string }[]) {
  const lines = notes.map((n) => `${n.chapter}\t${n.kind}\t${n.name}\t${n.description}`).join("\n");
  return `Book: ${byline(book)}

Notes taken chapter by chapter (chapter, kind, name, description):
${lines}

Build the book's list of characters and places. Merge entries that are the same person or place under different names (for example a first name and a full name), keep the earliest chapter, and write a description that only uses what is known at that chapter, so a reader who has just reached it is not spoiled. Leave out people and places mentioned only in passing once.`;
}

// ─── Reader questions ───────────────────────────────────────────────────────

export const ASK_SYSTEM = `You are Folio's reading companion. You answer a reader's questions about the book they are reading, using only the passages and chapter summaries you are given.

The reader has only read up to a certain chapter. Everything you are given comes from that part of the book, so answer only from it. If answering would need what happens later in the book, say that you'll be able to answer once they've read further, without hinting at what happens. Never use what you may know of the book from elsewhere.

If the passages don't answer the question, say so plainly. Keep answers short (usually under 150 words), in plain modern English, and refer to chapters when useful. Quote the book only in short phrases.`;

export const askAnswerSchema = z.object({
  answer: z.string().describe("The answer for the reader, in plain text."),
  sources: z.array(z.number().int()).describe("Numbers of the passages the answer relies on. Empty if none."),
});

export function askPrompt(
  book: BookInfo,
  upTo: { number: number; title: string },
  summaries: { number: number; title: string; summary: string }[],
  passages: { n: number; chapter: number; title: string; text: string }[],
  question: string,
) {
  return `Book: ${byline(book)}
The reader has read up to the end of chapter ${upTo.number} ("${upTo.title}").

${summaries.length ? `Summaries of the chapters they have read:\n${chapterDigest(summaries)}\n` : ""}
Passages from those chapters that may help:
${passages.map((p) => `<passage n="${p.n}" chapter="${p.chapter}" title="${p.title.replace(/"/g, "'")}">\n${p.text}\n</passage>`).join("\n")}

The reader asks: ${question}`;
}

export const EXPLAIN_SYSTEM = `You explain passages of old books in simple, modern words for Folio's readers. Explain what the passage says, the meaning of old-fashioned words or phrases, and any reference a modern reader may miss. Do not reveal anything from later in the book. Keep it under 150 words, plain text, no headings. Don't repeat the passage back.`;

export function explainPrompt(book: BookInfo, chapter: { number: number; title: string }, before: string, passage: string, after: string) {
  return `Book: ${byline(book)}, chapter ${chapter.number} ("${chapter.title}").

Context before:
${before}

<passage>
${passage}
</passage>

Context after:
${after}

Explain the passage in simple words.`;
}

export const SUMMARY_AUDIO_NOTE = "Summary read by an AI voice.";
