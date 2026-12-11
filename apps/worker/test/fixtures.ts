import JSZip from "jszip";

const para = (n: number, word = "word") => `<p>${Array.from({ length: n }, (_, i) => `${word}${i}`).join(" ")}.</p>`;
const xhtml = (body: string, bodyType = "bodymatter") =>
  `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" epub:prefix="z3998: http://www.daisy.org/z3998/2012/vocab/structure/">
<head><title>x</title><link href="../css/core.css" rel="stylesheet" type="text/css"/></head>
<body epub:type="${bodyType}">${body}</body></html>`;

const container = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="epub/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);

/** A small book laid out the way Standard Ebooks builds theirs (EPUB 3, one chapter per file). */
export async function standardEbooksEpub(opts: { translator?: string } = {}) {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip");
  zip.file("META-INF/container.xml", container);
  const contributor = opts.translator
    ? `<dc:contributor id="translator">${opts.translator}</dc:contributor><meta property="role" refines="#translator" scheme="marc:relators">ann</meta><meta property="role" refines="#translator" scheme="marc:relators">trl</meta>`
    : "";
  zip.file(
    "epub/content.opf",
    `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">url:https://standardebooks.org/ebooks/jane-austen/pride-and-prejudice</dc:identifier>
    <dc:title id="title">Pride and Prejudice</dc:title>
    <meta property="title-type" refines="#title">main</meta>
    <dc:creator id="author">Jane Austen</dc:creator>
    <meta property="role" refines="#author" scheme="marc:relators">ann</meta>
    <meta property="role" refines="#author" scheme="marc:relators">aut</meta>
    ${contributor}
    <dc:language>en-GB</dc:language>
    <dc:description id="description">A young woman &amp; a proud man misjudge each other.</dc:description>
    <dc:subject id="subject-1">Love stories</dc:subject>
    <dc:subject id="subject-2">Social classes -- Fiction</dc:subject>
  </metadata>
  <manifest>
    <item href="toc.xhtml" id="toc.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item href="images/cover.jpg" id="cover.jpg" media-type="image/jpeg" properties="cover-image"/>
    <item href="text/titlepage.xhtml" id="titlepage.xhtml" media-type="application/xhtml+xml"/>
    <item href="text/imprint.xhtml" id="imprint.xhtml" media-type="application/xhtml+xml"/>
    <item href="text/volume-1.xhtml" id="volume-1.xhtml" media-type="application/xhtml+xml"/>
    <item href="text/chapter-1.xhtml" id="chapter-1.xhtml" media-type="application/xhtml+xml"/>
    <item href="text/chapter-2.xhtml" id="chapter-2.xhtml" media-type="application/xhtml+xml"/>
    <item href="text/colophon.xhtml" id="colophon.xhtml" media-type="application/xhtml+xml"/>
    <item href="text/uncopyright.xhtml" id="uncopyright.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="titlepage.xhtml"/><itemref idref="imprint.xhtml"/><itemref idref="volume-1.xhtml"/>
    <itemref idref="chapter-1.xhtml"/><itemref idref="chapter-2.xhtml"/>
    <itemref idref="colophon.xhtml"/><itemref idref="uncopyright.xhtml"/>
  </spine>
</package>`,
  );
  zip.file(
    "epub/toc.xhtml",
    xhtml(
      `<nav id="toc" epub:type="toc"><h2>Table of Contents</h2><ol>
        <li><a href="text/titlepage.xhtml">Titlepage</a></li>
        <li><a href="text/imprint.xhtml">Imprint</a></li>
        <li><a href="text/volume-1.xhtml">Volume I</a><ol>
          <li><a href="text/chapter-1.xhtml">I</a></li>
          <li><a href="text/chapter-2.xhtml">II</a></li></ol></li>
        <li><a href="text/colophon.xhtml">Colophon</a></li>
        <li><a href="text/uncopyright.xhtml">Uncopyright</a></li></ol></nav>`,
      "frontmatter",
    ),
  );
  zip.file("epub/images/cover.jpg", JPEG);
  zip.file("epub/text/titlepage.xhtml", xhtml(`<section id="titlepage" epub:type="titlepage"><h1>Pride and Prejudice</h1></section>`, "frontmatter"));
  zip.file("epub/text/imprint.xhtml", xhtml(`<section id="imprint" epub:type="imprint"><p>This ebook was produced by Standard Ebooks.</p></section>`, "frontmatter"));
  zip.file("epub/text/volume-1.xhtml", xhtml(`<section id="volume-1" epub:type="part"><h2 epub:type="title">Volume I</h2></section>`));
  zip.file(
    "epub/text/chapter-1.xhtml",
    xhtml(
      `<section id="volume-1" epub:type="part"><section id="chapter-1" epub:type="chapter"><h3 epub:type="title z3998:roman">I</h3>
       <p>It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.<a href="endnotes.xhtml#note-1" id="noteref-1" epub:type="noteref">1</a></p>
       ${para(80)}<script>alert(1)</script><p style="color:red" onclick="x()">Styled <i>text</i>.</p><img src="../images/x.png" alt="x"/></section></section>`,
    ),
  );
  zip.file("epub/text/chapter-2.xhtml", xhtml(`<section id="volume-1" epub:type="part"><section id="chapter-2" epub:type="chapter"><h3>II</h3>${para(120)}</section></section>`));
  zip.file("epub/text/colophon.xhtml", xhtml(`<section id="colophon" epub:type="colophon"><p>Colophon text.</p></section>`, "backmatter"));
  zip.file("epub/text/uncopyright.xhtml", xhtml(`<section id="uncopyright" epub:type="copyright-page"><p>Uncopyright.</p></section>`, "backmatter"));
  return zip.generateAsync({ type: "nodebuffer" });
}

