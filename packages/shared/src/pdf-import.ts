import { z } from "zod";

/**
 * Admin PDF import: an admin uploads PDFs of books, each is converted once into chapters (the same
 * format every other book uses), and the admin checks the result before publishing.
 */
export const PDF_IMPORT_LIMITS = {
  /** The web proxy accepts 60 MB bodies; this leaves room for the form around the file. */
  maxFileBytes: 50 * 1024 * 1024,
  /** More pages than this without text means a scan (pictures of pages), which can't be converted. */
  maxEmptyPageShare: 0.3,
  /** More characters than this that the PDF gives no letter for, and the text has holes in it. */
  maxUnreadableShare: 0.01,
} as const;

const year = (label: string) =>
  z
    .number({ message: `Enter the ${label} as a year.` })
    .int(`Enter the ${label} as a year.`)
    .min(-1000, `Check the ${label}.`)
    .max(2100, `Check the ${label}.`)
    .nullish()
    .transform((y) => y ?? null);

/** Languages written in Devanagari, whose PDFs are checked for old non-Unicode fonts. */
export const DEVANAGARI_LANGUAGES = ["hi", "mr", "ne", "sa"];

/** What the admin says about one uploaded PDF. Dates feed the rights check (India life + 60, US by publication year). */
export const pdfImportDetailsSchema = z.object({
  title: z.string().trim().min(1, "Enter the title.").max(200, "Use at most 200 characters."),
  author: z.string().trim().min(1, "Enter the author, or Anonymous.").max(120, "Use at most 120 characters."),
  language: z.string().trim().min(2).max(12).default("en"),
  /** First published, anywhere. */
  publicationYear: year("year it was first published"),
  /** Leave empty to look it up (Open Library) or keep the author's existing record. */
  authorDeathYear: year("year the author died"),
  translatorName: z
    .string()
    .trim()
    .max(120, "Use at most 120 characters.")
    .nullish()
    .transform((t) => t || null),
  translatorDeathYear: year("year the translator died"),
  description: z
    .string()
    .trim()
    .max(2000, "Keep it to 2,000 characters.")
    .nullish()
    .transform((d) => d || null),
});
export type PdfImportDetails = z.infer<typeof pdfImportDetailsSchema>;

/** What the one-time conversion found, kept on the import job for the preview page. */
export interface PdfImportReport {
  pages: number;
  /** Pages with almost no text: blank pages, or scanned images. */
  emptyPages: number;
  chapters: number;
  words: number;
  /** True when chapters came from headings in the text; false when it was cut into equal parts. */
  headingsFound: boolean;
  /** Chapters under 150 words: often a stray heading, contents page or broken split. */
  shortChapters: number;
  /** Characters the PDF's fonts gave no letter for; they are missing from the text. */
  unreadable?: number;
  warnings: string[];
}

/** Chapter edits on the preview page. Splitting, merging and removing only apply before a book's first publication. */
export const chapterTitleSchema = z.object({
  title: z.string().trim().min(1, "Give the chapter a title.").max(200, "Use at most 200 characters."),
});
export const chapterSplitSchema = z.object({
  /** Index of the paragraph that starts the new chapter (1 or more: the first paragraph stays). */
  at: z.number().int().min(1),
  title: z.string().trim().min(1, "Give the new chapter a title.").max(200, "Use at most 200 characters."),
});

/** A readable title from a file name: "pride_and_prejudice-1813.pdf" → "Pride and prejudice 1813". */
export function titleFromFileName(name: string): string {
  const base = name
    .replace(/\.pdf$/i, "")
    .replace(/[_.]+/g, " ")
    .replace(/\s*-\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return base ? base[0]!.toUpperCase() + base.slice(1) : "";
}
