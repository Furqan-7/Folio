/*
 * Positions in a chapter are character offsets into its text, counted over the text nodes in
 * document order. Marks only wrap text, never add any, so offsets stay valid after highlighting.
 */
import type { HighlightColor } from "../../lib/library";

export const HIGHLIGHT_SWATCH: Record<HighlightColor, string> = {
  grey: "#9a9a9a",
  yellow: "#e8c95a",
  green: "#7fc39a",
  blue: "#7aa7e0",
  pink: "#e08fb5",
};

function textNodes(root: Node): Text[] {
  const out: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) out.push(n as Text);
  return out;
}

/** Offset of a DOM position (as a Range or Selection gives it) inside root's text. */
export function offsetOf(root: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(root);
  try {
    range.setEnd(node, offset);
  } catch {
    return 0;
  }
  return range.toString().length;
}

/** Text node and offset inside it for a text offset. */
export function pointAt(root: HTMLElement, target: number): { node: Text; offset: number } | null {
  let seen = 0;
  const nodes = textNodes(root);
  for (const node of nodes) {
    const len = node.data.length;
    if (target <= seen + len) return { node, offset: Math.max(0, target - seen) };
    seen += len;
  }
  const last = nodes.at(-1);
  return last ? { node: last, offset: last.data.length } : null;
}

export function rangeFor(root: HTMLElement, start: number, end: number): Range | null {
  const a = pointAt(root, start);
  const b = pointAt(root, end);
  if (!a || !b) return null;
  const r = document.createRange();
  r.setStart(a.node, a.offset);
  r.setEnd(b.node, b.offset);
  return r;
}

/** Wraps [start, end) in <mark> elements, one per text node it crosses. */
export function wrapRange(root: HTMLElement, start: number, end: number, attrs: Record<string, string>) {
  let seen = 0;
  for (const node of textNodes(root)) {
    const len = node.data.length;
    const from = Math.max(start, seen);
    const to = Math.min(end, seen + len);
    seen += len;
    if (to <= from) continue;
    let target = node;
    if (from - (seen - len) > 0) target = target.splitText(from - (seen - len));
    if (to - from < target.data.length) target.splitText(to - from);
    if (!target.data.trim()) continue;
    const mark = document.createElement("mark");
    for (const [k, v] of Object.entries(attrs)) mark.setAttribute(k, v);
    target.parentNode!.insertBefore(mark, target);
    mark.appendChild(target);
    if (seen >= end) break;
  }
}

const BLOCKS = "p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, td, th, figcaption, dt, dd, header, hr";

/** Blocks in reading order, for working out where the reader is. */
export function blocks(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(BLOCKS)].filter((el) => !el.querySelector(BLOCKS) || el.matches("p, li"));
}

/** Text offset of the first block whose bottom is below y (viewport coordinates). */
export function offsetAtY(root: HTMLElement, list: HTMLElement[], y: number): { offset: number; el: HTMLElement | null } {
  let lo = 0;
  let hi = list.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]!.getBoundingClientRect().bottom > y) {
      found = mid;
      hi = mid - 1;
    } else lo = mid + 1;
  }
  const el = found >= 0 ? list[found]! : null;
  if (!el) return { offset: root.textContent?.length ?? 0, el: null };
  return { offset: offsetOf(root, el, 0), el };
}

/** The block holding a text offset: the first block with visible text at or after it. */
export function blockAt(root: HTMLElement, offset: number): HTMLElement | null {
  let seen = 0;
  for (const node of textNodes(root)) {
    const len = node.data.length;
    seen += len;
    if (seen <= offset || !node.data.trim()) continue;
    const block = node.parentElement?.closest(BLOCKS) as HTMLElement | null;
    if (block && root.contains(block)) return block;
  }
  return null;
}

/** One word, for the dictionary. */
export function singleWord(text: string): string | null {
  const t = text.trim().replace(/^[“”"'‘’(\[]+|[“”"'‘’)\].,;:!?—–-]+$/g, "");
  return /^[\p{L}][\p{L}'’-]{0,39}$/u.test(t) ? t : null;
}