/** A book laid out the way Gutenberg's ebookmaker builds theirs (one big file, NCX contents, boilerplate). */
export async function gutenbergEpub() {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip");
  zip.file("META-INF/container.xml", container);
  zip.file(
    "epub/content.opf",
    `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>Frankenstein; Or, The Modern Prometheus</dc:title>
    <dc:creator opf:role="aut" opf:file-as="Shelley, Mary Wollstonecraft">Mary Wollstonecraft Shelley</dc:creator>
    <dc:language>en</dc:language>
    <meta name="cover" content="coverpage"/>
  </metadata>
  <manifest>
    <item href="cover.jpg" id="coverpage" media-type="image/jpeg"/>
    <item href="wrap0000.xhtml" id="coverpage-wrapper" media-type="application/xhtml+xml"/>
    <item href="pg-content.xhtml" id="item1" media-type="application/xhtml+xml"/>
    <item href="pg-content-2.xhtml" id="item2" media-type="application/xhtml+xml"/>
    <item href="pg-license.xhtml" id="item3" media-type="application/xhtml+xml"/>
    <item href="toc.ncx" id="ncx" media-type="application/x-dtbncx+xml"/>
  </manifest>
  <spine toc="ncx"><itemref idref="coverpage-wrapper" linear="yes"/><itemref idref="item1"/><itemref idref="item2"/><itemref idref="item3"/></spine>
</package>`,
  );
  zip.file(
    "epub/toc.ncx",
    `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>
  <navPoint id="np-1" playOrder="1"><navLabel><text>Frankenstein</text></navLabel><content src="pg-content.xhtml#pg-header-heading"/></navPoint>
  <navPoint id="np-2" playOrder="2"><navLabel><text>Letter 1</text></navLabel><content src="pg-content.xhtml#letter1"/></navPoint>
  <navPoint id="np-3" playOrder="3"><navLabel><text>Chapter 1</text></navLabel><content src="pg-content.xhtml#chap01"/></navPoint>
  <navPoint id="np-4" playOrder="4"><navLabel><text>Chapter 2</text></navLabel><content src="pg-content.xhtml#chap02"/></navPoint>
  <navPoint id="np-5" playOrder="5"><navLabel><text>THE FULL PROJECT GUTENBERG LICENSE</text></navLabel><content src="pg-license.xhtml#pg-footer-heading"/></navPoint>
</navMap></ncx>`,
  );
  zip.file("epub/cover.jpg", JPEG);
  zip.file("epub/wrap0000.xhtml", xhtml(`<div><img src="cover.jpg" alt="Cover"/></div>`));
  zip.file(
    "epub/pg-content.xhtml",
    xhtml(`<section class="pg-boilerplate pgheader" id="pg-header" lang="en"><h2 id="pg-header-heading">The Project Gutenberg eBook of Frankenstein</h2>
      <p>This ebook is for the use of anyone anywhere in the United States…</p>
      <div id="pg-start-separator"><span>*** START OF THE PROJECT GUTENBERG EBOOK FRANKENSTEIN ***</span></div></section>
      <h1>Frankenstein;</h1><h3>or, the Modern Prometheus</h3><p>by Mary Wollstonecraft (Godwin) Shelley</p>
      <h2>CONTENTS</h2><table><tr><td><a href="#letter1">Letter 1</a></td></tr><tr><td><a href="#chap01">Chapter 1</a></td></tr></table>
      <div class="letter"><h2><a id="letter1"/>Letter 1</h2><p><i>To Mrs. Saville, England.</i></p>${para(60, "letter")}</div>
      <div class="chapter"><h2><a id="chap01"></a>Chapter 1</h2>${para(90, "one")}</div>
      <div class="chapter"><h2><a id="chap02"></a>Chapter 2</h2>${para(50, "two")}</div>`),
  );
  // A continuation page the contents list never mentions: belongs to Chapter 2.
  zip.file("epub/pg-content-2.xhtml", xhtml(`<p>${"more ".repeat(30)}words of chapter two.</p>`));
  zip.file(
    "epub/pg-license.xhtml",
    xhtml(`<section class="pg-boilerplate pgfooter" id="pg-footer"><div id="pg-end-separator"><span>*** END OF THE PROJECT GUTENBERG EBOOK FRANKENSTEIN ***</span></div>
      <h2 id="pg-footer-heading">THE FULL PROJECT GUTENBERG LICENSE</h2><p>License text…</p></section>`),
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

export function gutenbergRdf(opts: { rights?: string; authorDeath?: string; translator?: { name: string; death: string } } = {}) {
  const trl = opts.translator
    ? `<marcrel:trl><pgterms:agent rdf:about="2010/agents/2"><pgterms:name>${opts.translator.name}</pgterms:name><pgterms:deathdate rdf:datatype="http://www.w3.org/2001/XMLSchema#integer">${opts.translator.death}</pgterms:deathdate></pgterms:agent></marcrel:trl>`
    : "";
  return `<?xml version="1.0" encoding="utf-8"?>
<rdf:RDF xml:base="http://www.gutenberg.org/" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:pgterms="http://www.gutenberg.org/2009/pgterms/"
  xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcam="http://purl.org/dc/dcam/" xmlns:marcrel="http://id.loc.gov/vocabulary/relators/">
  <pgterms:ebook rdf:about="ebooks/84">
    <dcterms:title>Frankenstein; Or, The Modern Prometheus</dcterms:title>
    <dcterms:creator><pgterms:agent rdf:about="2010/agents/61">
      <pgterms:name>Shelley, Mary Wollstonecraft</pgterms:name>
      <pgterms:birthdate rdf:datatype="http://www.w3.org/2001/XMLSchema#integer">1797</pgterms:birthdate>
      ${opts.authorDeath === "" ? "" : `<pgterms:deathdate rdf:datatype="http://www.w3.org/2001/XMLSchema#integer">${opts.authorDeath ?? "1851"}</pgterms:deathdate>`}
    </pgterms:agent></dcterms:creator>
    ${trl}
    <dcterms:language><rdf:Description rdf:nodeID="N1"><rdf:value rdf:datatype="http://purl.org/dc/terms/RFC4646">en</rdf:value></rdf:Description></dcterms:language>
    <dcterms:subject><rdf:Description rdf:nodeID="N2"><dcam:memberOf rdf:resource="http://purl.org/dc/terms/LCSH"/><rdf:value>Science fiction</rdf:value></rdf:Description></dcterms:subject>
    <dcterms:subject><rdf:Description rdf:nodeID="N3"><dcam:memberOf rdf:resource="http://purl.org/dc/terms/LCC"/><rdf:value>PR</rdf:value></rdf:Description></dcterms:subject>
    <dcterms:subject><rdf:Description rdf:nodeID="N4"><dcam:memberOf rdf:resource="http://purl.org/dc/terms/LCSH"/><rdf:value>Monsters -- Fiction</rdf:value></rdf:Description></dcterms:subject>
    <dcterms:rights>${opts.rights ?? "Public domain in the USA."}</dcterms:rights>
  </pgterms:ebook>
</rdf:RDF>`;
}
