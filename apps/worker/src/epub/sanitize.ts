import sanitizeHtml from "sanitize-html";

/**
 * Keeps the structure a reader needs (paragraphs, headings, emphasis, lists, tables, verse line
 * breaks) and drops everything else: scripts, styles, links, images and all attributes but a few.
 * Text inside dropped tags (like <a>) is kept.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6",
    "em", "i", "strong", "b", "u", "s", "small", "sub", "sup", "mark",
    "blockquote", "q", "cite", "abbr", "dfn", "code", "pre", "span", "div",
    "section", "article", "header", "footer", "aside",
    "ul", "ol", "li", "dl", "dt", "dd",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption",
  ],
  allowedAttributes: {
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan", "scope"],
    ol: ["start"],
    abbr: ["title"],
    "*": ["lang"],
  },
  disallowedTagsMode: "discard",
  nonTextTags: ["script", "style", "textarea", "option", "noscript", "title", "head"],
  exclusiveFilter: (frame) => ["div", "section", "article", "header", "footer", "aside"].includes(frame.tag) && !frame.text.trim(),
};

export function sanitizeChapter(html: string): string {
  return sanitizeHtml(html, OPTIONS)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
