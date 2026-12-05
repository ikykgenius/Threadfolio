import { listLayouts, saveLayout, deleteLayout } from "./profiles.js";
import {
  formats,
  defaults,
  papers,
  margins,
  preferences,
  saveSetting,
  safeFilename,
} from "./settings.js";
import { report, textExport, stringContent, roleName } from "./export.js";
import { imageExport } from "./image.js";
import { pdfExport } from "./pdf.js";
import { themes, themeFor } from "./themes.js";
import { htmlExport, epubExport } from "./publication.js";
import { sample } from "./sample.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search),
  sourceId = Number(params.get("tab")),
  sourcePath = params.get("path");
const W = globalThis.ThreadfolioWords;
let prefs = await preferences(),
  doc = null,
  isSample = false,
  isPasted = false,
  pasteDraft = "",
  busy = false,
  view = "messages",
  currentPreset = prefs.preset;
let selection = new Set(),
  lastId = "",
  statusKey = "",
  warnKey = "",
  titleDraft = "",
  fileDraft = "";
let loaded = false,
  layoutFrame = 0,
  printOverride = false;
if (Object.hasOwn(formats, params.get("format"))) prefs.format = params.get("format");
const t = (k) => W.t(prefs.language, k);
const visibleMessages = () =>
  doc?.messages.filter(
    (m) => (m.role !== "canvas" || prefs.canvas) && (!m.visibleWhen || prefs[m.visibleWhen]),
  ) || [];
