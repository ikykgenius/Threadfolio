import { stylePaper } from "./themes.js";
import { dateLabel } from "./settings.js";

const children = (node) => node.children || [];
const fenceChar = String.fromCharCode(96);
const esc = (text) =>
  text.replace(/([\\*_~\[\]<>])/g, "\\$1").replace(/^(\s*)(#{1,6}|[-+])(?=\s)/gm, "$1\\$2");
const linkTarget = (text) => "<" + text.replace(/[\s<>\\]/g, (c) => encodeURIComponent(c)) + ">";
const doubleNL = (text) => "\n\n" + text.trim() + "\n\n";
const enabled = (node, s) => !node.kind || s[node.kind] !== false;
const hiddenTag = new Set([
  "article",
  "section",
  "div",
  "group",
  "grid",
  "figure",
  "figcaption",
  "dl",
  "dt",
  "dd",
  "raw",
]);
const allowedHtml = new Set(
  "p h1 h2 h3 h4 h5 h6 strong em del u mark sub sup blockquote ul ol li table thead tbody tfoot tr th td hr br code figure figcaption dl dt dd kbd section div".split(
    " ",
  ),
);
const allowedMath = new Set(
  "math mrow mi mn mo mtext ms mspace msqrt mroot mfrac msup msub msubsup mover munder munderover mtable mtr mtd mstyle mpadded mphantom menclose mmultiscripts mprescripts none merror".split(
    " ",
  ),
);
const allowedMathAttrs = new Set(
  "display mathvariant mathsize stretchy fence separator accent accentunder form linethickness columnalign rowalign columnspacing rowspacing notation lspace rspace width height depth linebreak".split(
    " ",
  ),
);
export function safeURL(url) {
  if (typeof url !== "string" || !/^(https?:\/\/|mailto:)/i.test(url)) return "";
  try {
    return new URL(url).href;
  } catch {
    return "";
  }
}
export function roleName(m, s, t) {
  return (
    m.author || (m.role === "user" ? s.name || t("you") : m.role === "canvas" ? "Canvas" : "ChatGPT")
  );
}
export function metadata(doc, s, title, t) {
  const out = [];
  if (s.name) out.push(["name", t("name"), s.name]);
  if (s.email) out.push(["email", t("email"), s.email]);
  for (const k of ["created", "updated", "exported"])
    if ((s.dateType === "all" || s.dateType === k) && doc[k]) out.push([k, t(k), dateLabel(doc[k], s)]);
  if (s.showLink && safeURL(doc.url)) out.push(["url", t("link"), doc.url]);
  if (s.branding) out.push(["exporter", t("exporter"), "Threadfolio"]);
  return out;
}
function fence(str, minimum) {
  const runs = str.match(/\x60+/g) || [];
  return fenceChar.repeat(Math.max(minimum, ...runs.map((r) => r.length + 1)));
}
function renderString(nodes, ctx) {
  const { s, md, refs, t } = ctx;
  const sub = (ns, detail = {}) => renderString(ns, { ...ctx, ...detail });
  return nodes
    .map((n) => {
      if (typeof n === "string") {
        const value = ctx.raw ? n : n.replace(/[\t\n\r ]+/g, " ");
        return md && !ctx.literal ? esc(value) : value;
      }
      if (!enabled(n, s)) return "";
      const tag = n.tag,
        ch = children(n);
      if (tag === "pre") {
        const str = n.text || "",
          f = fence(str, 3);
        return md
          ? "\n\n" +
              f +
              (n.lang || "").replace(/[^\w+#.-]/g, "") +
              "\n" +
              str +
              (str.endsWith("\n") ? "" : "\n") +
              f +
              "\n\n"
          : "\n\n" + str + "\n\n";
      }
      if (tag === "code" || tag === "kbd") {
        const code = sub(ch, { literal: true, raw: true }),
          f = fence(code, 1);
        const pad = /^\x60|\x60$|^ .+ $/.test(code) ? " " : "";
        return md ? f + pad + code + pad + f : code;
      }
      if (tag === "math")
        return n.display
          ? doubleNL(md ? "$$\n" + n.tex + "\n$$" : n.tex)
          : md
            ? "$" + n.tex + "$"
            : n.tex;
      if (tag === "image") {
        const label = n.alt || t("image"),
          url = safeURL(n.href);
        if (md && url) return "![" + esc(label) + "](" + linkTarget(url) + ")";
        if (
          md &&
          /^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/.test(n.data || "")
        )
          return "![" + esc(label) + "](" + n.data + ")";
        return "[" + label + "]" + (url ? " (" + url + ")" : "");
      }
      if (tag === "br") return md ? "  \n" : "\n";
      if (tag === "hr") return "\n\n———\n\n".replace("———", md ? "---" : "———");
      if (tag === "a") {
        const url = safeURL(n.href),
          label = sub(ch).trim() || url;
        if (!url) return label;
        if (n.kind === "research" && md) {
          if (!refs.has(url)) refs.set(url, refs.size + 1);
          return label + "[^" + refs.get(url) + "]";
        }
        return md
          ? "[" + label + "](" + linkTarget(url) + ")"
          : label === url
            ? url
            : label + " (" + url + ")";
      }
      if (tag === "ul" || tag === "ol") {
        const lines = [];
        let i = n.start ?? 1;
        for (const li of ch.filter((x) => typeof x !== "string" && x.tag === "li")) {
          const marker = tag === "ol" ? i++ + ". " : "- ";
          const body = sub(children(li), { depth: (ctx.depth || 0) + 1 })
            .trim()
            .replace(/\n{3,}/g, "\n\n");
          lines.push(marker + body.replace(/\n/g, "\n" + " ".repeat(marker.length)));
        }
        return "\n" + lines.join("\n") + "\n";
      }
      if (tag === "table") {
        const rows = [];
        const occupiedUntil = [];
        function walk(ns) {
          for (const item of ns) {
            if (typeof item === "string" || !enabled(item, s)) continue;
            if (item.tag !== "tr") {
              walk(children(item));
              continue;
            }
            const row = [],
              index = rows.length;
            let col = 0;
            for (const cell of children(item).filter((c) => c.tag === "td" || c.tag === "th")) {
              while ((occupiedUntil[col] || 0) > index) row[col++] = "";
              const colSpan = Math.min(100, Math.max(1, cell.colspan || 1));
              row[col] = sub(children(cell))
                .trim()
                .replace(/\n+/g, md ? "<br>" : " ")
                .replace(/\|/g, md ? "\\|" : "|");
              for (let offset = 0; offset < colSpan; offset++) {
                occupiedUntil[col + offset] = index + Math.max(1, cell.rowspan || 1);
                if (offset) row[col + offset] = "";
              }
              col += colSpan;
            }
            while (col < occupiedUntil.length && occupiedUntil[col] > index) row[col++] = "";
            rows.push(row);
          }
        }
        walk(ch);
        if (!rows.length) return "";
        if (!md) return doubleNL(rows.map((row) => row.join("\t")).join("\n"));
        const cols = Math.max(...rows.map((x) => x.length));
        const line = (row) =>
          "| " + Array.from({ length: cols }, (_, i) => row[i] || "").join(" | ") + " |";
        return doubleNL(
          [line(rows[0]), line(Array(cols).fill("---")), ...rows.slice(1).map(line)].join("\n"),
        );
      }
      const val = sub(ch, { raw: ctx.raw || tag === "raw" });
      if (!val.trim()) return val;
      if (tag === "sup" || tag === "sub")
        return md ? "<" + tag + ">" + val + "</" + tag + ">" : (tag === "sup" ? "^(" : "_(") + val + ")";
      if (/^h[1-6]$/.test(tag)) return doubleNL((md ? "#".repeat(Number(tag[1])) + " " : "") + val);
      if (tag === "blockquote")
        return doubleNL(
          val
            .trim()
            .split("\n")
            .map((line) => "> " + line)
            .join("\n"),
        );
      if (tag === "p" || hiddenTag.has(tag)) {
        if (tag === "group" && (n.kind === "research" || n.kind === "web")) return val;
        return doubleNL(val);
      }
      const decoration = md ? { strong: "**", em: "*", del: "~~", mark: "==" }[tag] : "";
      return decoration ? decoration + val + decoration : val;
    })
    .join("");
}
export function stringContent(nodes, s, md, t, refs = new Map()) {
  // Protect verbatim blocks, including intentional long runs of blank lines, through layout cleanup.
  const protectedParts = [],
    prefix = "\uE000TF" + crypto.randomUUID() + "Z";
  function shelter(ns) {
    return ns.map((n) => {
      if (typeof n === "string") return n;
      if (!enabled(n, s)) return { ...n, children: [] };
      if (n.tag === "pre" || n.tag === "raw" || (n.tag === "math" && n.display)) {
        const literal = renderString([n], { s, md, refs, t, raw: false });
        const token = prefix + protectedParts.length + "\uE001";
        protectedParts.push(literal.replace(/^\n\n|\n\n$/g, ""));
        return { tag: "p", children: [token] };
      }
      return n.children ? { ...n, children: shelter(n.children) } : n;
    });
  }
  const source = renderString(shelter(nodes), { s, md, refs, t, raw: false })
    .replace(/\n[ \t]+\n/g, "\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return source.replace(
    new RegExp(prefix + "(\\d+)\uE001", "g"),
    (match, i) => protectedParts[i] ?? match,
  );
}
function csvCell(val) {
  let v = String(val ?? "");
  if (/^[\s\uFEFF]*[=+@-]/.test(v) || /^[\t\r\n]/.test(v)) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
}
export function textExport(format, doc, messages, s, title, t) {
  const meta = metadata(doc, s, title, t),
    ref = new Map();
  if (format === "json") {
    const header = Object.fromEntries(meta.map(([k, , v]) => [k, v]));
    if (s.showTitle) header.title = title;
    const out = messages.map((m) => {
      const notes = new Map(),
        markdown = stringContent(m.nodes, s, true, t, notes);
      return {
        role: m.role,
        author: roleName(m, s, t),
        ...(s.timestamps && m.time ? { timestamp: m.time } : {}),
        text: stringContent(m.nodes, s, false, t),
        markdown: markdown + footnotes(notes),
      };
    });
    return JSON.stringify({ schema_version: 1, metadata: header, messages: out }, null, 2);
  }
  if (format === "csv") {
    const headers = [
      ...(s.showTitle ? ["title"] : []),
      ...meta.map((a) => a[0]),
      "role",
      "author",
      ...(s.timestamps ? ["timestamp"] : []),
      "content",
    ];
    const rows = messages.map((m) => [
      ...(s.showTitle ? [title] : []),
      ...meta.map((a) => a[2]),
      m.role,
      roleName(m, s, t),
      ...(s.timestamps ? [m.time || ""] : []),
      stringContent(m.nodes, s, false, t),
    ]);
    return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }
  const md = format === "md",
    items = [];
  if (s.showTitle) items.push((md ? "# " : "") + (md ? esc(title) : title));
  if (meta.length)
    items.push(
      meta.map(([, label, val]) => label + " · " + (md ? esc(val) : val)).join(md ? "  \n" : "\n"),
    );
  for (const m of messages) {
    const label = roleName(m, s, t) + (s.timestamps && m.time ? " · " + dateLabel(m.time, s) : "");
    items.push(
      (md ? "## " : "") + (md ? esc(label) : label) + "\n\n" + stringContent(m.nodes, s, md, t, ref),
    );
  }
  return items.join("\n\n") + footnotes(ref) + "\n";
}
function footnotes(refs) {
  return refs.size
    ? "\n\n" + Array.from(refs, ([url, num]) => "[^" + num + "]: " + linkTarget(url)).join("\n")
    : "";
}
function el(tag, cls, value) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (value !== undefined) n.textContent = value;
  return n;
}
function mathDom(node) {
  if (typeof node === "string") return document.createTextNode(node);
  const out = document.createElementNS(
    "http://www.w3.org/1998/Math/MathML",
    allowedMath.has(node.tag) ? node.tag : "mrow",
  );
  for (const [k, v] of Object.entries(node.attrs || {}))
    if (allowedMathAttrs.has(k)) out.setAttribute(k, v);
  for (const c of children(node)) out.append(mathDom(c));
  return out;
}
function highlight(target, code) {
  const re =
    /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|^\s*#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b(?:abstract|as|async|await|boolean|break|case|catch|char|class|const|continue|def|double|else|enum|except|export|extends|false|final|finally|float|for|from|function|if|implements|import|in|int|interface|let|long|new|null|None|package|private|protected|public|return|SELECT|static|string|String|switch|this|throw|throws|true|try|var|void|while|with|yield)\b|\b\d+(?:\.\d+)?\b)/gm;
  let start = 0;
  for (const match of code.matchAll(re)) {
    if (match.index > start) target.append(code.slice(start, match.index));
    const value = match[0],
      type = /^\s*(\/[/*]|#)/.test(value)
        ? "comment"
        : /^['"]/.test(value)
          ? "string"
          : /^\d/.test(value)
            ? "number"
            : "keyword";
    target.append(el("span", "tok-" + type, value));
    start = match.index + value.length;
  }
  if (start < code.length) target.append(code.slice(start));
}
function appendEquationLines(box, math, fragments) {
  for (const fragment of fragments) {
    const line = el("span", "formula-line"),
      row = math.cloneNode(false);
    row.setAttribute("display", "block");
    row.append(fragment);
    line.append(row);
    box.append(line);
  }
}
function explicitMathLines(math) {
  // Only split sequential math. Splitting a fraction, radical, or matrix
  // at a descendant marker would change its meaning.
  const marks = [...math.querySelectorAll('mspace[linebreak="newline"]')].filter((mark) => {
    let parent = mark.parentElement;
    while (parent !== math && parent && ["mrow", "mstyle"].includes(parent.localName))
      parent = parent.parentElement;
    return parent === math;
  });
  if (!marks.length) return [];
  const rows = [],
    range = document.createRange();
  range.setStart(math, 0);
  for (const mark of marks) {
    range.setEndBefore(mark);
    rows.push(range.cloneContents());
    range.setStartAfter(mark);
  }
  range.setEnd(math, math.childNodes.length);
  rows.push(range.cloneContents());
  return rows;
}
function rich(n, s, t) {
  if (typeof n === "string") return document.createTextNode(n);
  if (!enabled(n, s)) return document.createDocumentFragment();
  if (n.tag === "math") {
    const box = el(n.display ? "div" : "span", n.display ? "formula display" : "formula");
    if (n.tree) {
      const math = mathDom(n.tree);
      // A top-level alignment is a sequence of lines. Give each its own
      // line box; keep matrices and fractions nested in their native MathML.
      const tables = math.querySelectorAll("mtable");
      const table = tables.length === 1 ? tables[0] : null;
      let ancestor = table;
      while (
        ancestor &&
        ancestor !== math &&
        ancestor.parentElement?.childElementCount === 1 &&
        ["math", "mrow", "mstyle"].includes(ancestor.parentElement.localName)
      )
        ancestor = ancestor.parentElement;
      const explicit = n.display ? explicitMathLines(math) : [];
      if (explicit.length) appendEquationLines(box, math, explicit);
      else if (
        n.display &&
        table &&
        ancestor === math &&
        table.children.length > 1 &&
        [...table.children].every((row) => row.children.length === 1) &&
        !/\\(?:begin\{(?:[pbBvV]?matrix|array|cases)\}|binom)/.test(n.tex || "")
      ) {
        const fragments = [...table.children].map((row) => {
          const range = document.createRange();
          range.selectNodeContents(row.firstElementChild);
          return range.cloneContents();
        });
        appendEquationLines(box, math, fragments);
      } else box.append(math);
    } else box.textContent = n.tex;
    return box;
  }
  if (n.tag === "pre") {
    const pre = el("pre", "code-block");
    if (n.lang) pre.append(el("span", "code-lang", n.lang));
    const code = el("code");
    highlight(code, n.text || "");
    pre.append(code);
    return pre;
  }
  if (n.tag === "image") {
    if (/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/.test(n.data || "")) {
      const img = el("img", n.diagram ? "export-image export-diagram" : "export-image");
      img.alt = n.alt || t("image");
      img.src = n.data;
      return img;
    }
    const url = safeURL(n.href),
      a = el(url ? "a" : "span", "image-link", n.alt || t("image"));
    if (url) {
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
    return a;
  }
  if (n.tag === "grid") {
    const grid = el("div", "layout-grid");
    grid.style.setProperty("--columns", String(Math.min(6, Math.max(1, n.columns))));
    for (const item of children(n)) {
      const cell = el("div", "grid-cell");
      cell.append(rich(item, s, t));
      grid.append(cell);
    }
    return grid;
  }
  let box;
  if (n.tag === "a") {
    const href = safeURL(n.href);
    box = el(href ? "a" : "span", n.kind ? "citation" : "");
    if (href) {
      box.href = href;
      box.target = "_blank";
      box.rel = "noopener noreferrer";
    }
  } else {
    box = el(
      allowedHtml.has(n.tag)
        ? n.tag
        : n.tag === "group" && ["research", "web"].includes(n.kind)
          ? "span"
          : "div",
      n.tag === "raw" ? "raw" : n.kind ? "part-" + n.kind : "",
    );
  }
  if (n.tag === "ol" && Number.isInteger(n.start)) box.start = n.start;
  if (n.tag === "th" || n.tag === "td") {
    box.colSpan = Math.min(100, n.colspan || 1);
    box.rowSpan = Math.min(100, n.rowspan || 1);
  }
  for (const c of children(n)) box.append(rich(c, s, t));
  return box;
}
export function shortTitle(m, s, t) {
  const text = stringContent(m.nodes, s, false, t).replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, 76).join("") + (Array.from(text).length > 76 ? "…" : "");
}
export function report(doc, messages, s, title, t, { idPrefix = "out", select = null } = {}) {
  const paper = el("article", "paper " + s.theme + " family-" + s.family);
  paper.style.setProperty(
    "--body-size",
    String(Math.max(20, Math.min(200, Number(s.scale) || 100)) * 0.16) + "px",
  );
  stylePaper(paper, s.theme);
  paper.dir = "auto";
  if (s.showTitle) paper.append(el("h1", "doc-title", title));
  const meta = metadata(doc, s, title, t);
  if (meta.length) {
    const line = el("div", "doc-meta");
    for (const [key, label, val] of meta) {
      const item = el("span");
      if (key === "url") {
        const a = el("a", "", label);
        a.href = safeURL(val);
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        item.append(a);
      } else item.textContent = label + " · " + val;
      line.append(item);
    }
    paper.append(line);
  }
  if (s.toc) {
    const nav = el("nav", "contents");
    nav.append(el("strong", "", t("toc")));
    const list = el("ol");
    messages.forEach((m, i) => {
      if (select && !select.has(m.id)) return;
      const li = el("li"),
        a = el("a", "", shortTitle(m, s, t) || roleName(m, s, t));
      a.href = "#" + idPrefix + "-" + i;
      li.append(a);
      list.append(li);
    });
    nav.append(list);
    paper.append(nav);
  }
  let count = 0;
  messages.forEach((m, i) => {
    const row = el("section", "turn role-" + m.role);
    row.id = idPrefix + "-" + i;
    if (s.promptBreak && m.role === "user" && count > 0) row.classList.add("new-page");
    count++;
    const head = el("div", "turn-head");
    if (select) {
      const check = el("input", "message-check");
      check.type = "checkbox";
      check.dataset.key = m.id;
      check.checked = select.has(m.id);
      check.setAttribute("aria-label", t("select") + " · " + (i + 1));
      row.classList.toggle("excluded", !check.checked);
      head.append(check);
    }
    if (s.icons)
      head.append(el("span", "role-icon", m.role === "user" ? "●" : m.role === "canvas" ? "▤" : "✦"));
    head.append(el("strong", "speaker", roleName(m, s, t)));
    if (s.timestamps && m.time) head.append(el("time", "stamp", dateLabel(m.time, s)));
    const body = el("div", "message-body");
    for (const n of m.nodes) body.append(rich(n, s, t));
    row.append(head, body);
    paper.append(row);
  });
  return paper;
}
