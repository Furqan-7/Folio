import type { HTMLElement } from "node-html-parser";

const START = /\*{3}\s*START OF (THE|THIS) PROJECT GUTENBERG/i;
const END = /\*{3}\s*END OF (THE|THIS) PROJECT GUTENBERG/i;

/**
 * Removes Project Gutenberg's header, footer and license from one page, in place.
 *
 * Their license applies only while the Project Gutenberg name is kept. The importer removes the
 * boilerplate and the name, which leaves the plain public domain text (see their license, section 1.C).
 *
 * Returns ended: true once the end-of-book marker has been seen; later pages are license text only.
 */
export function removeGutenbergBoilerplate(body: HTMLElement): { ended: boolean } {
  let ended = false;
  for (const el of body.querySelectorAll('#pg-header, #pg-footer, .pg-boilerplate, [id^="pg-header"], [id^="pg-footer"]')) {
    if (/footer/i.test(el.id) || el.classList.contains("pgfooter")) ended = true;
    el.remove();
  }

  const blocks = body.querySelectorAll("p, div, pre, span, h1, h2, h3, h4, h5, h6, section");
  const startEl = blocks.find((el) => START.test(ownText(el)));
  if (startEl) removeAround(startEl, body, "before");
  const endEl = body.querySelectorAll("p, div, pre, span, h1, h2, h3, h4, h5, h6, section").find((el) => END.test(ownText(el)));
  if (endEl) {
    removeAround(endEl, body, "after");
    ended = true;
  }
  return { ended };
}

/** The element's text without its child elements' text, so a wrapper div does not match. */
function ownText(el: HTMLElement): string {
  return el.childNodes
    .filter((n) => n.nodeType === 3)
    .map((n) => n.text)
    .join(" ");
}

/** Removes `el` and everything before it (or after it) in document order, up to `root`. */
function removeAround(el: HTMLElement, root: HTMLElement, side: "before" | "after") {
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    const parent: HTMLElement | null = node.parentNode;
    if (!parent) break;
    const siblings = parent.childNodes;
    const i = siblings.indexOf(node);
    const doomed = side === "before" ? siblings.slice(0, i) : siblings.slice(i + 1);
    for (const s of doomed) parent.removeChild(s);
    node = parent;
  }
  el.remove();
}
