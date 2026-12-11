import { countWords } from "@folio/shared";
import { XMLParser } from "fast-xml-parser";
import JSZip from "jszip";
import { HTMLElement, NodeType, parse as parseHtml, type Node } from "node-html-parser";
import path from "node:path/posix";
import { removeGutenbergBoilerplate } from "./gutenberg-clean";
import { sanitizeChapter } from "./sanitize";

export interface ParsedChapter {
  title: string;
  html: string;
  wordCount: number;
}

export interface ParsedEpub {
  title: string;
  subtitle: string | null;
  authors: string[];
  translators: string[];
  language: string;
  description: string | null;
  subjects: string[];
  cover: { data: Buffer; mediaType: string; ext: string } | null;
  chapters: ParsedChapter[];
  warnings: string[];
}

export class EpubError extends Error {}

/** Files whose only job is packaging, never reading. Matched against epub:type on body/section. */
const SKIP_TYPES = new Set([
  "cover",
  "titlepage",
  "halftitlepage",
  "imprint",
  "colophon",
  "copyright-page",
  "toc",
  "loi",
  "lot",
  "landmarks",
]);

/** Chunks shorter than this (a "Part One" page, an epigraph) are folded into the next chapter. */
const MIN_CHAPTER_WORDS = 40;

const MAX_UNZIPPED_BYTES = 200 * 1024 * 1024;

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  textNodeName: "#text",
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: true,
  htmlEntities: true,
  isArray: (name) => ["item", "itemref", "creator", "contributor", "subject", "meta", "navPoint", "title", "language", "description"].includes(name),
});

type XmlNode = Record<string, unknown>;

function text(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v).replace(/\s+/g, " ").trim();
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === "object") return text((v as XmlNode)["#text"]);
  return "";
}

function attr(v: unknown, name: string): string | undefined {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const a = (v as XmlNode)[`@_${name}`];
    return a == null ? undefined : String(a);
  }
  return undefined;
}

function list<T = XmlNode>(v: unknown): T[] {
  if (v == null) return [];
  return (Array.isArray(v) ? v : [v]) as T[];
}

function epubTypes(el: HTMLElement | null | undefined): string[] {
  return (el?.getAttribute("epub:type") ?? "").split(/\s+/).filter(Boolean);
}

