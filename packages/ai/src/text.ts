import { NodeType, parse, type HTMLElement, type Node, type TextNode } from "node-html-parser";

const BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "blockquote", "pre", "td", "th", "dt", "dd", "figcaption", "header", "hr", "tr"]);

/**
 * A chapter's text exactly as the reader counts it (the browser's textContent of the same HTML),
 * with the offsets where blocks start, so sentence offsets line up with highlights and read-along.
 */
export function chapterText(html: string): { text: string; blockStarts: number[] } {
  let text = "";
  const blockStarts: number[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === NodeType.TEXT_NODE) {
      text += (node as TextNode).text;
      return;
    }
    if (node.nodeType !== NodeType.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (el.rawTagName && BLOCKS.has(el.rawTagName.toLowerCase())) blockStarts.push(text.length);
    for (const child of el.childNodes) walk(child);
  };
  walk(parse(html));
  return { text, blockStarts };
}

/**
 * Splits a chapter into passages of about `maxChars` for the Ask the book index, breaking at
 * paragraph starts (and inside very long paragraphs at sentence ends). Offsets are into `text`.
 */
export function chunkText(text: string, blockStarts: number[], maxChars: number): { start: number; end: number }[] {
  const bounds = [...new Set([0, ...blockStarts.filter((b) => b > 0 && b < text.length), text.length])].sort((a, b) => a - b);
  // Paragraph spans, with long ones cut at sentence ends.
  const pieces: { start: number; end: number }[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    let start = bounds[i]!;
    const end = bounds[i + 1]!;
    while (end - start > maxChars) {
      const window = text.slice(start, start + maxChars);
      let cut = Math.max(window.lastIndexOf(". "), window.lastIndexOf("? "), window.lastIndexOf("! "), window.lastIndexOf("” "));
      if (cut < maxChars / 3) cut = window.lastIndexOf(" ");
      if (cut <= 0) cut = maxChars - 1;
      pieces.push({ start, end: start + cut + 1 });
      start += cut + 1;
    }
    pieces.push({ start, end });
  }
  // Join neighbours up to the size limit.
  const out: { start: number; end: number }[] = [];
  for (const p of pieces) {
    const last = out[out.length - 1];
    if (last && p.end - last.start <= maxChars) last.end = p.end;
    else out.push({ ...p });
  }
  return out
    .map((c) => {
      let { start, end } = c;
      while (start < end && /\s/.test(text[start]!)) start++;
      while (end > start && /\s/.test(text[end - 1]!)) end--;
      return { start, end };
    })
    .filter((c) => c.end - c.start > 0);
}

const words = (s: string) =>
  [...s.matchAll(/[\p{L}\p{N}’']+/gu)].map((m) => ({ word: m[0].toLowerCase().replace(/’/g, "'"), start: m.index!, end: m.index! + m[0].length }));

/**
 * The copying check: runs of `n` or more words in `draft` that also appear, in order, in `source`.
 * Summaries must be in Folio's own words, so the reviewer sees every run this finds.
 */
export function copiedRuns(draft: string, sources: string[], n: number): string[] {
  const grams = new Set<string>();
  for (const source of sources) {
    const w = words(source).map((x) => x.word);
    for (let i = 0; i + n <= w.length; i++) grams.add(w.slice(i, i + n).join(" "));
  }
  const d = words(draft);
  const runs: string[] = [];
  let runStart = -1;
  let runEnd = -1;
  for (let i = 0; i + n <= d.length; i++) {
    const hit = grams.has(
      d
        .slice(i, i + n)
        .map((x) => x.word)
        .join(" "),
    );
    if (hit) {
      if (runStart >= 0 && i <= runEnd) runEnd = i + n - 1;
      else {
        if (runStart >= 0) runs.push(draft.slice(d[runStart]!.start, d[runEnd]!.end));
        runStart = i;
        runEnd = i + n - 1;
      }
    }
  }
  if (runStart >= 0) runs.push(draft.slice(d[runStart]!.start, d[runEnd]!.end));
  return runs;
}

/** The text with a line break at every block start, for checks that compare words across paragraphs. */
export function withBreaks(text: string, blockStarts: number[]): string {
  let out = "";
  let at = 0;
  for (const b of [...new Set(blockStarts)].sort((x, y) => x - y)) {
    if (b <= at) continue;
    out += text.slice(at, b) + "\n";
    at = b;
  }
  return out + text.slice(at);
}
