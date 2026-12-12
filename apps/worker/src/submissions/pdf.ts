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
}

const HEADING = /^(chapter|book|part|letter|canto|act)\s+([0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|[a-z]+teen|twenty[\w-]*|thirty[\w-]*|forty[\w-]*|fifty[\w-]*)\b.{0,60}$/i;
const ROMAN = /^[IVXLC]{1,7}\.?$/;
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
  const { text, totalPages } = await extractText(doc, { mergePages: false });
  const warnings: string[] = [];

  // Lines that repeat at the top or bottom of most pages are running heads, not text.
  const edges = new Map<string, number>();
  for (const page of text) {
    const lines = page.split("\n").map((l) => l.trim()).filter(Boolean);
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
    if (HEADING.test(line) || (ROMAN.test(line) && !para)) {
      flush();
      blocks.push({ heading: true, text: line });
      continue;
    }
    para = para.endsWith("-") && /^[a-z]/.test(line) ? para.slice(0, -1) + line : para ? `${para} ${line}` : line;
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
  return { title, pages: totalPages, emptyPages, chapters, warnings };
}