export async function parseEpub(data: Buffer, opts: { gutenberg?: boolean } = {}): Promise<ParsedEpub> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new EpubError("The file is not a valid EPUB (it is not a zip archive).");
  }
  let unzipped = 0;
  const read = async (p: string) => {
    const f = zip.file(p) ?? zip.file(decodeURIComponent(p));
    if (!f) return null;
    const buf = await f.async("nodebuffer");
    unzipped += buf.length;
    if (unzipped > MAX_UNZIPPED_BYTES) throw new EpubError("The EPUB is too large once unpacked.");
    return buf;
  };
  const readText = async (p: string) => (await read(p))?.toString("utf8") ?? null;

  const containerXml = await readText("META-INF/container.xml");
  if (!containerXml) throw new EpubError("The EPUB has no META-INF/container.xml.");
  const containerDoc = xml.parse(containerXml) as XmlNode;
  const rootfiles = list(((containerDoc.container as XmlNode | undefined)?.rootfiles as XmlNode | undefined)?.rootfile);
  const opfPath = attr(rootfiles[0], "full-path");
  if (!opfPath) throw new EpubError("The EPUB does not say where its package file is.");
  const opfXml = await readText(opfPath);
  if (!opfXml) throw new EpubError(`The EPUB's package file ${opfPath} is missing.`);
  const opfDir = path.dirname(opfPath);
  const resolve = (base: string, href: string) => path.normalize(path.join(base === "." ? "" : base, href.split("#")[0]!));

  const pkg = (xml.parse(opfXml) as XmlNode).package as XmlNode | undefined;
  if (!pkg) throw new EpubError("The EPUB package file is not valid.");
  const metadata = (pkg.metadata ?? {}) as XmlNode;
  const metas = list(metadata.meta);
  const refines = (id: string | undefined, property: string) =>
    id ? metas.filter((m) => attr(m, "refines") === `#${id}` && attr(m, "property") === property).map((m) => text(m)) : [];

  // ── Metadata ────────────────────────────────────────────────────────────
  const titles = list(metadata.title);
  let title = text(titles[0]);
  let subtitle: string | null = null;
  for (const t of titles) {
    const type = refines(attr(t, "id"), "title-type")[0];
    if (type === "main") title = text(t);
    if (type === "subtitle") subtitle = text(t);
  }
  if (!title) throw new EpubError("The EPUB has no title.");

  // A person can carry several roles (Standard Ebooks lists "ann", "aut", "dto"... in any order).
  const rolesOf = (node: unknown) => {
    const opf2 = attr(node, "role");
    return opf2 ? [opf2] : refines(attr(node, "id"), "role");
  };
  const authors = list(metadata.creator)
    .filter((c) => rolesOf(c).length === 0 || rolesOf(c).includes("aut"))
    .map((c) => text(c))
    .filter(Boolean);
  const translators = [...list(metadata.creator), ...list(metadata.contributor)]
    .filter((c) => rolesOf(c).includes("trl"))
    .map((c) => text(c))
    .filter(Boolean);
  const language = text(list(metadata.language)[0]) || "en";
  const descriptionRaw = text(list(metadata.description)[0]);
  const description = descriptionRaw ? parseHtml(descriptionRaw).textContent.replace(/\s+/g, " ").trim() : null;
  const subjects = [...new Set(list(metadata.subject).map((s) => text(s)).filter(Boolean))];

  // ── Manifest, spine, cover ──────────────────────────────────────────────
  const manifest = new Map<string, { href: string; path: string; mediaType: string; properties: string[] }>();
  for (const item of list((pkg.manifest as XmlNode | undefined)?.item)) {
    const id = attr(item, "id");
    const href = attr(item, "href");
    if (!id || !href) continue;
    manifest.set(id, {
      href,
      path: resolve(opfDir, decodeURIComponent(href)),
      mediaType: attr(item, "media-type") ?? "",
      properties: (attr(item, "properties") ?? "").split(/\s+/).filter(Boolean),
    });
  }
  const spineNode = (pkg.spine ?? {}) as XmlNode;
  const spine = list(spineNode.itemref)
    .filter((r) => attr(r, "linear") !== "no")
    .map((r) => manifest.get(attr(r, "idref") ?? ""))
    .filter((m): m is NonNullable<typeof m> => Boolean(m && /html/.test(m.mediaType)));
  if (!spine.length) throw new EpubError("The EPUB has no readable pages.");

  let cover: ParsedEpub["cover"] = null;
  const coverItem =
    [...manifest.values()].find((m) => m.properties.includes("cover-image")) ??
    manifest.get(metas.find((m) => attr(m, "name") === "cover")?.["@_content"] as string);
  if (coverItem && /^image\/(jpeg|png|webp|gif)$/.test(coverItem.mediaType)) {
    const data = await read(coverItem.path);
    const ext = coverItem.mediaType.split("/")[1]!.replace("jpeg", "jpg");
    if (data) cover = { data, mediaType: coverItem.mediaType, ext };
  }

  // ── Table of contents: [file path, fragment id | null, label] in reading order ──
  const toc: { path: string; fragment: string | null; label: string }[] = [];
  const navItem = [...manifest.values()].find((m) => m.properties.includes("nav"));
  const ncxItem = manifest.get(attr(spineNode, "toc") ?? "") ?? [...manifest.values()].find((m) => m.mediaType === "application/x-dtbncx+xml");
  if (navItem) {
    const navHtml = await readText(navItem.path);
    if (navHtml) {
      const doc = parseHtml(navHtml);
      const nav = doc.querySelectorAll("nav").find((n) => epubTypes(n).includes("toc")) ?? doc.querySelector("nav");
      for (const a of nav?.querySelectorAll("a[href]") ?? []) {
        const href = a.getAttribute("href")!;
        toc.push({
          path: resolve(path.dirname(navItem.path), decodeURIComponent(href)),
          fragment: href.includes("#") ? decodeURIComponent(href.split("#")[1]!) : null,
          label: a.textContent.replace(/\s+/g, " ").trim(),
        });
      }
    }
  } else if (ncxItem) {
    const ncxXml = await readText(ncxItem.path);
    const walk = (points: XmlNode[]) => {
      for (const p of points) {
        const src = attr(p.content, "src");
        if (src) {
          toc.push({
            path: resolve(path.dirname(ncxItem.path), decodeURIComponent(src)),
            fragment: src.includes("#") ? decodeURIComponent(src.split("#")[1]!) : null,
            label: text((p.navLabel as XmlNode | undefined)?.text),
          });
        }
        walk(list(p.navPoint));
      }
    };
    if (ncxXml) {
      const ncx = (xml.parse(ncxXml) as XmlNode).ncx as XmlNode | undefined;
      walk(list((ncx?.navMap as XmlNode | undefined)?.navPoint));
    }
  }

  // ── Walk the spine, cut it into chapters ─────────────────────────────────
  const warnings: string[] = [];
  const chunks: { title: string | null; nodes: Node[] }[] = [];
  let gutenbergEnded = false;

  for (const item of spine) {
    if (gutenbergEnded) break;
    if (navItem && item.path === navItem.path) continue;
    const source = await readText(item.path);
    if (!source) {
      warnings.push(`Missing page ${item.href}; skipped.`);
      continue;
    }
    const doc = parseHtml(source, { comment: false });
    let body = doc.querySelector("body");
    if (!body) continue;
    if (epubTypes(body).some((t) => SKIP_TYPES.has(t))) continue;

    for (const junk of body.querySelectorAll("script, style, link, meta, img, svg, figure, video, audio, iframe, object, math")) {
      junk.remove();
    }
    if (opts.gutenberg) {
      const res = removeGutenbergBoilerplate(body);
      if (res.ended) gutenbergEnded = true;
    }
    // Descend through single wrappers (<section id="chapter-1">…) so a file with several chapters can be cut.
    let container: HTMLElement = body;
    while (true) {
      const elements = container.childNodes.filter((n): n is HTMLElement => n instanceof HTMLElement);
      const loose = container.childNodes.some((n) => n.nodeType === NodeType.TEXT_NODE && n.text.trim());
      if (elements.length !== 1 || loose) break;
      if (epubTypes(elements[0]).some((t) => SKIP_TYPES.has(t))) {
        container = new HTMLElement("div", {}, "");
        break;
      }
      container = elements[0]!;
    }
    if (!container.textContent.trim()) continue;

    const entries = toc.filter((e) => e.path === item.path);
    const fileEntry = entries.find((e) => !e.fragment);
    const anchored = entries.filter((e) => e.fragment && container.querySelector(`[id="${cssEscape(e.fragment)}"]`));

    if (!anchored.length) {
      // A page the contents list never mentions continues the chapter before it (long chapters
      // are often split across files).
      const prev = chunks.at(-1);
      if (!entries.length && toc.length && prev) {
        prev.nodes.push(...container.childNodes);
        continue;
      }
      chunks.push({ title: fileEntry?.label ?? entries[0]?.label ?? null, nodes: container.childNodes });
      continue;
    }

    // Cut at each top-level child holding a TOC anchor.
    const before = chunks.at(-1);
    let current: { title: string | null; nodes: Node[] } | null = fileEntry ? { title: fileEntry.label, nodes: [] } : null;
    const leading: Node[] = [];
    for (const child of container.childNodes) {
      const hit =
        child instanceof HTMLElement
          ? anchored.find((e) => child.id === e.fragment || child.querySelector(`[id="${cssEscape(e.fragment!)}"]`))
          : undefined;
      if (hit) {
        if (current) chunks.push(current);
        current = { title: hit.label, nodes: [child] };
      } else if (current) {
        current.nodes.push(child);
      } else {
        leading.push(child);
      }
    }
    // Content before the first chapter anchor: part of the previous chapter, or, at the very start
    // of the book, the title page and contents list, which the reader does not need.
    if (leading.some((n) => n.textContent.trim())) {
      if (before) before.nodes.push(...leading);
      else warnings.push("Dropped the title page and contents list before the first chapter.");
    }
    if (current) chunks.push(current);
  }

  // ── Clean, title and size each chunk ─────────────────────────────────────
  let built = chunks
    .map((c) => {
      const raw = c.nodes.map((n) => n.toString()).join("");
      const html = sanitizeChapter(raw);
      const plain = parseHtml(html).textContent;
      const heading = parseHtml(html).querySelector("h1, h2, h3, h4")?.textContent.replace(/\s+/g, " ").trim();
      return { title: (c.title || heading || "").slice(0, 200), html, wordCount: countWords(plain) };
    })
    .filter((c) => c.wordCount > 0);

  // Fold tiny chunks into the next one (or the previous one at the very end).
  const merged: ParsedChapter[] = [];
  let carry: ParsedChapter | null = null;
  for (const c of built) {
    const next: ParsedChapter = carry
      ? { title: c.wordCount >= MIN_CHAPTER_WORDS ? c.title || carry.title : carry.title || c.title, html: carry.html + c.html, wordCount: carry.wordCount + c.wordCount }
      : c;
    carry = null;
    if (next.wordCount < MIN_CHAPTER_WORDS) carry = next;
    else merged.push(next);
  }
  if (carry) {
    const last = merged.at(-1);
    if (last) {
      last.html += carry.html;
      last.wordCount += carry.wordCount;
    } else merged.push(carry);
  }
  built = merged.map((c, i) => ({ ...c, title: c.title || `Chapter ${i + 1}` }));
  if (!built.length) throw new EpubError("No readable text was found in the EPUB.");

  if (opts.gutenberg) {
    const mentions = built.filter((c) => /project gutenberg/i.test(c.html)).map((c) => c.title);
    if (mentions.length) {
      warnings.push(`Text still mentions Project Gutenberg in: ${mentions.slice(0, 5).join(", ")}. Remove the name or keep their license before publishing.`);
    }
  }

  return { title, subtitle, authors, translators, language, description, subjects, cover, chapters: built, warnings };
}

function cssEscape(id: string): string {
  return id.replace(/["\\]/g, "\\$&");
}