const chosen = () => visibleMessages().filter((m) => selection.has(m.id));
const visualFormat = (key) => ["pdf", "png", "html", "epub"].includes(key);
const copyLabels = {
  en: [
    "Find in messages",
    "Select only matches",
    "Jump to section",
    "matches",
    "words",
    "min read",
    "No matching messages",
  ],
  hi: [
    "संदेशों में खोजें",
    "केवल मिले हुए संदेश चुनें",
    "अनुभाग पर जाएँ",
    "मिलान",
    "शब्द",
    "मिनट पढ़ने का समय",
    "कोई संदेश नहीं मिला",
  ],
};
const labels = () => copyLabels[W.resolve(prefs.language)] || copyLabels.en;
const textCache = new WeakMap();
let segmenter, segmentLocale;
function searchable(m) {
  const locale = W.resolve(prefs.language);
  const config = JSON.stringify([
    locale,
    prefs.canvas,
    prefs.thoughts,
    prefs.research,
    prefs.web,
    prefs.name,
  ]);
  const cached = textCache.get(m);
  if (cached?.config === config) return cached;
  const content = stringContent(m.nodes, prefs, false, t);
  if (segmentLocale !== locale) {
    segmentLocale = locale;
    segmenter = new Intl.Segmenter(locale, { granularity: "word" });
  }
  let words = 0;
  for (const segment of segmenter.segment(content)) if (segment.isWordLike) words++;
  const entry = {
    config,
    words,
    match: (roleName(m, prefs, t) + " " + content).toLocaleLowerCase(locale),
  };
  textCache.set(m, entry);
  return entry;
}
function matching() {
  const q = $("find").value.trim().toLocaleLowerCase(W.resolve(prefs.language));
  return q ? visibleMessages().filter((m) => searchable(m).match.includes(q)) : visibleMessages();
}
function searchUI() {
  const [find, only, jump, matchingLabel, wordsLabel, timeLabel] = labels();
  $("find").placeholder = find;
  $("find").setAttribute("aria-label", find);
  $("only-matches").textContent = only;
  $("outline").setAttribute("aria-label", jump);
  $("reader-tools").hidden = !doc?.messages.length;
  const editing = view === "messages",
    searching = Boolean($("find").value.trim());
  $("find").hidden = !editing;
  $("hits").hidden = !editing || !searching;
  $("only-matches").hidden = !editing || !searching;
  if (editing && searching) {
    const n = matching().length;
    $("hits").textContent = n + " " + matchingLabel;
    $("only-matches").disabled = !n;
  }
  const words = chosen().reduce((n, m) => n + searchable(m).words, 0);
  $("document-stats").hidden = !doc?.messages.length;
  $("document-stats").textContent =
    new Intl.NumberFormat(W.resolve(prefs.language)).format(words) +
    " " +
    wordsLabel +
    " · " +
    Math.ceil(words / 200) +
    " " +
    timeLabel;
}
function buildOutline() {
  const control = $("outline"),
    headings = [...$("preview").querySelectorAll(".message-body :is(h1,h2,h3),.turn-head")];
  control.replaceChildren(opt("", labels()[2]));
  headings.forEach((h, i) => {
    h.id = "section-" + i;
    const label = h.innerText.trim().slice(0, 80);
    if (label) control.add(opt(h.id, (h.classList.contains("turn-head") ? "" : "　") + label));
  });
  control.hidden = !headings.length;
}
function themeUI() {
  const theme = themeFor(prefs.theme);
  $("theme-name").textContent = theme.name;
  $("swatches").replaceChildren(
    ...Object.entries(themes).map(([key, item]) => {
      const b = button("", () => change("theme", key), "swatch");
      b.title = item.name;
      b.setAttribute("aria-label", item.name);
      b.setAttribute("aria-pressed", String(key === prefs.theme));
      b.style.setProperty("--chip-paper", item.colors[0]);
      b.style.setProperty("--chip-ink", item.colors[1]);
      b.style.setProperty("--chip-accent", item.colors[3]);
      b.textContent = "Aa";
      return b;
    }),
  );
}
const docTitle = () => titleDraft.trim() || doc?.title || "Conversation";
function baseName() {
  const suffix = "." + formats[prefs.format][1],
    typed = fileDraft.trim();
  const value = typed.toLowerCase().endsWith(suffix) ? typed.slice(0, -suffix.length) : typed;
  return safeFilename((prefs.prefix || "") + (value || doc?.title || "Conversation"));
}
const typeLabel = (f) => (f === "txt" ? "TXT" : formats[f][0]);
const opt = (v, label) => new Option(label, v);
function node(tag, cls, value) {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  if (value !== undefined) x.textContent = value;
  return x;
}
function button(label, fn, cls = "") {
  const b = node("button", cls, label);
  b.type = "button";
  b.addEventListener("click", fn);
  return b;
}
function status(key) {
  statusKey = key;
  $("status").textContent = key ? t(key) : "";
}
function warning(key) {
  warnKey = key;
  $("warning").hidden = !key;
  $("warning").textContent = key ? t(key) : "";
}
function matchesPreset(m, mode) {
  return mode === "all" || m.role === mode || (mode === "assistant" && m.role === "canvas");
}
function applyPreset(mode, remember = true) {
  currentPreset = mode;
  selection = new Set((doc?.messages || []).filter((m) => matchesPreset(m, mode)).map((m) => m.id));
  lastId = "";
  if (remember) {
    prefs.preset = mode;
    saveSetting("preset", mode).catch(() => status("error"));
  }
}
function dropdown(key, choices, title = key, translate = true) {
  const label = node("label", "small-field"),
    span = node("span", "", t(title)),
    input = node("select");
  input.dataset.setting = key;
  for (const [value, caption] of choices) input.add(opt(value, translate ? t(caption) : caption));
  input.value = prefs[key];
  input.addEventListener("change", () => change(key, input.value));
  label.append(span, input);
  return label;
}
function textField(key, caption = key, type = "text") {
  const label = node("label", "small-field"),
    input = node("input");
  input.type = type;
  input.value = prefs[key];
  input.dataset.setting = key;
  input.maxLength = key === "email" ? 220 : 100;
  if (type === "number") {
    input.min = "20";
    input.max = "200";
    input.step = "1";
  }
  input.addEventListener("change", () => {
    const val =
      type === "number"
        ? Math.round(Math.min(200, Math.max(20, Number(input.value) || 100)))
        : input.value.trim();
    input.value = val;
    change(key, val);
  });
  label.append(node("span", "", t(caption) + (key === "scale" ? " (%)" : "")), input);
  return label;
}
function toggle(key, caption = key) {
  const label = node("label", "tick"),
    input = node("input");
  input.type = "checkbox";
  input.checked = prefs[key];
  input.dataset.setting = key;
  input.addEventListener("change", () => change(key, input.checked));
  label.append(input, node("span", "", t(caption)));
  return label;
}
const choices = (values) => values.map((v) => [v, v]);
function group(title, items) {
  const g = node("section", "prefs-group");
  g.append(node("h3", "", t(title)), ...items);
  return g;
}
let layouts = [],
  profileSequence = 0;
