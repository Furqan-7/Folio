import { countWords } from "@folio/shared";
import { HTMLElement, NodeType, parse } from "node-html-parser";

/**
 * Chapter HTML edits for the preview page: split a chapter at a paragraph, merge one into the
 * chapter before it, and keep its heading in step with a new title. Pure, so they are tested on
 * their own.
 */

const WRAPPERS = new Set(["div", "section", "article", "main", "body"]);
const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
/** Titles the PDF converter makes up when it finds no heading; merged chapters drop these. */
const MADE_UP_TITLE = /^(Part \d+|Opening)$/;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const elements = (el: HTMLElement) => el.childNodes.filter((n): n is HTMLElement => n.nodeType === NodeType.ELEMENT_NODE);
const strayText = (el: HTMLElement) => el.childNodes.some((n) => n.nodeType === NodeType.TEXT_NODE && n.text.trim());

/** The element whose children are the chapter's paragraphs: the root, or a lone wrapper around everything. */
function container(html: string): HTMLElement {
  let el = parse(html);
  for (;;) {
    const kids = elements(el);
    if (kids.length === 1 && WRAPPERS.has(kids[0]!.rawTagName.toLowerCase()) && !strayText(el)) el = kids[0]!;
    else return el;
  }
}

/** The chapter's top-level blocks (headings, paragraphs, verse, tables…) as HTML, in order. null if text sits outside any block, so a split can't be placed cleanly. */
export function chapterBlocks(html: string): string[] | null {
  const el = container(html);
  if (strayText(el)) return null;
  return elements(el).map((b) => b.outerHTML);
}

export function textOf(html: string): string {
  return parse(html).textContent;
}

export function wordsIn(html: string): number {
  return countWords(textOf(html));
}

/** Cuts a chapter in two: blocks before `at` stay, the rest become a new chapter under its own heading. */
export function splitChapter(html: string, at: number, newTitle: string): { first: string; second: string } | null {
  const blocks = chapterBlocks(html);
  if (!blocks || at < 1 || at >= blocks.length) return null;
  const rest = blocks.slice(at);
  // The new chapter opens with its own heading, unless the block it starts at already is one.
  const head = parse(rest[0]!).firstChild;
  const startsWithHeading = head instanceof HTMLElement && HEADINGS.has(head.rawTagName.toLowerCase());
  return {
    first: blocks.slice(0, at).join("\n"),
    second: (startsWithHeading ? "" : `<h2>${esc(newTitle)}</h2>\n`) + rest.join("\n"),
  };
}

/** Appends a chapter to the one before it. A heading the converter made up ("Part 3") is dropped; a real one stays. */
export function mergeChapters(previous: string, next: string, nextTitle: string): string {
  const blocks = chapterBlocks(next);
  if (blocks && MADE_UP_TITLE.test(nextTitle) && blocks.length > 1) {
    const first = parse(blocks[0]!).firstChild;
    if (first instanceof HTMLElement && HEADINGS.has(first.rawTagName.toLowerCase())) return `${previous}\n${blocks.slice(1).join("\n")}`;
  }
  return `${previous}\n${next}`;
}

/** Changes the chapter's opening heading to a new title, if it shows the old one. null when there is no such heading. */
export function retitleHeading(html: string, oldTitle: string, newTitle: string): string | null {
  const blocks = chapterBlocks(html);
  if (!blocks?.length) return null;
  const first = parse(blocks[0]!).firstChild;
  if (!(first instanceof HTMLElement) || !HEADINGS.has(first.rawTagName.toLowerCase())) return null;
  if (first.textContent.trim() !== oldTitle.trim()) return null;
  const tag = first.rawTagName.toLowerCase();
  return [`<${tag}>${esc(newTitle)}</${tag}>`, ...blocks.slice(1)].join("\n");
}
