import { zipImages } from "./image.js";
import { themeFor } from "./themes.js";
const xml = new XMLSerializer();
const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c],
  );
let styles;
async function stylesheet() {
  if (!styles) {
    const r = await fetch(new URL("./report.css", import.meta.url));
    if (!r.ok) throw Error("Stylesheet unavailable");
    styles = await r.text();
  }
  return styles;
}
export async function htmlExport(paper, title, lang, theme) {
  const bg = themeFor(theme).colors[0];
  const page = document.implementation.createHTMLDocument(title);
  page.documentElement.lang = lang;
  const charset = page.createElement("meta");
  charset.setAttribute("charset", "utf-8");
  const viewport = page.createElement("meta");
  viewport.name = "viewport";
  viewport.content = "width=device-width,initial-scale=1";
  const csp = page.createElement("meta");
  csp.httpEquiv = "Content-Security-Policy";
  csp.content =
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
  const style = page.createElement("style");
  style.textContent =
    (await stylesheet()) +
    "\nbody{margin:0;background:" +
    bg +
    "}.paper{box-sizing:border-box;width:min(100%,54rem);margin:auto;padding:clamp(1rem,5vw,4rem)}@media print{.paper{width:100%;padding:0}}";
  page.head.prepend(charset, csp, viewport);
  page.head.append(style);
  page.body.append(page.importNode(paper, true));
  return new Blob(["<!doctype html>\n" + page.documentElement.outerHTML], {
    type: "text/html;charset=utf-8",
  });
}
const file = (name, content) => ({ name, blob: new Blob([content]) });
export async function epubExport(paper, title, lang, settings, t) {
  // Keep one reflowable XHTML spine document. Fragment links land on individual turns.
  const media = [],
    bySrc = new Map();
  for (const img of paper.querySelectorAll("img")) {
    const src = img.getAttribute("src") || "",
      match = /^data:(image\/(?:png|jpeg|gif|webp|svg\+xml));base64,([\s\S]+)$/.exec(src);
    if (!match) {
      img.replaceWith(document.createTextNode(img.alt));
      continue;
    }
    let item = bySrc.get(src);
    if (!item) {
      const id = "img" + (media.length + 1),
        ext = match[1].split("/")[1].replace("svg+xml", "svg");
      const path = "media/" + id + "." + ext;
      item = {
        id,
        path,
        mime: match[1],
        bytes: Uint8Array.from(atob(match[2]), (ch) => ch.charCodeAt(0)),
      };
      bySrc.set(src, item);
      media.push(item);
    }
    img.setAttribute("src", item.path);
  }
  const headings = [...paper.querySelectorAll(":scope > .turn")].map((turn, i) => {
    const body = turn.querySelector(".message-body");
    const caption = (body.querySelector("h1,h2,h3")?.textContent || body.textContent || "")
      .trim()
      .replace(/\s+/g, " ");
    return (
      '<li><a href="book.xhtml#' +
      escape(turn.id) +
      '">' +
      (i + 1) +
      ". " +
      escape(turn.querySelector(".speaker").textContent) +
      (caption ? " — " + escape(Array.from(caption).slice(0, 64).join("")) : "") +
      "</a></li>"
    );
  });
  const [T, L] = [title, lang].map(escape),
    head =
      '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="' +
      L +
      '" lang="' +
      L +
      '"><head><title>' +
      T +
      '</title><link rel="stylesheet" href="book.css" type="text/css"/></head>';
  const book = head + "<body>" + xml.serializeToString(paper) + "</body></html>";
  const nav =
    head +
    '<body><nav epub:type="toc"><h1>' +
    escape(t("toc")) +
    "</h1><ol>" +
    headings.join("") +
    "</ol></nav></body></html>";
  const uid = "urn:uuid:" + crypto.randomUUID(),
    modified = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const opf =
    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">' +
    uid +
    "</dc:identifier><dc:title>" +
    T +
    "</dc:title><dc:language>" +
    L +
    "</dc:language>" +
    (settings.name ? "<dc:creator>" + escape(settings.name) + "</dc:creator>" : "") +
    '<meta property="dcterms:modified">' +
    modified +
    '</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="book" href="book.xhtml" media-type="application/xhtml+xml"' +
    (paper.querySelector("math") ? ' properties="mathml"' : "") +
    '/><item id="css" href="book.css" media-type="text/css"/>' +
    media
      .map((m) => '<item id="' + m.id + '" href="' + m.path + '" media-type="' + m.mime + '"/>')
      .join("") +
    '</manifest><spine><itemref idref="book"/></spine></package>';
  const contents = [
    file("mimetype", "application/epub+zip"),
    file(
      "META-INF/container.xml",
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ),
    file("EPUB/package.opf", opf),
    file("EPUB/nav.xhtml", nav),
    file("EPUB/book.xhtml", book),
    file("EPUB/book.css", await stylesheet()),
    ...media.map((m) => file("EPUB/" + m.path, m.bytes)),
  ];
  return (await zipImages(contents)).slice(0, undefined, "application/epub+zip");
}
