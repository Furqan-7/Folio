import { XMLParser } from "fast-xml-parser";

/**
 * Project Gutenberg. Files come from a mirror that carries the cache/epub tree, never from
 * gutenberg.org itself (their robot policy). Metadata comes from the per-book RDF record.
 */
export function gutenbergSource(id: number, mirrorUrl: string) {
  const base = mirrorUrl.replace(/\/+$/, "");
  return {
    sourceId: String(id),
    sourceUrl: `https://www.gutenberg.org/ebooks/${id}`,
    epubUrl: `${base}/cache/epub/${id}/pg${id}-images.epub`,
    rdfUrl: `${base}/cache/epub/${id}/pg${id}.rdf`,
    license: "public-domain",
    licenseUrl: null,
  };
}

export interface GutenbergAgent {
  name: string;
  birthYear: number | null;
  deathYear: number | null;
}

export interface GutenbergRecord {
  title: string | null;
  authors: GutenbergAgent[];
  translators: GutenbergAgent[];
  language: string | null;
  subjects: string[];
  /** The rights statement, e.g. "Public domain in the USA." */
  rights: string | null;
  usPublicDomain: boolean;
}

const rdf = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  textNodeName: "#text",
  parseTagValue: false,
  isArray: (name) => ["creator", "trl", "subject", "language", "agent", "alias"].includes(name),
});

type X = Record<string, unknown>;
const arr = (v: unknown): X[] => (v == null ? [] : ((Array.isArray(v) ? v : [v]) as X[]));
const str = (v: unknown): string | null => {
  if (v == null) return null;
  if (typeof v === "string" || typeof v === "number") return String(v).trim() || null;
  if (typeof v === "object" && "#text" in (v as X)) return str((v as X)["#text"]);
  return null;
};
const year = (v: unknown): number | null => {
  const s = str(v);
  if (!s) return null;
  const m = s.match(/^-?\d{1,4}/);
  return m ? Number(m[0]) : null;
};

/** "Austen, Jane" → "Jane Austen"; "Tolstoy, Leo, graf" → "Leo Tolstoy". Leaves other forms alone. */
export function displayName(name: string): string {
  const parts = name.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return name.trim();
  const first = parts[1]!.replace(/\s*\(.*\)\s*$/, "");
  return `${first} ${parts[0]}`.replace(/\s+/g, " ").trim();
}

function agents(nodes: unknown): GutenbergAgent[] {
  return arr(nodes)
    .flatMap((n) => arr(n.agent))
    .map((a) => ({ name: displayName(str(a.name) ?? ""), birthYear: year(a.birthdate), deathYear: year(a.deathdate) }))
    .filter((a) => a.name);
}

export function parseGutenbergRdf(xmlText: string): GutenbergRecord {
  const doc = rdf.parse(xmlText) as X;
  const ebook = ((doc.RDF as X | undefined)?.ebook ?? {}) as X;
  const language = arr(ebook.language)
    .map((l) => str((l.Description as X | undefined)?.value))
    .find(Boolean);
  const subjects = arr(ebook.subject)
    .map((s) => s.Description as X | undefined)
    .filter((d) => {
      const scheme = (d?.memberOf as X | undefined)?.["@_resource"];
      return !scheme || String(scheme).endsWith("LCSH");
    })
    .map((d) => str(d?.value))
    .filter((s): s is string => Boolean(s));
  const rights = str(ebook.rights);
  return {
    title: str(ebook.title)?.replace(/\s*\n\s*/g, ": ") ?? null,
    authors: agents(ebook.creator),
    translators: agents(ebook.trl),
    language: language ?? null,
    subjects: [...new Set(subjects)],
    rights,
    usPublicDomain: rights?.toLowerCase().startsWith("public domain in the usa") ?? false,
  };
}
