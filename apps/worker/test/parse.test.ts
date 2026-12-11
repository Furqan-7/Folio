import { sanitizeChapter } from "../src/epub/sanitize";
import { describe, expect, it } from "vitest";
import { parseEpub, EpubError } from "../src/epub/parse";
import { displayName, gutenbergSource, parseGutenbergRdf } from "../src/sources/gutenberg";
import { standardEbooksSource } from "../src/sources/standard-ebooks";
import { gutenbergEpub, gutenbergRdf, standardEbooksEpub } from "./fixtures";

describe("Standard Ebooks EPUB", () => {
  it("reads metadata, cover and chapters, skipping packaging pages", async () => {
    const book = await parseEpub(await standardEbooksEpub({ translator: "Constance Garnett" }));
    expect(book.title).toBe("Pride and Prejudice");
    expect(book.authors).toEqual(["Jane Austen"]);
    expect(book.translators).toEqual(["Constance Garnett"]);
    expect(book.language).toBe("en-GB");
    expect(book.description).toBe("A young woman & a proud man misjudge each other.");
    expect(book.subjects).toEqual(["Love stories", "Social classes -- Fiction"]);
    expect(book.cover?.mediaType).toBe("image/jpeg");
    expect(book.cover?.ext).toBe("jpg");
    // "Volume I" is too short to stand alone, so it opens chapter I.
    expect(book.chapters.map((c) => c.title)).toEqual(["I", "II"]);
    expect(book.chapters[0]!.html).toContain("Volume I");
    const all = book.chapters.map((c) => c.html).join("");
    expect(all).not.toMatch(/Colophon|Uncopyright|Standard Ebooks|Titlepage/);
  });

  it("sanitizes chapter HTML", async () => {
    const book = await parseEpub(await standardEbooksEpub());
    const html = book.chapters[0]!.html;
    expect(html).toContain("It is a truth universally acknowledged");
    expect(html).toContain("<i>text</i>");
    expect(html).not.toMatch(/<script|alert\(1\)|onclick|style=|<img|<a |epub:type|href=/);
    expect(book.chapters[0]!.wordCount).toBeGreaterThan(80);
  });

  it("turns note references into superscripts", () => {
    const html = sanitizeChapter('<p>Verus<a href="endnotes.xhtml#note-1" id="noteref-1" epub:type="noteref">1</a> and <a href="x.html">a link</a>.</p>');
    expect(html).toBe("<p>Verus<sup>1</sup> and a link.</p>");
  });

  it("builds the download URL from the book URL", () => {
    expect(standardEbooksSource("https://standardebooks.org/ebooks/leo-tolstoy/war-and-peace/louise-maude_aylmer-maude/").epubUrl).toBe(
      "https://standardebooks.org/ebooks/leo-tolstoy/war-and-peace/louise-maude_aylmer-maude/downloads/leo-tolstoy_war-and-peace_louise-maude_aylmer-maude.epub",
    );
    expect(() => standardEbooksSource("https://example.com/ebooks/a/b")).toThrow();
  });
});

describe("Gutenberg EPUB", () => {
  it("removes the header, footer and license, and cuts chapters at the contents anchors", async () => {
    const book = await parseEpub(await gutenbergEpub(), { gutenberg: true });
    expect(book.chapters.map((c) => c.title)).toEqual(["Letter 1", "Chapter 1", "Chapter 2"]);
    const all = book.chapters.map((c) => c.html).join("");
    expect(all).not.toMatch(/Project Gutenberg|START OF|END OF|License text|CONTENTS/i);
    expect(book.chapters[2]!.html).toContain("words of chapter two");
    expect(book.warnings.join(" ")).toContain("Dropped the title page");
    expect(book.warnings.join(" ")).not.toContain("still mentions");
    expect(book.cover?.ext).toBe("jpg");
  });

  it("reads the catalog record", () => {
    const r = parseGutenbergRdf(gutenbergRdf({ translator: { name: "Garnett, Constance", death: "1946" } }));
    expect(r.authors).toEqual([{ name: "Mary Wollstonecraft Shelley", birthYear: 1797, deathYear: 1851 }]);
    expect(r.translators).toEqual([{ name: "Constance Garnett", birthYear: null, deathYear: 1946 }]);
    expect(r.language).toBe("en");
    expect(r.subjects).toEqual(["Science fiction", "Monsters -- Fiction"]);
    expect(r.usPublicDomain).toBe(true);
    expect(parseGutenbergRdf(gutenbergRdf({ rights: "Copyrighted. Read the copyright notice inside this book for details." })).usPublicDomain).toBe(false);
  });

  it("turns catalog names around and uses the mirror", () => {
    expect(displayName("Austen, Jane")).toBe("Jane Austen");
    expect(displayName("Tolstoy, Leo, graf")).toBe("Leo Tolstoy");
    expect(displayName("Homer")).toBe("Homer");
    expect(gutenbergSource(84, "https://mirror.example/gutenberg/").epubUrl).toBe("https://mirror.example/gutenberg/cache/epub/84/pg84-images.epub");
  });
});

describe("bad files", () => {
  it("rejects files that are not EPUBs", async () => {
    await expect(parseEpub(Buffer.from("%PDF-1.4 not an epub"))).rejects.toBeInstanceOf(EpubError);
  });
});
