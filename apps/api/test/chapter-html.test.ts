import { describe, expect, it } from "vitest";
import { chapterBlocks, mergeChapters, retitleHeading, splitChapter, wordsIn } from "../src/lib/chapter-html";

describe("chapter HTML", () => {
  it("lists top-level blocks, looking inside one wrapper", () => {
    expect(chapterBlocks("<h2>One</h2>\n<p>a b</p>\n<p>c</p>")).toEqual(["<h2>One</h2>", "<p>a b</p>", "<p>c</p>"]);
    expect(chapterBlocks('<section id="x"><h2>One</h2><p>a</p></section>')).toEqual(["<h2>One</h2>", "<p>a</p>"]);
    expect(chapterBlocks("loose text <p>a</p>")).toBeNull();
  });

  it("splits between paragraphs, adding a heading unless one is already there", () => {
    const html = "<h2>Part 1</h2>\n<p>one two</p>\n<p>three</p>";
    const s = splitChapter(html, 2, "Chapter 2")!;
    expect(s.first).toBe("<h2>Part 1</h2>\n<p>one two</p>");
    expect(s.second).toBe("<h2>Chapter 2</h2>\n<p>three</p>");
    const h = splitChapter("<p>a</p>\n<h2>CHAPTER II</h2>\n<p>b</p>", 1, "CHAPTER II")!;
    expect(h.second).toBe("<h2>CHAPTER II</h2>\n<p>b</p>");
    expect(splitChapter(html, 0, "x")).toBeNull();
    expect(splitChapter(html, 3, "x")).toBeNull();
  });

  it("merges, dropping a heading the conversion made up", () => {
    expect(mergeChapters("<h2>I</h2>\n<p>a</p>", "<h2>Part 2</h2>\n<p>b</p>", "Part 2")).toBe("<h2>I</h2>\n<p>a</p>\n<p>b</p>");
    expect(mergeChapters("<p>a</p>", "<h2>Letter 4</h2>\n<p>b</p>", "Letter 4")).toContain("<h2>Letter 4</h2>");
  });

  it("renames the heading only when it matches the old title", () => {
    expect(retitleHeading("<h2>CHAPTER I</h2>\n<p>a</p>", "CHAPTER I", "One & Two")).toBe("<h2>One &amp; Two</h2>\n<p>a</p>");
    expect(retitleHeading("<h2>Something else</h2>", "CHAPTER I", "x")).toBeNull();
  });

  it("counts words in the text, not the tags", () => {
    expect(wordsIn("<h2>One</h2>\n<p>two <em>three</em></p>")).toBe(3);
  });
});
