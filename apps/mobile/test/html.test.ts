import { describe, expect, it } from "vitest";
import { blockIndexAt, blockRuns, decodeEntities, parseChapter } from "../lib/html";

describe("parseChapter", () => {
  const html = `<h2>Chapter 1</h2>\n<p>It was a <em>dark</em> night &amp; cold.</p>\n<blockquote><p>A quote.</p></blockquote><p>Last&#8212;line</p>`;

  it("counts offsets like textContent", () => {
    const { text } = parseChapter(html);
    expect(text).toBe("Chapter 1\nIt was a dark night & cold.\nA quote.Last—line");
  });

  it("splits blocks with kinds and styles", () => {
    const { text, blocks } = parseChapter(html);
    expect(blocks.map((b) => b.kind)).toEqual(["h", "p", "quote", "p"]);
    expect(blockRuns(text, blocks[1]!)).toEqual([{ text: "It was a " }, { text: "dark", italic: true, bold: undefined }, { text: " night & cold." }]);
    expect(text.slice(blocks[2]!.start, blocks[2]!.end)).toBe("A quote.");
  });

  it("finds the block at an offset", () => {
    const { blocks } = parseChapter(html);
    expect(blockIndexAt(blocks, 0)).toBe(0);
    expect(blockIndexAt(blocks, 15)).toBe(1);
    expect(blockIndexAt(blocks, 999)).toBe(3);
  });

  it("keeps text outside any block and skips scripts", () => {
    const { text, blocks } = parseChapter("Loose text<script>x()</script><p>Then a paragraph</p>");
    expect(text).toBe("Loose textThen a paragraph");
    expect(blocks).toHaveLength(2);
  });

  it("decodes entities", () => {
    expect(decodeEntities("&ldquo;Hi&rdquo; &#x2019; &unknown;")).toBe("“Hi” ’ &unknown;");
  });
});
