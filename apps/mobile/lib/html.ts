/**
 * Chapter HTML into blocks a native screen can render. Offsets count characters exactly as the web
 * reader counts them (the textContent of the same HTML), so a position saved on the phone opens at
 * the same place on the web and the other way round. Pure: no React Native imports, so it's tested.
 */

const BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "blockquote", "pre", "td", "th", "dt", "dd", "figcaption", "header", "hr", "tr"]);
const SKIP = new Set(["script", "style", "template"]);
const ITALIC = new Set(["em", "i", "cite", "dfn", "var"]);
const BOLD = new Set(["strong", "b"]);

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", shy: "­", copy: "©", eacute: "é", egrave: "è", aelig: "æ",
  oelig: "œ", ccedil: "ç", uuml: "ü", ouml: "ö", auml: "ä", szlig: "ß", middot: "·", deg: "°", pound: "£", sect: "§",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    }
    return NAMED[code.toLowerCase()] ?? m;
  });
}

export type BlockKind = "p" | "h" | "quote" | "li" | "pre" | "hr";

export interface Span {
  start: number;
  end: number;
  italic?: boolean;
  bold?: boolean;
}

export interface Block {
  kind: BlockKind;
  level?: number;
  /** Offset of the block's first character in the chapter's text. */
  start: number;
  end: number;
  /** Inline runs with their own style, offsets in the chapter's text. */
  spans: Span[];
}

export interface ParsedChapter {
  text: string;
  blocks: Block[];
}

export function parseChapter(html: string): ParsedChapter {
  let text = "";
  const opens: { start: number; tag: string; level?: number }[] = [];
  const styleStack: string[] = [];
  const spans: Span[] = [];
  let skipDepth = 0;
  let quoteDepth = 0;
  const quoteAt: number[] = [];

  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*?(\/?)>|([^<]+)|</g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[0].startsWith("<!--")) continue;
    if (m[4] !== undefined || m[0] === "<") {
      if (skipDepth === 0) {
        const data = m[4] !== undefined ? decodeEntities(m[4]) : "<";
        const style = currentStyle(styleStack);
        if (style && data) spans.push({ start: text.length, end: text.length + data.length, ...style });
        text += data;
      }
      continue;
    }
    const closing = m[1] === "/";
    const tag = m[2]!.toLowerCase();
    const selfClosing = m[3] === "/" || tag === "br" || tag === "img" || tag === "hr" || tag === "wbr";
    if (SKIP.has(tag)) {
      if (!selfClosing) skipDepth += closing ? -1 : 1;
      skipDepth = Math.max(0, skipDepth);
      continue;
    }
    if (skipDepth) continue;
    if (closing) {
      if (ITALIC.has(tag) || BOLD.has(tag)) {
        const i = styleStack.lastIndexOf(tag);
        if (i >= 0) styleStack.splice(i, 1);
      }
      if (tag === "blockquote") quoteDepth = Math.max(0, quoteDepth - 1);
      continue;
    }
    if (ITALIC.has(tag) || BOLD.has(tag)) {
      if (!selfClosing) styleStack.push(tag);
      continue;
    }
    if (BLOCKS.has(tag)) {
      const level = /^h[1-6]$/.test(tag) ? Number(tag[1]) : undefined;
      opens.push({ start: text.length, tag: tag === "p" && quoteDepth > 0 ? "blockquote-p" : tag, level });
      if (tag === "blockquote") {
        quoteDepth += 1;
        quoteAt.push(text.length);
      }
    }
  }

  const blocks: Block[] = [];
  for (let i = 0; i < opens.length; i += 1) {
    const o = opens[i]!;
    const end = i + 1 < opens.length ? opens[i + 1]!.start : text.length;
    const kind: BlockKind =
      o.tag === "hr" ? "hr"
      : o.level ? "h"
      : o.tag === "blockquote" || o.tag === "blockquote-p" ? "quote"
      : o.tag === "li" || o.tag === "dd" || o.tag === "dt" ? "li"
      : o.tag === "pre" ? "pre"
      : "p";
    if (kind !== "hr" && !text.slice(o.start, end).trim()) continue;
    blocks.push({ kind, level: o.level, start: o.start, end, spans: spans.filter((s) => s.start < end && s.end > o.start) });
  }
  // Text before the first block (a chapter without <p> tags) still shows.
  const first = blocks[0]?.start ?? text.length;
  if (text.slice(0, first).trim()) blocks.unshift({ kind: "p", start: 0, end: first, spans: spans.filter((s) => s.start < first) });
  return { text, blocks };
}

function currentStyle(stack: string[]): { italic?: boolean; bold?: boolean } | null {
  const italic = stack.some((t) => ITALIC.has(t));
  const bold = stack.some((t) => BOLD.has(t));
  return italic || bold ? { ...(italic ? { italic } : {}), ...(bold ? { bold } : {}) } : null;
}

/** The runs of a block's text, each plain or styled, with whitespace collapsed like a browser does. */
export function blockRuns(text: string, block: Block): { text: string; italic?: boolean; bold?: boolean }[] {
  const runs: { text: string; italic?: boolean; bold?: boolean }[] = [];
  let at = block.start;
  for (const s of block.spans) {
    const start = Math.max(s.start, block.start);
    const end = Math.min(s.end, block.end);
    if (start > at) runs.push({ text: text.slice(at, start) });
    runs.push({ text: text.slice(start, end), italic: s.italic, bold: s.bold });
    at = end;
  }
  if (at < block.end) runs.push({ text: text.slice(at, block.end) });
  const pre = block.kind === "pre";
  const out = runs.map((r) => ({ ...r, text: pre ? r.text : r.text.replace(/\s+/g, " ") }));
  if (!pre && out.length) {
    out[0]!.text = out[0]!.text.replace(/^ /, "");
    out[out.length - 1]!.text = out[out.length - 1]!.text.replace(/ $/, "");
  }
  return out.filter((r) => r.text.length > 0);
}

/** The block holding a text offset, or the nearest one before it. */
export function blockIndexAt(blocks: Block[], offset: number): number {
  let found = 0;
  for (let i = 0; i < blocks.length; i += 1) {
    if (blocks[i]!.start <= offset) found = i;
    else break;
  }
  return found;
}
