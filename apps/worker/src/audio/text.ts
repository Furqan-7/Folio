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
