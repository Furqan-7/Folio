import { splitSentences } from "@folio/shared";

const BLOCKS = new Set(["P", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "BLOCKQUOTE", "PRE", "TD", "TH", "DT", "DD", "FIGCAPTION", "HEADER", "HR", "TR"]);

/**
 * A chapter's text and sentences, counted exactly as the reader counts them (textContent of the
 * same HTML), so the sentence being spoken can be found in the page. Same rules as the worker.
 */
export function chapterSentences(html: string) {
  const doc = new DOMParser().parseFromString(`<div id="folio-root">${html}</div>`, "text/html");
  const root = doc.getElementById("folio-root")!;
  let text = "";
  const blockStarts: number[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += (node as Text).data;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (BLOCKS.has((node as Element).tagName)) blockStarts.push(text.length);
    node.childNodes.forEach(walk);
  };
  root.childNodes.forEach(walk);
  return { text, sentences: splitSentences(text, 600, blockStarts) };
}

/** Index of the sentence holding a text offset (or the next one after it). */
export function sentenceAt(sentences: { start: number; end: number }[], offset: number) {
  let lo = 0;
  let hi = sentences.length - 1;
  let found = sentences.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (sentences[mid]!.end > offset) {
      found = mid;
      hi = mid - 1;
    } else lo = mid + 1;
  }
  return Math.max(0, found);
}
