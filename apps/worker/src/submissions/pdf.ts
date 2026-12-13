import { countWords } from "@folio/shared";
import { extractText, getDocumentProxy, getMeta } from "unpdf";
import type { ParsedChapter } from "../epub/parse";
import { sanitizeChapter } from "../epub/sanitize";

export class PdfError extends Error {}

export interface ParsedPdf {
  title: string | null;
  pages: number;
  /** Pages with almost no text: blank, or scanned images with no text layer. */
  emptyPages: number;
  chapters: ParsedChapter[];
  warnings: string[];
  /** Characters the PDF gave no letter for (its font has no Unicode map for them), removed from the text. */
  unreadable: number;
  /** Characters of text (not spaces), for comparing with `unreadable`. */
  characters: number;
  /** Devanagari and Latin characters: a Hindi PDF in an old font (Kruti Dev and the like) is mostly Latin. */
  devanagari: number;
  latin: number;
}

const HEADING = /^(chapter|book|part|letter|canto|act)\s+([0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[a-z]+teen|twenty[\w-]*|thirty[\w-]*|forty[\w-]*|fifty[\w-]*)\b.{0,60}$/i;
/** Hindi chapter headings: अध्याय ३, परिच्छेद 4, भाग २. */
const HINDI_HEADING = /^(अध्याय|परिच्छेद|प्रकरण|भाग|खंड|खण्ड)\s*[-–—:.]?\s*[०-९0-9]+\s*[.:।]?.{0,60}$/u;
const ROMAN = /^[IVXLC]{1,7}\.?$/;
/** "Chapter IV ........ 12": a line in a table of contents, not the start of a chapter. */
const CONTENTS_LINE = /(\.\s*){3,}\s*\d{1,4}$|…\s*\d{1,4}$/;
/** Words per chapter when the PDF has no headings to split on. */
const PART_WORDS = 4000;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Turns a PDF into chapters of plain paragraphs. Layout, images and footnotes are lost: Folio shows
 * the text in its own reader. PDFs that are scans (pictures of pages, no text layer) come out empty,
 * which the quality check catches.
 */
export async function parsePdf(data: Buffer): Promise<ParsedPdf> {
  let doc;
  try {
    doc = await getDocumentProxy(new Uint8Array(data));
  } catch (err) {
    const msg = (err as Error).message ?? "";
    throw new PdfError(/password/i.test(msg) ? "The PDF is password protected. Send one without a password." : "The PDF couldn't be opened. It may be damaged.");
  }
  const meta = await getMeta(doc).catch(() => null);
  const extracted = await extractText(doc, { mergePages: false });
  const totalPages = extracted.totalPages;
  const warnings: string[] = [];
  const repaired = repairText(extracted.text);
  const text = repaired.pages;
  if (repaired.reordered) warnings.push("The PDF stored Hindi vowel signs in display order; they were put back in reading order.");

  // Lines that repeat at the top or bottom of most pages are running heads, not text.
  const edges = new Map<string, number>();
  for (const page of text) {
    // Page numbers aside: a running head often sits just before or after the page number.
    const lines = page
      .split("\n")
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter((l) => l && !/^\d{1,4}$/.test(l));
    for (const l of new Set([lines[0], lines[lines.length - 1]])) if (l && !/^\d+$/.test(l)) edges.set(l, (edges.get(l) ?? 0) + 1);
  }
  const running = new Set([...edges].filter(([, n]) => totalPages >= 6 && n >= totalPages * 0.5).map(([l]) => l));
  if (running.size) warnings.push(`Removed running heads: ${[...running].slice(0, 3).join(", ")}.`);

  let emptyPages = 0;
  const lines: string[] = [];
  for (const page of text) {
    const pageLines = page
      .split("\n")
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter((l) => l && !/^\d{1,4}$/.test(l) && !running.has(l));
    if (countWords(pageLines.join(" ")) < 5) emptyPages += 1;
    lines.push(...pageLines, "");
  }

  // Lines into paragraphs: a short line that ends a sentence closes its paragraph.
  const lengths = lines.filter(Boolean).map((l) => l.length).sort((a, b) => a - b);
  const typical = lengths[Math.floor(lengths.length * 0.75)] ?? 60;
  type Block = { heading: true; text: string } | { heading: false; text: string };
  const blocks: Block[] = [];
  let para = "";
  const flush = () => {
    if (para.trim()) blocks.push({ heading: false, text: para.trim() });
    para = "";
  };
  for (const line of lines) {
    if (!line) continue;
    if (!CONTENTS_LINE.test(line) && (HEADING.test(line) || HINDI_HEADING.test(line) || (ROMAN.test(line) && !para))) {
      flush();
      blocks.push({ heading: true, text: line });
      continue;
    }
    // A word broken across lines ("win-" / "dow"): the hyphen may be -, ‐ (U+2010) or a soft hyphen.
    para = /[-\u2010\u00AD]$/.test(para) && /^\p{Ll}/u.test(line) ? para.slice(0, -1) + line : para ? `${para} ${line}` : line;
    if (/[.!?:;"”’)]$/.test(line) && line.length < typical * 0.85) flush();
  }
  flush();

  const chapters: ParsedChapter[] = [];
  const headings = blocks.filter((b) => b.heading).length;
  let current: { title: string; paras: string[] } | null = null;
  const close = () => {
    if (!current || !current.paras.length) return;
    const html = sanitizeChapter(`<h2>${esc(current.title)}</h2>\n${current.paras.map((p) => `<p>${esc(p)}</p>`).join("\n")}`);
    chapters.push({ title: current.title, html, wordCount: countWords(current.paras.join(" ")) });
  };
  if (headings >= 2) {
    for (const b of blocks) {
      if (b.heading) {
        close();
        current = { title: b.text, paras: [] };
      } else {
        current ??= { title: "Opening", paras: [] };
        current.paras.push(b.text);
      }
    }
  } else {
    if (blocks.length) warnings.push(`No chapter headings found; split into parts of about ${PART_WORDS.toLocaleString("en")} words.`);
    let words = 0;
    for (const b of blocks) {
      if (!current || words >= PART_WORDS) {
        close();
        current = { title: `Part ${chapters.length + 1}`, paras: [] };
        words = 0;
      }
      current.paras.push(b.text);
      words += countWords(b.text);
    }
  }
  close();

  const title = typeof meta?.info?.Title === "string" && meta.info.Title.trim() ? (meta.info.Title as string).trim() : null;
  return { title, pages: totalPages, emptyPages, chapters, warnings, unreadable: repaired.unreadable, characters: repaired.characters, devanagari: repaired.devanagari, latin: repaired.latin };
}

const CONSONANT = "[\\u0915-\\u0939\\u0958-\\u095F]";
/** ि written before the consonant cluster it follows when spoken: the order PDFs draw it in. */
const I_SIGN_FIRST = new RegExp(`\\u093F((?:${CONSONANT}\\u093C?\\u094D)*${CONSONANT}\\u093C?)`, "gu");

/**
 * Cleans what a PDF gives as text. Characters it has no letter for come out as control characters:
 * they are removed and counted. Hindi text in PDFs is often stored in the order it is drawn, so
 * the vowel sign ि comes before its consonant and conjuncts are split by a space; when a document
 * shows that pattern throughout, it is put back. A document that is already in reading order is
 * left alone, so this never damages a good PDF.
 */
export function repairText(pages: string[]) {
  let unreadable = 0;
  const cleaned = pages.map((p) =>
    p.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFD]/g, () => {
      unreadable++;
      return "";
    }),
  );
  const all = cleaned.join("\n");
  const characters = all.replace(/\s+/g, "").length;
  const latin = (all.match(/[A-Za-z]/g) ?? []).length;
  const devanagari = (all.match(/[\u0900-\u097F]/gu) ?? []).length;
  let reordered = false;
  if (devanagari > 50) {
    // In reading order ि always follows a consonant. Drawn order puts it after spaces and vowels too.
    const signs = (all.match(/\u093F/g) ?? []).length;
    const stray = (all.match(new RegExp(`(?<!${CONSONANT}\\u093C?)\\u093F`, "gu")) ?? []).length;
    // Conjuncts are written with ् inside words; a ् before a space is rare except in broken text.
    const viramas = (all.match(/\u094D/g) ?? []).length;
    const split = (all.match(new RegExp(`\\u094D (?=${CONSONANT})`, "gu")) ?? []).length;
    const fixSigns = signs >= 5 && stray / signs > 0.2;
    const fixSplits = viramas >= 5 && split / viramas > 0.3;
    if (fixSigns || fixSplits) {
      reordered = fixSigns;
      for (let i = 0; i < cleaned.length; i++) {
        let p = cleaned[i]!;
        if (fixSplits) p = p.replace(new RegExp(`\\u094D (?=${CONSONANT})`, "gu"), "\u094D");
        if (fixSigns) p = p.replace(I_SIGN_FIRST, "$1\u093F");
        cleaned[i] = p;
      }
    }
  }
  return { pages: cleaned, unreadable, characters, devanagari, latin, reordered };
}