function profileUI(selected = $("profile-list").value) {
  const labels =
    W.resolve(prefs.language) === "hi"
      ? ["सेव किए गए लेआउट", "लगाएँ", "हटाएँ", "लेआउट का नाम", "सेव करें"]
      : ["Saved layouts", "Apply", "Delete", "Name this layout", "Save"];
  const list = $("profile-list");
  list.replaceChildren(opt("", labels[0]), ...layouts.map((v) => opt(v.id, v.name)));
  list.value = layouts.some((v) => v.id === selected) ? selected : "";
  list.setAttribute("aria-label", labels[0]);
  $("apply-profile").textContent = labels[1];
  $("delete-profile").textContent = labels[2];
  $("apply-profile").disabled = $("delete-profile").disabled = !list.value;
  $("profile-name").placeholder = labels[3];
  $("profile-name").setAttribute("aria-label", labels[3]);
  $("save-profile").textContent = labels[4];
  $("save-profile").disabled = !$("profile-name").value.trim();
}
async function refreshProfiles(selected) {
  const seq = ++profileSequence;
  try {
    const next = await listLayouts();
    if (seq === profileSequence) {
      layouts = next;
      profileUI(selected);
    }
  } catch {
    profileUI(selected);
  }
}
$("profile-list").addEventListener("change", () => profileUI());
$("profile-name").addEventListener("input", () => {
  $("save-profile").disabled = !$("profile-name").value.trim();
});
$("save-profile").addEventListener("click", async () => {
  $("save-profile").disabled = true;
  try {
    const id = await saveLayout($("profile-name").value, prefs);
    $("profile-name").value = "";
    await refreshProfiles(id);
  } catch {
    status("error");
    profileUI();
  }
});
$("apply-profile").addEventListener("click", async () => {
  const saved = layouts.find((v) => v.id === $("profile-list").value);
  if (!saved) return;
  try {
    await chrome.storage.sync.set(saved.layout);
    Object.assign(prefs, saved.layout);
    renderUI();
  } catch {
    status("error");
  }
});
$("delete-profile").addEventListener("click", async () => {
  try {
    await deleteLayout($("profile-list").value);
    await refreshProfiles("");
  } catch {
    status("error");
  }
});
chrome.storage.onChanged.addListener((updates, area) => {
  if (area === "local" && Object.keys(updates).some((k) => k.startsWith("threadfolio.layout.")))
    refreshProfiles();
});
function settingsUI() {
  $("content-options").replaceChildren(
    ...["showTitle", "showLink", "timestamps", "canvas", "research", "web", "thoughts"].map((k) =>
      toggle(k, k === "showLink" ? "link" : k),
    ),
  );
  $("layout-options").replaceChildren(
    dropdown("paper", choices(Object.keys(papers)), "paper", false),
    dropdown("orientation", choices(["portrait", "landscape"])),
    dropdown("margins", choices(Object.keys(margins))),
    dropdown("family", choices(["sans", "serif", "mono"]), "font"),
    textField("scale", "scale", "number"),
    dropdown(
      "theme",
      Object.entries(themes).map(([k, v]) => [k, v.name]),
      "theme",
      false,
    ),
    ...["numbers", "icons", "toc", "promptBreak"].map((k) => toggle(k)),
  );
  const languages = W.languages
    .map((code) => [code, new Intl.DisplayNames([code], { type: "language" }).of(code)])
    .sort((a, b) => a[1].localeCompare(b[1]));
  const prefsBody = $("prefs-body");
  prefsBody.replaceChildren(
    group("prefs", [
      dropdown("language", [["auto", t("auto")], ...languages], "language", false),
      ...["showButton", "expand", "quiet"].map((k) => toggle(k)),
    ]),
    group("export", [
      textField("prefix"),
      textField("name"),
      textField("email", "email", "email"),
      ...["copy", "saveAs", "branding"].map((k) => toggle(k)),
      button(t("location") + " ↗", () => chrome.tabs.create({ url: "chrome://settings/downloads" })),
    ]),
    group("dateType", [
      dropdown(
        "dateType",
        [["none", "hidden"], ...choices(["created", "updated", "exported", "all"])],
        "dateType",
      ),
      dropdown(
        "dateOrder",
        [
          ["ymd", "YYYY/MM/DD"],
          ["dmy", "DD/MM/YYYY"],
          ["mdy", "MM/DD/YYYY"],
        ],
        "dateOrder",
        false,
      ),
      dropdown(
        "clock",
        [
          ["hidden", t("hidden")],
          ["12", "12 h"],
          ["24", "24 h"],
        ],
        "clock",
        false,
      ),
    ]),
  );
}
function change(key, value) {
  prefs[key] = value;
  if (key === "theme") {
    themeUI();
    const select = document.querySelector('[data-setting="theme"]');
    if (select) select.value = value;
  }
  saveSetting(key, value).catch(() => status("error"));
  if (key === "language") renderUI();
  else {
    updateAction();
    schedulePreview();
  }
}
function formatButtons() {
  const symbols = {
    pdf: "¶",
    md: "#",
    html: "</>",
    epub: "▤",
    txt: "Tt",
    json: "{ }",
    csv: "▦",
    png: "◩",
  };
  $("formats").replaceChildren(
    ...Object.keys(formats).map((f) => {
      const b = button("", () => {
        prefs.format = f;
        saveSetting("format", f).catch(() => status("error"));
        status("");
        formatButtons();
        updateAction();
        renderPreview();
      });
      b.dataset.format = f;
      b.setAttribute("aria-pressed", String(prefs.format === f));
      const sym = node("span", "format-symbol", symbols[f]);
      sym.setAttribute("aria-hidden", "true");
      b.append(sym, node("span", "", typeLabel(f)));
      return b;
    }),
  );
}
function renderUI() {
  document.documentElement.lang = W.resolve(prefs.language);
  document.documentElement.dir = ["ar", "he"].includes(document.documentElement.lang) ? "rtl" : "ltr";
  for (const x of document.querySelectorAll("[data-i]")) x.textContent = t(x.dataset.i);
  $("close-dialog").setAttribute("aria-label", t("close"));
  settingsUI();
  themeUI();
  profileUI();
  formatButtons();
  status(statusKey);
  warning(warnKey);
  renderPreview();
  updateAction();
}
function updateAction() {
  const f = prefs.format,
    isText = !visualFormat(f);
  $("extension").textContent = "." + formats[f][1];
  $("layout-panel").hidden = isText;
  $("theme-section").hidden = isText;
  const b = $("action");
  b.disabled = busy || !chosen().length;
  const icon = node("span", "arr", isText && prefs.copy ? "⧉" : "↓");
  icon.setAttribute("aria-hidden", "true");
  b.replaceChildren(
    icon,
    node("span", "", isText && prefs.copy ? t("copy") : t("download") + " " + typeLabel(f)),
  );
  $("native-print").hidden = f !== "pdf" || !doc?.messages.length;
  $("native-print").disabled = b.disabled;
  $("native-print").textContent = t("printBrowser");
  $("refresh").hidden = !sourceId || isSample;
  $("full").hidden = !sourceId || isSample;
  $("refresh").disabled = $("full").disabled = busy;
}
function previewTools() {
  const msgs = visibleMessages();
  $("preview-tools").hidden = !msgs.length;
  $("count").textContent = t("selected") + " " + chosen().length + " / " + msgs.length;
  $("views").replaceChildren(
    ...["messages", "preview"].map((k) => {
      const b = button(t(k), () => {
        view = k;
        renderPreview();
      });
      b.setAttribute("aria-pressed", String(view === k));
      b.dataset.view = k;
      return b;
    }),
  );
  $("presets").hidden = view !== "messages";
  $("presets").replaceChildren(
    ...["all", "user", "assistant", "none"].map((mode) => {
      const b = button(t(mode), () => {
        applyPreset(mode);
        renderPreview();
      });
      b.dataset.preset = mode;
      b.setAttribute("aria-pressed", String(currentPreset === mode));
      return b;
    }),
  );
}
function emptyView() {
  const box = node("section", "empty-card"),
    mark = node("img");
  mark.src = "icons/48.png";
  mark.alt = "";
  box.append(mark, node("h2", "", busy ? t("reading") : doc?.title || t("source")));
  if (busy) return box;
  if (sourceId) {
    box.append(node("p", "", t("noMessages")));
    const actions = node("div", "buttons");
    actions.append(
      button(t("source") + " ↗", () =>
        chrome.tabs.update(sourceId, { active: true }).catch(() => warning("moved")),
      ),
      button(t("refresh"), () => readChat()),
    );
    box.append(actions);
    const manual = node("details", "paste-conversation"),
      summary = node("summary", "", t("pasteText")),
      input = node("textarea");
    input.setAttribute("aria-label", t("pasteText"));
    input.rows = 6;
    input.value = pasteDraft;
    manual.open = Boolean(pasteDraft);
    const use = button(t("useText"), () => {
      if (!input.value.trim()) return;
      doc = {
        title: doc?.title || t("pasted"),
        url: doc?.url || "",
        created: "",
        updated: "",
        exported: new Date().toISOString(),
        messages: [
          {
            id: "pasted-text",
            role: "transcript",
            author: t("pasted"),
            time: "",
            nodes: [{ tag: "raw", children: [input.value] }],
          },
        ],
      };
      isPasted = true;
      pasteDraft = "";
      applyPreset("all", false);
      warning("");
      status("");
      renderPreview();
    });
    use.disabled = !input.value.trim();
    input.addEventListener("input", () => {
      pasteDraft = input.value;
      use.disabled = !pasteDraft.trim();
    });
    manual.append(summary, input, use);
    box.append(manual);
    return box;
  }
  const actions = node("div", "buttons");
  actions.append(
    button(t("openChat") + " ↗", () => chrome.tabs.create({ url: "https://chatgpt.com/" })),
    button(t("sample"), () => {
      isSample = true;
      isPasted = false;
      doc = { ...sample(), exported: new Date().toISOString() };
      titleDraft = fileDraft = "";
      $("filename").value = $("title").value = "";
      applyPreset("all", false);
      warning("");
      status("");
      renderPreview();
    }),
  );
  box.append(node("p", "", t("empty")), actions);
  return box;
}
function renderPreview() {
  cancelAnimationFrame(layoutFrame);
  layoutFrame = 0;
  const msgs = visibleMessages(),
    out = $("preview");
  $("source").textContent = doc
    ? (isSample ? t("sample") : isPasted ? t("pasted") : t("source")) + " / " + doc.title
    : t("source");
  $("title").placeholder = doc?.title || "";
  $("filename").placeholder = doc?.title || "";
  previewTools();
  updateAction();
  if (!doc?.messages.length) {
    searchUI();
    buildOutline();
    $("outline").hidden = true;
    out.replaceChildren(emptyView());
    return;
  }
  searchUI();
  if (view === "preview" && !visualFormat(prefs.format)) {
    out.replaceChildren(
      node("pre", "raw-preview", textExport(prefs.format, doc, chosen(), prefs, docTitle(), t)),
    );
    buildOutline();
    return;
  }
  const shown = view === "messages" ? matching() : chosen();
  if (view === "messages" && !shown.length) {
    out.replaceChildren(node("p", "no-match", labels()[6]));
    buildOutline();
    return;
  }
  out.replaceChildren(
    report(doc, shown, prefs, docTitle(), t, {
      idPrefix: "preview",
      select: view === "messages" ? selection : null,
    }),
  );
  buildOutline();
}
function schedulePreview() {
  if (!layoutFrame) layoutFrame = requestAnimationFrame(renderPreview);
}
$("preview").addEventListener("click", (event) => {
  const input = event.target.closest(".message-check");
  if (!input) return;
  const msgs = matching(),
    id = input.dataset.key,
    idx = msgs.findIndex((m) => m.id === id),
    last = event.shiftKey ? msgs.findIndex((m) => m.id === lastId) : -1;
  const range = last < 0 ? [msgs[idx]] : msgs.slice(Math.min(last, idx), Math.max(last, idx) + 1);
  for (const m of range)
    if (input.checked) selection.add(m.id);
    else selection.delete(m.id);
  currentPreset = "";
  lastId = id;
  if (prefs.toc) {
    renderPreview();
  } else {
    for (const box of $("preview").querySelectorAll(".message-check")) {
      box.checked = selection.has(box.dataset.key);
      box.closest(".turn").classList.toggle("excluded", !box.checked);
    }
    previewTools();
    searchUI();
    updateAction();
  }
});
async function readChat(full = false) {
  if (!sourceId || busy) return;
  busy = true;
  status("reading");
  if (!doc?.messages.length) renderPreview();
  else updateAction();
  let thisTab, token;
  const send = (r) => chrome.tabs.sendMessage(sourceId, r);
  try {
    if (full) {
      thisTab = await chrome.tabs.getCurrent();
      await chrome.tabs.update(sourceId, { active: true });
    }
    const ticket = await send({
      type: "tf.capture",
      path: sourcePath,
      full,
      initial: !loaded,
      expand: prefs.expand,
    });
    if (!ticket?.token) throw Error(ticket?.error || "moved");
    token = ticket.token;
    const chunks = [];
    for (let offset = 0; offset < ticket.length; offset += 524288) {
      const part = await send({ type: "tf.chunk", token, offset });
      if (typeof part?.value !== "string") throw Error("expired");
      chunks.push(part.value);
    }
    const result = JSON.parse(chunks.join(""));
    if (!result.messages.length) {
      if (!doc?.messages.length) doc = result;
      else warning("noMessages");
      status("");
      return;
    }
    const previous = new Set(doc?.messages.map((m) => m.id) || []);
    doc = { ...result, exported: new Date().toISOString() };
    if (!loaded || isPasted) {
      applyPreset(result.selection?.preset || prefs.preset, false);
      for (const [id, value] of result.selection?.overrides || []) {
        currentPreset = "";
        if (value) selection.add(id);
        else selection.delete(id);
      }
    } else {
      for (const m of doc.messages)
        if (!previous.has(m.id) && matchesPreset(m, currentPreset || prefs.preset)) selection.add(m.id);
    }
    loaded = true;
    isPasted = false;
    pasteDraft = "";
    selection = new Set(doc.messages.filter((m) => selection.has(m.id)).map((m) => m.id));
    warning(result.partial ? "partial" : "");
    status("");
  } catch (e) {
    if (e.message === "cancelled") status("");
    else {
      status("");
      warning(/moved|receiving end|no tab|closed|connection/i.test(e.message) ? "moved" : "error");
    }
  } finally {
    if (token) send({ type: "tf.release", token }).catch(() => {});
    if (full && thisTab) {
      try {
        const [active] = await chrome.tabs.query({ active: true, windowId: thisTab.windowId });
        if (active?.id === sourceId) await chrome.tabs.update(thisTab.id, { active: true });
      } catch {}
    }
    busy = false;
    renderPreview();
  }
}
function buildPrint() {
  if (!doc || !chosen().length) return;
  const [w, h] = papers[prefs.paper] || papers.A4,
    land = prefs.orientation === "landscape",
    margin = margins[prefs.margins] || 17;
  const [bg, , fg] = themeFor(prefs.theme).colors;
  let style = $("print-rules");
  if (!style) {
    style = node("style");
    style.id = "print-rules";
    document.head.append(style);
  }
  style.textContent =
    "@page{size:" +
    (land ? h : w) +
    "mm " +
    (land ? w : h) +
    "mm;margin:" +
    margin +
    "mm;background:" +
    bg +
    ";@bottom-center{content:" +
    (prefs.numbers ? 'counter(page) " / " counter(pages)' : "none") +
    ";font:9pt Arial,sans-serif;color:" +
    fg +
    "}}@media print{html,body{background:" +
    bg +
    "!important}}";
  $("print-mount").replaceChildren(report(doc, chosen(), prefs, docTitle(), t, { idPrefix: "print" }));
  document.title = baseName();
}
window.addEventListener("beforeprint", () => {
  if (!printOverride) buildPrint();
});
window.addEventListener("afterprint", () => {
  printOverride = false;
  document.title = "Threadfolio";
  $("print-mount").replaceChildren();
});
async function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  try {
    const id = await chrome.downloads.download({
      url,
      filename,
      saveAs: prefs.saveAs,
      conflictAction: "uniquify",
    });
    let timer;
    const release = () => {
      clearTimeout(timer);
      chrome.downloads.onChanged.removeListener(changed);
      URL.revokeObjectURL(url);
    };
    const changed = (d) => {
      if (d.id === id && ["complete", "interrupted"].includes(d.state?.current)) release();
    };
    chrome.downloads.onChanged.addListener(changed);
    timer = setTimeout(release, 600000);
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = node("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;left:-9999px";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (!ok) throw Error("copy");
  }
}
async function perform() {
  if (busy || !chosen().length) return;
  busy = true;
  updateAction();
  status("");
  doc.exported = new Date().toISOString();
  try {
    const f = prefs.format,
      stem = baseName();
    if (f === "pdf") {
      status("exporting");
      const blob = await pdfExport(report(doc, chosen(), prefs, docTitle(), t), { ...prefs }, docTitle());
      await download(blob, stem + ".pdf");
    } else if (f === "html" || f === "epub") {
      status("exporting");
      const paper = report(doc, chosen(), prefs, docTitle(), t);
      const lang = W.resolve(prefs.language);
      const blob =
        f === "html"
          ? await htmlExport(paper, docTitle(), lang, prefs.theme)
          : await epubExport(paper, docTitle(), lang, prefs, t);
      await download(blob, stem + "." + f);
    } else if (f === "png") {
      status("exporting");
      const { blob, filename } = await imageExport(report(doc, chosen(), prefs, docTitle(), t), stem);
      await download(blob, filename);
    } else {
      const value = textExport(f, doc, chosen(), prefs, docTitle(), t);
      if (prefs.copy) {
        await copy(value);
        if (!prefs.quiet) status("copied");
        return;
      }
      const blob = new Blob([f === "csv" ? "\uFEFF" : "", value], {
        type: formats[f][2] + ";charset=utf-8",
      });
      await download(blob, stem + "." + formats[f][1]);
    }
    status(prefs.quiet ? "" : "ready");
  } catch (e) {
    status(/user canceled|user cancelled/i.test(e.message) ? "" : "error");
  } finally {
    busy = false;
    updateAction();
  }
}
$("find").addEventListener("input", schedulePreview);
$("find").addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    $("find").value = "";
    renderPreview();
  }
});
$("only-matches").addEventListener("click", () => {
  selection = new Set(matching().map((m) => m.id));
  currentPreset = "";
  lastId = "";
  renderPreview();
});
$("outline").addEventListener("change", () => {
  const el = $($("outline").value);
  if (el) {
    el.scrollIntoView({ block: "center" });
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }
  $("outline").value = "";
});
$("filename").addEventListener("input", (event) => {
  fileDraft = event.target.value;
});
$("title").addEventListener("input", (event) => {
  titleDraft = event.target.value;
  schedulePreview();
});
$("refresh").addEventListener("click", () => readChat(false));
$("full").addEventListener("click", () => readChat(true));
$("preferences").addEventListener("click", () => $("dialog").showModal());
$("close-dialog").addEventListener("click", () => $("dialog").close());
$("dialog").addEventListener("click", (e) => {
  if (e.target === $("dialog")) {
    const r = $("dialog").getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      $("dialog").close();
  }
});
$("action").addEventListener("click", perform);
$("native-print").addEventListener("click", async () => {
  if (busy || !chosen().length) return;
  doc.exported = new Date().toISOString();
  buildPrint();
  printOverride = true;
  try {
    await Promise.all(
      Array.from($("print-mount").querySelectorAll("img"), (img) => img.decode().catch(() => {})),
    );
    await document.fonts.ready;
    window.print();
  } catch {
    status("error");
  }
});
renderUI();
if (params.has("settings")) $("dialog").showModal();
refreshProfiles();
if (sourceId) await readChat();
