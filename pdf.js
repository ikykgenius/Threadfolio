import { themeFor } from "./themes.js";
import { papers, margins } from "./settings.js";
import { mountPaper, rasterSlice } from "./image.js";

const toBytes = (value) => new TextEncoder().encode(value);
const pt = 72 / 96,
  mm = 96 / 25.4;
const num = (v) => Number(v.toFixed(3));
const hex = (n) => n.toString(16).toUpperCase().padStart(2, "0");
function utf16(str) {
  let result = "";
  for (let i = 0; i < str.length; i++) result += str.charCodeAt(i).toString(16).padStart(4, "0");
  return result;
}
/** Linear PDF object table. Only offsets use bytes; conversation text goes through Unicode maps. */
class Objects {
  constructor() {
    this.items = [null];
  }
  add(value) {
    this.items.push(value);
    return this.items.length - 1;
  }
  put(id, value) {
    this.items[id] = value;
  }
  stream(dict, bytes) {
    return this.add(["<< " + dict + " /Length " + bytes.length + " >>\nstream\n", bytes, "\nendstream"]);
  }
  finish(root, info) {
    const chunks = [],
      offsets = [0];
    let length = 0;
    function push(value) {
      const b = typeof value === "string" ? toBytes(value) : value;
      chunks.push(b);
      length += b.byteLength;
    }
    push("%PDF-1.7\n");
    push(new Uint8Array([37, 225, 226, 227, 228, 10]));
    this.items.forEach((object, i) => {
      if (i === 0) return;
      offsets.push(length);
      push(i + " 0 obj\n");
      for (const p of Array.isArray(object) ? object : [object]) push(p);
      push("\nendobj\n");
    });
    const xref = length;
    push("xref\n0 " + this.items.length + "\n0000000000 65535 f \n");
    for (const o of offsets.slice(1)) push(String(o).padStart(10, "0") + " 00000 n \n");
    push(
      "trailer\n<< /Size " +
        this.items.length +
        " /Root " +
        root +
        " 0 R /Info " +
        info +
        " 0 R >>\nstartxref\n" +
        xref +
        "\n%%EOF\n",
    );
    return new Blob(chunks, { type: "application/pdf" });
  }
}
function makeFonts(pdf, pages) {
  const codes = new Map(),
    banks = [];
  for (const page of pages)
    for (const run of page.runs)
      for (const ch of run.text)
        if (!codes.has(ch)) {
          const bank = Math.floor(codes.size / 220),
            code = (codes.size % 220) + 1;
          (banks[bank] ||= []).push(ch);
          codes.set(ch, { bank, code });
        }
  const blank = pdf.stream("", toBytes("1000 0 d0"));
  const resources = banks
    .map((chars, i) => {
      const mappings = [];
      for (let s = 0; s < chars.length; s += 90) {
        const block = chars.slice(s, s + 90);
        mappings.push(
          block.length +
            " beginbfchar\n" +
            block.map((c, j) => "<" + hex(s + j + 1) + "> <" + utf16(c) + ">").join("\n") +
            "\nendbfchar",
        );
      }
      const cmap = pdf.stream(
        "",
        toBytes(
          "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Threadfolio) /Ordering (Unicode) /Supplement 0 >> def\n/CMapName /ThreadfolioUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<01> <DC>\nendcodespacerange\n" +
            mappings.join("\n") +
            "\nendcmap\nCMapName currentdict /CMap defineresource pop\nend end",
        ),
      );
      const objects = chars.map((_, j) => "/c" + (j + 1));
      const font = pdf.add(
        "<< /Type /Font /Subtype /Type3 /Name /TF" +
          i +
          " /FontBBox [0 0 1000 1000] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << " +
          objects.map((n) => n + " " + blank + " 0 R").join(" ") +
          " >> /Encoding << /Type /Encoding /Differences [1 " +
          objects.join(" ") +
          "] >> /FirstChar 1 /LastChar " +
          chars.length +
          " /Widths [" +
          chars.map(() => 1000).join(" ") +
          "] /Resources << >> /ToUnicode " +
          cmap +
          " 0 R >>",
      );
      return "/T" + i + " " + font + " 0 R";
    })
    .join(" ");
  return { codes, resources };
}
function runCommands(run, page, codes, margin, pageHeight) {
  const chars = Array.from(run.text);
  if (!chars.length || run.w <= 0 || run.h <= 0) return "";
  const size = run.h * pt * 0.8,
    step = (run.w * pt) / chars.length,
    scale = (100 * step) / size,
    y = pageHeight - margin - (run.y - page.top + run.h * 0.82) * pt;
  let x = margin + run.x * pt,
    out = "",
    i = 0;
  while (i < chars.length) {
    const bank = codes.get(chars[i]).bank;
    let bytes = "",
      count = 0;
    while (i < chars.length && codes.get(chars[i]).bank === bank) {
      bytes += hex(codes.get(chars[i++]).code);
      count++;
    }
    out +=
      "BT /T" +
      bank +
      " " +
      num(size) +
      " Tf 3 Tr " +
      num(scale) +
      " Tz 1 0 0 1 " +
      num(x) +
      " " +
      num(y) +
      " Tm <" +
      bytes +
      "> Tj ET\n";
    x += step * count;
  }
  return out;
}
export function assemblePDF({
  pages,
  width,
  height,
  margin,
  bg,
  dark,
  numbers,
  title,
  name,
  marks = [],
}) {
  const pdf = new Objects(),
    catalog = pdf.add(null),
    pageTree = pdf.add(null);
  const info = pdf.add(
    "<< /Title <FEFF" +
      utf16(title) +
      "> /Author <FEFF" +
      utf16(name || "") +
      "> /Creator (Threadfolio) >>",
  );
  const pageIds = pages.map(() => pdf.add(null)),
    footer = pdf.add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    fonts = makeFonts(pdf, pages);
  const pageWidth = width * pt,
    pageHeight = height * pt,
    m = margin * pt,
    isDark = dark ? "0.8" : "0.27";
  function destination(y) {
    let i = pages.findIndex((p, j) => y < p.bottom || j === pages.length - 1);
    if (i < 0) i = 0;
    return (
      "[" +
      pageIds[i] +
      " 0 R /XYZ null " +
      num(pageHeight - m - (y - pages[i].top + (pages[i].headerHeight || 0)) * pt) +
      " null]"
    );
  }
  for (const [i, p] of pages.entries()) {
    const jpeg = pdf.stream(
      "/Type /XObject /Subtype /Image /Width " +
        p.pixels[0] +
        " /Height " +
        p.pixels[1] +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode",
      p.bytes,
    );
    const w = (width - 2 * margin) * pt,
      h = (p.bottom - p.top + (p.headerHeight || 0)) * pt;
    let draw =
      bg.map((v) => num(v / 255)).join(" ") +
      " rg 0 0 " +
      num(pageWidth) +
      " " +
      num(pageHeight) +
      " re f\nq " +
      num(w) +
      " 0 0 " +
      num(h) +
      " " +
      num(m) +
      " " +
      num(pageHeight - m - h) +
      " cm /Img Do Q\n";
    for (const r of p.runs) draw += runCommands(r, p, fonts.codes, m, pageHeight);
    if (numbers) {
      const label = i + 1 + " / " + pages.length;
      draw +=
        "BT /F 9 Tf 0 Tr 100 Tz " +
        isDark +
        " g 1 0 0 1 " +
        num(pageWidth / 2 - label.length * 2.1) +
        " " +
        num(Math.max(5, m * 0.42)) +
        " Tm (" +
        label +
        ") Tj ET\n";
    }
    const annots = [];
    for (const a of p.links) {
      const left = m + a.x * pt,
        top = Math.max(a.y, p.top),
        bottom = Math.min(a.y + a.h, p.bottom + (p.headerHeight || 0));
      if (bottom <= top) continue;
      const rect = [
        left,
        pageHeight - m - (bottom - p.top) * pt,
        left + a.w * pt,
        pageHeight - m - (top - p.top) * pt,
      ]
        .map(num)
        .join(" ");
      let action = "";
      if (Number.isFinite(a.target)) action = "/Dest " + destination(a.target);
      else if (/^(?:https?:\/\/|mailto:)/i.test(a.href || ""))
        action = "/A << /S /URI /URI <" + Array.from(toBytes(a.href), hex).join("") + "> >>";
      if (action)
        annots.push(
          pdf.add(
            "<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [" + rect + "] " + action + " >>",
          ) + " 0 R",
        );
    }
    const content = pdf.stream("", toBytes(draw));
    pdf.put(
      pageIds[i],
      "<< /Type /Page /Parent " +
        pageTree +
        " 0 R /MediaBox [0 0 " +
        num(pageWidth) +
        " " +
        num(pageHeight) +
        "] /Resources << /XObject << /Img " +
        jpeg +
        " 0 R >> /Font << /F " +
        footer +
        " 0 R " +
        fonts.resources +
        " >> >> /Contents " +
        content +
        " 0 R /Annots [" +
        annots.join(" ") +
        "] >>",
    );
  }
  let outlines = "";
  if (marks.length) {
    const root = pdf.add(null),
      ids = marks.map(() => pdf.add(null));
    pdf.put(
      root,
      "<< /Type /Outlines /First " +
        ids[0] +
        " 0 R /Last " +
        ids.at(-1) +
        " 0 R /Count " +
        ids.length +
        " >>",
    );
    marks.forEach((mark, i) =>
      pdf.put(
        ids[i],
        "<< /Title <FEFF" +
          utf16(mark.title) +
          "> /Parent " +
          root +
          " 0 R /Dest " +
          destination(mark.y) +
          (i ? " /Prev " + ids[i - 1] + " 0 R" : "") +
          (i + 1 < ids.length ? " /Next " + ids[i + 1] + " 0 R" : "") +
          " >>",
      ),
    );
    outlines = " /Outlines " + root + " 0 R";
  }
  pdf.put(
    pageTree,
    "<< /Type /Pages /Count " +
      pages.length +
      " /Kids [" +
      pageIds.map((x) => x + " 0 R").join(" ") +
      "] >>",
  );
  pdf.put(catalog, "<< /Type /Catalog /Pages " + pageTree + " 0 R" + outlines + " >>");
  return pdf.finish(catalog, info);
}
// Keep mathematical grouping intact in search and copy, independent of the
// physical y-position of subscripts, superscripts and stacked fractions.
function linearMath(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.data.trim();
  const bits = [...node.childNodes].map(linearMath).filter(Boolean);
  switch (node.localName) {
    case "msup":
      return bits[0] + "^(" + bits[1] + ")";
    case "msub":
      return bits[0] + "_(" + bits[1] + ")";
    case "msubsup":
      return bits[0] + "_(" + bits[1] + ")^(" + bits[2] + ")";
    case "mfrac":
      return "(" + bits[0] + ")/(" + bits[1] + ")";
    case "msqrt":
      return "√(" + bits.join("") + ")";
    case "mroot":
      return "root(" + bits.join(", ") + ")";
    case "mtable":
      return bits.join("; ");
    case "mtr":
      return bits.join(" ");
    case "mo":
      return " " + bits.join("") + " ";
    default:
      return bits.join("");
  }
}
function measureRuns(doc, box) {
  const walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT),
    range = document.createRange(),
    result = [],
    mathSeen = new Set();
  let n;
  while ((n = walker.nextNode())) {
    const text = n.data;
    if (!text.trim()) continue;
    const math = n.parentElement.closest("math");
    if (math) {
      if (!mathSeen.has(math)) {
        mathSeen.add(math);
        const r = math.getBoundingClientRect();
        const probe = document.createRange();
        probe.selectNodeContents(math);
        const ink = probe.getBoundingClientRect();
        const w = ink.width || r.width;
        if (w && r.height)
          result.push({
            node: math,
            text: linearMath(math).replace(/ +/g, " ").trim(),
            x: (ink.width ? ink.left : r.left) - box.left,
            y: r.top - box.top,
            w,
            h: r.height,
          });
      }
      continue;
    }
    const preserve = n.parentElement.closest("pre,.raw");
    function segment(from, to) {
      range.setStart(n, from);
      range.setEnd(n, to);
      const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0 && r.width > 0);
      if (!rects.length) return;
      if (rects.length > 1 && to - from > 1) {
        let middle = from + Math.floor((to - from) / 2);
        if (middle < to && /[\uDC00-\uDFFF]/.test(text[middle])) middle++;
        if (middle < to) {
          segment(from, middle);
          segment(middle, to);
          return;
        }
      }
      let value = text.slice(from, to);
      if (!preserve) value = value.replace(/\s+/g, " ");
      value = value.replace(/[\r\n]/g, " ");
      if (!value.trim()) return;
      const rect = range.getBoundingClientRect(),
        last = result.at(-1);
      if (
        last?.node === n &&
        Math.abs(last.y - (rect.top - box.top)) < 0.75 &&
        Math.abs(last.x + last.w - (rect.left - box.left)) < 1.5
      ) {
        last.text += value;
        last.w = rect.right - box.left - last.x;
      } else
        result.push({
          node: n,
          text: value,
          x: rect.left - box.left,
          y: rect.top - box.top,
          w: rect.width,
          h: rect.height,
        });
    }
    segment(0, text.length);
  }
  return result;
}
export function pageRanges(height, available, forced, intervals, tables = []) {
  const out = [];
  let top = 0;
  while (top < height) {
    const header = tables.find(
      (t) =>
        top >= t.headerEnd - 0.1 &&
        top < t.end - 0.5 &&
        t.headHeight > 0 &&
        t.headHeight < available * 0.25,
    );
    const headerHeight = header?.headHeight || 0;
    const room = available - headerHeight;
    let bottom = Math.min(height, top + room);
    const first = forced.find((v) => v > top + 1 && v < bottom);
    if (first !== undefined) bottom = first;
    else if (bottom < height) {
      // A cut moved out of a table or paragraph can land in an earlier
      // heading or line. Recheck until the boundary is safe.
      for (;;) {
        let safe = bottom;
        for (const r of intervals) {
          if (r.h <= room && r.y > top + 0.5 && r.y < bottom - 0.1 && r.y + r.h > bottom + 0.1)
            safe = Math.min(safe, r.y);
        }
        if (safe === bottom) break;
        bottom = safe;
      }
    }
    out.push({ top, bottom, headerHeight, headerTop: header?.start });
    top = bottom;
  }
  return out;
}
export async function pdfExport(paper, s, title) {
  let [w, h] = papers[s.paper] || papers.A4;
  if (s.orientation === "landscape") [w, h] = [h, w];
  const width = w * mm,
    height = h * mm,
    margin = (margins[s.margins] || 17) * mm;
  const layout = await mountPaper(paper, width - 2 * margin);
  try {
    const box = paper.getBoundingClientRect(),
      runs = measureRuns(paper, box);
    const anchors = new Map(
      Array.from(paper.querySelectorAll("[id]"), (n) => [n.id, n.getBoundingClientRect().top - box.top]),
    );
    const links = [];
    for (const a of paper.querySelectorAll("a[href]")) {
      const href = a.getAttribute("href"),
        target = href.startsWith("#") ? anchors.get(href.slice(1)) : undefined;
      for (const r of a.getClientRects())
        links.push({ href, target, x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height });
    }
    const forced = layout.blocks.filter((b) => b.element.classList.contains("new-page")).map((b) => b.y);
    const marks = s.toc
      ? Array.from(paper.querySelectorAll(".contents a"), (a) => ({
          title: a.textContent,
          y: anchors.get(a.getAttribute("href").slice(1)) || 0,
        }))
      : [];
    const room = height - 2 * margin;
    const intervals = [...runs];
    const bounds = (el) => {
      const r = el.getBoundingClientRect();
      return { y: r.top - box.top, h: r.height };
    };
    const tables = [];
    for (const table of paper.querySelectorAll("table")) {
      const r = bounds(table),
        first = table.rows[0];
      const head =
        table.tHead ||
        (first?.cells.length && [...first.cells].every((cell) => cell.tagName === "TH") && first);
      if (r.h <= room * 0.72) intervals.push(r);
      if (head) {
        const hr = bounds(head),
          firstRow = table.rows[head.rows?.length || 1];
        if (firstRow) {
          const first = bounds(firstRow);
          intervals.push({ y: hr.y, h: first.y + first.h - hr.y });
          tables.push({ start: hr.y, headerEnd: hr.y + hr.h, headHeight: hr.h, end: r.y + r.h });
        }
      }
    }
    for (const el of paper.querySelectorAll(
      "img,tr,.formula.display,.formula-line,pre,figure,.layout-grid,p,li,blockquote",
    )) {
      const r = bounds(el);
      if (r.h < room * (el.matches("p,li,blockquote") ? 0.22 : 0.85)) intervals.push(r);
    }
    const orderedRuns = [...runs].sort((a, b) => a.y - b.y);
    for (const el of paper.querySelectorAll("h1,h2,h3,h4,h5,h6,.turn-head,.code-lang")) {
      const r = bounds(el);
      const next = orderedRuns.find((line) => line.y >= r.y + r.h - 0.5);
      if (next && next.y < r.y + r.h + 80) intervals.push({ y: r.y, h: next.y + next.h - r.y });
    }
    // A short worked example reads best with its heading and result together.
    // Closing at the next peer heading also works across nested markup wrappers.
    for (const body of paper.querySelectorAll(".message-body")) {
      const open = [];
      function closeSections(level, end) {
        while (open.length && open.at(-1).level >= level) {
          const { y } = open.pop(),
            h = end - y;
          if (h > 0 && h <= room * 0.36) intervals.push({ y, h });
        }
      }
      for (const heading of body.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
        const level = Number(heading.localName.slice(1)),
          { y } = bounds(heading);
        closeSections(level, y);
        open.push({ level, y });
      }
      const r = bounds(body);
      closeSections(0, r.y + r.h);
    }
    const pages = pageRanges(layout.height, room, forced, intervals, tables);
    for (const p of pages) {
      const repeat = p.headerHeight ? { top: p.headerTop, height: p.headerHeight } : null;
      const { blob, pixels } = await rasterSlice(layout, p.top, p.bottom - p.top, "image/jpeg", repeat);
      p.pixels = pixels;
      p.bytes = new Uint8Array(await blob.arrayBuffer());
      const inRange = (r, top, bottom) => r.y + r.h * 0.5 >= top && r.y + r.h * 0.5 < bottom;
      const body = runs
        .filter((r) => inRange(r, p.top, p.bottom))
        .map((r) => ({ ...r, y: r.y + p.headerHeight }));
      const repeated = repeat
        ? runs
            .filter((r) => inRange(r, repeat.top, repeat.top + repeat.height))
            .map((r) => ({ ...r, y: p.top + r.y - repeat.top }))
        : [];
      p.runs = [...repeated, ...body];
      function clipLinks(from, to, offset) {
        return links
          .filter((l) => l.y + l.h > from && l.y < to)
          .map((l) => {
            const y = Math.max(from, l.y);
            return { ...l, y: y + offset, h: Math.min(to, l.y + l.h) - y };
          });
      }
      p.links = [
        ...(repeat ? clipLinks(repeat.top, repeat.top + repeat.height, p.top - repeat.top) : []),
        ...clipLinks(p.top, p.bottom, p.headerHeight),
      ];
    }
    return assemblePDF({
      pages,
      width,
      height,
      margin,
      bg: themeFor(s.theme)
        .colors[0].slice(1)
        .match(/../g)
        .map((v) => parseInt(v, 16)),
      dark: Boolean(themeFor(s.theme).dark),
      numbers: s.numbers,
      title: s.showTitle ? title : "",
      name: s.name,
      marks,
    });
  } finally {
    layout.remove();
  }
}
