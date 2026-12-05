(() => {
  if (globalThis.ThreadfolioReader) return;
  const turnSelector =
    '[data-testid^="conversation-turn-"],[data-testid="conversation-turn"],[data-testid="group-message"],[data-testid="chat-message"],[data-turn="user"],[data-turn="assistant"],article[data-turn-id],section[data-turn-id]';
  const roleSelector =
    '[data-message-author-role],[data-message-role],[data-author-role],[data-sender-type],[data-turn="user"],[data-turn="assistant"],[data-chatgpt-search-unit-key],[data-content-search-unit-key]';
  const userBody = '[data-user-message-bubble],[data-user-message-copy],[data-testid="user-message"]';
  const assistantBody =
    '[data-assistant-markdown],[data-markdown-text-style="assistant-message"],[data-testid="assistant-message"],[data-testid="generated-image-gallery"]';
  const containers = [
    turnSelector,
    roleSelector,
    "[data-chatgpt-search-message-ids]",
    userBody,
    assistantBody,
  ].join(",");
  const ignored =
    'script,style,template,noscript,form,textarea,input,select,nav,footer,iframe,[hidden],[inert],[aria-hidden="true"],.sr-only,.hidden,.katex-html,[data-threadfolio-ui],[data-message-actions],[data-message-attribution],[data-conversation-role]:is(h1,h2,h3,h4,h5,h6),[data-message-content-controls],[data-assistant-placeholder-slot],[popover],[data-testid*="message-action"],[data-testid="author-name"],[data-testid="message-author"],[data-testid="sender-name"],[data-testid*="message-timestamp"]';
  const canvasSelector =
    '[data-testid*="canvas"] .ProseMirror, [data-testid*="canvas"] .cm-content, [data-testid*="canvas"] .view-lines, [data-testid="canvas-content"], [data-testid="textdoc-content"], [data-testid*="textdoc"] .ProseMirror, .ProseMirror.tiptap, [class*="canvas"] .cm-content, [class*="canvas"] .view-lines';
  const blockTags = new Set(
    "p h1 h2 h3 h4 h5 h6 strong em del u mark sub sup blockquote ul ol li table thead tbody tfoot tr th td hr br code figure figcaption dl dt dd kbd".split(
      " ",
    ),
  );
  const mathTags = new Set(
    "math mrow mi mn mo mtext ms mspace msqrt mroot mfrac msup msub msubsup mover munder munderover mtable mtr mtd mstyle mpadded mphantom menclose mmultiscripts mprescripts none merror".split(
      " ",
    ),
  );
  const mathAttrs = new Set(
    "display mathvariant mathsize stretchy fence separator accent accentunder form linethickness columnalign rowalign columnspacing rowspacing notation lspace rspace width height depth linebreak".split(
      " ",
    ),
  );
  const imageCache = new WeakMap();
  const vectorTags = new Set(
    "svg g path line rect circle ellipse polyline polygon text tspan defs clipPath mask marker linearGradient radialGradient stop title desc".split(
      " ",
    ),
  );
  const vectorGeometry = new Set(
    "id d x y x1 y1 x2 y2 width height cx cy r rx ry points viewBox preserveAspectRatio transform dx dy rotate offset markerHeight markerWidth refX refY orient markerUnits clipPathUnits gradientUnits gradientTransform maskUnits".split(
      " ",
    ),
  );
  const vectorStyle =
    "fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray opacity clip-path marker-start marker-end marker-mid color font-size font-family font-weight text-anchor dominant-baseline stop-color stop-opacity".split(
      " ",
    );
  function drawing(svg) {
    const rect = svg.getBoundingClientRect();
    if (rect.width < 48 || rect.height < 28 || svg.closest('button,[role="button"]')) return null;
    const ns = "http://www.w3.org/2000/svg";
    // SVGs often inherit pale labels from a dark chat theme. Resolve the
    // actual backing colour before the drawing leaves its source document.
    function rgb(value) {
      const m = value?.match(/^rgba?\(([^)]+)\)/);
      if (!m) return null;
      const parts = m[1].split(/[,\s/]+/).map(Number);
      return parts.length >= 3 && (parts[3] ?? 1) >= 0.85 ? parts.slice(0, 3) : null;
    }
    function luminance(channels) {
      const c = channels
        .map((v) => v / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    }
    let base;
    for (let n = svg; n && !base; n = n.parentElement) base = rgb(getComputedStyle(n).backgroundColor);
    base ||= [255, 255, 255];
    const fills = [];
    function textColour(node, value) {
      const fg = rgb(value);
      if (!fg) return value;
      const box = node.getBoundingClientRect(),
        cx = box.x + box.width / 2,
        cy = box.y + box.height / 2;
      const behind = fills.findLast(
        (f) => cx >= f.box.left && cx <= f.box.right && cy >= f.box.top && cy <= f.box.bottom,
      );
      const b = luminance(behind?.colour || base),
        f = luminance(fg);
      if ((Math.max(b, f) + 0.05) / (Math.min(b, f) + 0.05) >= 4.5) return value;
      return b > 0.18 ? "#142820" : "#ffffff";
    }
    function strip(node) {
      if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue);
      if (node.nodeType !== Node.ELEMENT_NODE) return null;
      const tag = node.localName;
      if (tag === "foreignObject") {
        const label = (node.innerText || node.textContent).trim();
        if (!label) return null;
        const glyph = document.createElementNS(ns, "text");
        const lines = label.split(/\n+/).filter(Boolean);
        glyph.textContent = "";
        const style = getComputedStyle(node.firstElementChild || node);
        glyph.setAttribute("font-size", style.fontSize);
        glyph.setAttribute("font-family", style.fontFamily);
        glyph.setAttribute("font-weight", style.fontWeight);
        glyph.setAttribute(
          "x",
          String(
            (parseFloat(node.getAttribute("x")) || 0) + (parseFloat(node.getAttribute("width")) || 0) / 2,
          ),
        );
        glyph.setAttribute(
          "y",
          String(
            (parseFloat(node.getAttribute("y")) || 0) +
              (parseFloat(node.getAttribute("height")) || 0) / 2,
          ),
        );
        glyph.setAttribute("text-anchor", "middle");
        glyph.setAttribute("dominant-baseline", "central");
        glyph.setAttribute("fill", textColour(node, style.color));
        lines.forEach((line, i) => {
          const span = document.createElementNS(ns, "tspan");
          span.setAttribute("x", glyph.getAttribute("x"));
          span.setAttribute("dy", (i ? 1.15 : -(lines.length - 1) * 0.575) + "em");
          span.textContent = line;
          glyph.append(span);
        });
        return glyph;
      }
      if (!vectorTags.has(tag)) return null;
      const copy = document.createElementNS(ns, tag),
        style = getComputedStyle(node);
      for (const { name, value } of node.attributes)
        if (vectorGeometry.has(name)) copy.setAttribute(name, value);
      for (const property of vectorStyle) {
        let value = style.getPropertyValue(property);
        if (value.includes("url(")) {
          const match = value.match(/^url\(["']?([^"'()]*)["']?\)$/);
          if (!match) continue;
          try {
            const url = new URL(match[1], location.href);
            if (!url.hash || url.href.split("#")[0] !== location.href.split("#")[0]) continue;
            value = "url(" + url.hash + ")";
          } catch {
            continue;
          }
        }
        if (property === "fill" && (tag === "text" || tag === "tspan")) value = textColour(node, value);
        if (value) copy.setAttribute(property, value);
      }
      if (tag === "rect" && !node.closest("defs,mask,clipPath")) {
        const colour = rgb(style.fill);
        if (colour && Number(style.fillOpacity) >= 0.85)
          fills.push({ box: node.getBoundingClientRect(), colour });
      }
      for (const child of node.childNodes) {
        const safe = strip(child);
        if (safe) copy.append(safe);
      }
      return copy;
    }
    const safe = strip(svg);
    safe.style.backgroundColor = "rgb(" + base.join(",") + ")";
    safe.setAttribute("width", String(Math.ceil(rect.width)));
    safe.setAttribute("height", String(Math.ceil(rect.height)));
    const bytes = new TextEncoder().encode(new XMLSerializer().serializeToString(safe));
    let binary = "";
    for (let i = 0; i < bytes.length; i += 16384)
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return {
      tag: "image",
      diagram: true,
      data: "data:image/svg+xml;base64," + btoa(binary),
      href: "",
      alt: svg.getAttribute("aria-label") || svg.querySelector("title")?.textContent || "Diagram",
    };
  }
  function webURL(value, image = false) {
    if (!value) return "";
    try {
      const u = new URL(value, location.href);
      return ["https:", "http:"].includes(u.protocol) || (!image && u.protocol === "mailto:")
        ? u.href
        : "";
    } catch {
      return "";
    }
  }
  function normRole(raw) {
    const x = (raw || "").toLowerCase();
    if (["user", "human", "member", "participant"].includes(x)) return "user";
    if (["assistant", "chatgpt", "bot", "ai"].includes(x)) return "assistant";
    return "";
  }
  function roleOf(node) {
    if (!node) return "";
    for (const key of [
      "data-message-author-role",
      "data-message-role",
      "data-author-role",
      "data-sender-type",
      "data-turn",
      "data-conversation-role",
    ]) {
      const role = normRole(node.getAttribute(key));
      if (role) return role;
    }
    const unit =
      node.getAttribute("data-chatgpt-search-unit-key") ||
      node.getAttribute("data-content-search-unit-key");
    return (
      normRole(unit?.split(":").pop()) ||
      (node.matches(userBody) ? "user" : node.matches(assistantBody) ? "assistant" : "")
    );
  }
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }
  function turns() {
    const found = new Map();
    const ids = new Set();
    const excluded =
      'nav,aside,form,footer,[role="navigation"],[role="dialog"],[data-threadfolio-ui],[hidden],[inert],[aria-hidden="true"],[data-testid*="composer"]';
    // The signed-in timeline groups a question and answer under one turn key.
    // Each keyed speaker unit or transcript item is a separate exportable message.
    for (const el of document.querySelectorAll(containers)) {
      if (el.closest(excluded)) continue;
      let parent = el.parentElement;
      while (parent && !found.has(parent)) parent = parent.parentElement;
      if (parent) continue;
      const marked = el.querySelector(roleSelector);
      let role = roleOf(el);
      if (!role) {
        const nested = new Set(Array.from(el.querySelectorAll(roleSelector), roleOf).filter(Boolean));
        if (nested.size > 1) continue;
        const heading = el.querySelector(
          "[data-conversation-role], [data-message-attribution], h5.sr-only, h6.sr-only, [data-testid='message-author']",
        );
        const adjacent = el.previousElementSibling;
        role =
          nested.values().next().value ||
          roleOf(heading) ||
          (adjacent?.matches("[data-conversation-role]") && roleOf(adjacent)) ||
          (el.querySelector(userBody) ? "user" : el.querySelector(assistantBody) ? "assistant" : "");
        if (!role) {
          const label = (heading?.textContent || "").trim();
          role = /^(you|user)( said)?\s*:/i.test(label)
            ? "user"
            : /^(chatgpt|assistant)( said)?\s*:/i.test(label)
              ? "assistant"
              : "";
        }
      }
      if (!role) continue;
      if (
        !el.getClientRects().length &&
        !(
          getComputedStyle(el).display === "contents" &&
          [...el.querySelectorAll("*")].some((n) => n.getClientRects().length)
        )
      )
        continue;
      const get = (key) => el.getAttribute(key) || el.querySelector("[" + key + "]")?.getAttribute(key);
      const position = (el.getAttribute("data-testid") || "").match(/^conversation-turn-(\d+)$/);
      const indexRaw =
        position?.[1] ?? el.getAttribute("data-item-index") ?? el.getAttribute("data-virtual-index");
      const idx = indexRaw != null && /^\d+$/.test(indexRaw) ? Number(indexRaw) : null;
      const id =
        get("data-chatgpt-search-message-ids")?.trim().split(/\s+/)[0] ||
        get("data-message-id") ||
        get("data-chatgpt-selection-message-id") ||
        (el.hasAttribute("data-message-role") && el.id) ||
        el.getAttribute("data-chatgpt-search-unit-key") ||
        el.getAttribute("data-content-search-unit-key") ||
        el.getAttribute("data-turn-id") ||
        el.getAttribute("data-id") ||
        (idx !== null ? "turn-" + idx : "");
      // Keep a duplicate mount as an ancestor guard even when its message is already present.
      found.set(el, id && ids.has(id) ? null : { el, role, id, index: idx, marked: marked || el });
      if (id) ids.add(id);
    }
    const seen = new Map();
    const list = Array.from(found.values()).filter(Boolean);
    const timeline = list[0]?.el.closest("[data-app-action-timeline-scroll]");
    if (
      list.length > 1 &&
      timeline?.contains(list.at(-1).el) &&
      getComputedStyle(timeline).flexDirection === "column-reverse" &&
      list[0].el.getBoundingClientRect().top > list.at(-1).el.getBoundingClientRect().top
    )
      list.reverse();
    return list.map((turn) => {
      if (!turn.id) {
        const fingerprint = hash(
          turn.role + (turn.el.innerText || turn.el.textContent).trim().slice(0, 500),
        );
        const n = seen.get(fingerprint) || 0;
        seen.set(fingerprint, n + 1);
        turn.id = "visible-" + fingerprint + "-" + n;
      }
      return turn;
    });
  }
  function mathTree(el) {
    if (el.nodeType === Node.TEXT_NODE) return el.nodeValue;
    if (el.nodeType !== Node.ELEMENT_NODE) return null;
    const tag = el.localName.toLowerCase();
    if (tag === "annotation" || tag === "annotation-xml") return null;
    const children = Array.from(el.childNodes)
      .map(mathTree)
      .filter((x) => x !== null);
    if (!mathTags.has(tag)) return { tag: "mrow", children };
    const attrs = {};
    for (const a of el.attributes) if (mathAttrs.has(a.name)) attrs[a.name] = a.value.slice(0, 100);
    return { tag, attrs, children };
  }
  function picture(img) {
    const src = img.currentSrc || img.src || "";
    if (
      !src ||
      img.closest('[data-testid*="avatar"],[class~="avatar"]') ||
      (img.naturalWidth > 0 && img.naturalWidth <= 32 && img.naturalHeight <= 32)
    )
      return null;
    const cached = imageCache.get(img);
    if (cached?.src === src && cached.value.data) return cached.value;
    let data = "";
    try {
      if (img.complete && img.naturalWidth && img.naturalHeight) {
        const ratio = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * ratio));
        c.height = Math.max(1, Math.round(img.naturalHeight * ratio));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        data = c.toDataURL("image/png");
        if (data.length > 3500000) data = c.toDataURL("image/jpeg", 0.85);
      }
    } catch {
      /* Cross-origin page images remain accessible by link. */
    }
    const value = {
      tag: "image",
      data,
      href: webURL(src, true),
      alt: img.alt || img.getAttribute("aria-label") || "",
    };
    imageCache.set(img, { src, value });
    return value;
  }
  function codeBlock(el) {
    const code = el.querySelector("code") || el;
    const lines = code.querySelectorAll(".cm-line,.view-line");
    const tag = (code.className + " " + el.className).match(/(?:language|lang)-([\w+#.-]+)/i);
    const badge = el
      .querySelector('[data-language], [class*="text-token-text-secondary"]')
      ?.textContent?.trim();
    const lang = (
      code.getAttribute("data-language") ||
      el.getAttribute("data-language") ||
      tag?.[1] ||
      (/^[\w+#.-]{1,20}$/.test(badge || "") ? badge : "")
    ).slice(0, 40);
    const text = lines.length ? Array.from(lines, (x) => x.textContent).join("\n") : code.textContent;
    return { tag: "pre", lang, text };
  }
  function flatNodes(el, ctx) {
    return Array.from(el.childNodes).flatMap((child) => readNode(child, ctx));
  }
  function readNode(el, ctx) {
    if (el.nodeType === Node.TEXT_NODE) return [el.nodeValue];
    if (el.nodeType !== Node.ELEMENT_NODE || el.matches(ignored) || el.style?.display === "none")
      return [];
    const t = el.localName.toLowerCase();
    if (el.matches('[data-testid="generated-image-gallery"]')) {
      const images = new Map();
      for (const img of el.querySelectorAll("img")) {
        const key = img.currentSrc || img.src;
        if (images.has(key)) continue;
        const value = picture(img);
        if (value) images.set(key, { ...value, alt: value.alt || "Image " + (images.size + 1) });
      }
      return [...images.values()];
    }
    if (el.hasAttribute("data-assistant-sources-payload")) {
      let sources;
      try {
        sources = JSON.parse(el.getAttribute("data-assistant-sources-payload"));
      } catch {
        return [];
      }
      if (!Array.isArray(sources)) return [];
      const footnote = el.closest('[data-content-reference-type="sources_footnote"]');
      const links = [];
      for (const item of sources) {
        if (typeof item?.url !== "string" || !/^https?:\/\//i.test(item.url)) continue;
        const href = webURL(item.url, true);
        if (!href || (footnote && ctx.cited?.has(href))) continue;
        ctx.cited?.add(href);
        if (links.length) links.push(", ");
        links.push({
          tag: "a",
          href,
          kind: ctx.report ? "research" : "web",
          children: [item.title || item.attribution || href],
        });
      }
      return links.length
        ? [{ tag: "group", kind: ctx.report ? "research" : "web", children: links }]
        : [];
    }
    if (
      el.matches('[data-user-message-copy], [data-user-message-bubble] [dir="auto"]') &&
      !el.querySelector("[dir=auto]")
    )
      return [{ tag: "raw", children: flatNodes(el, ctx) }];
    if (el.matches("button[data-user-message-bubble]")) return flatNodes(el, ctx);
    let marker = (
      (el.getAttribute("data-testid") || "") +
      " " +
      (el.getAttribute("class") || "") +
      " " +
      (el.getAttribute("data-type") || "")
    ).toLowerCase();
    if (t === "time" && el.hasAttribute("datetime")) return [];
    if (t === "svg") {
      const image = drawing(el);
      return image ? [image] : [];
    }
    if (el.matches(".katex-display,.katex,math,[data-math]")) {
      const math = t === "math" ? el : el.querySelector("math");
      const tex =
        el.getAttribute("data-math") ||
        el.querySelector('annotation[encoding*="tex" i]')?.textContent ||
        el.getAttribute("aria-label") ||
        math?.textContent ||
        el.textContent;
      return [
        {
          tag: "math",
          tex,
          display:
            el.matches(".katex-display,[display=block]") || math?.getAttribute("display") === "block",
          tree: math ? mathTree(math) : null,
        },
      ];
    }
    if (t === "img") {
      const img = picture(el);
      return img ? [img] : [];
    }
    if (t === "canvas") {
      try {
        if (el.width && el.height && el.width * el.height <= 8000000)
          return [
            {
              tag: "image",
              data: el.toDataURL(),
              href: "",
              alt: el.getAttribute("aria-label") || "Canvas",
            },
          ];
      } catch {}
      return [];
    }
    if (t === "pre" || el.matches(".cm-content, .view-lines")) return [codeBlock(el)];
    const isSummary =
      /thought|reasoning|thinking/.test(marker) ||
      (t === "details" &&
        /thought|thinking|reasoning/i.test(el.querySelector("summary")?.textContent || ""));
    const isReport = /deep[-_ ]?research|research-report/.test(marker);
    const isCite =
      /citation|source[-_ ]?(?:link|pill|list|card)|web[-_ ]?(?:search|source)|research[-_ ]?(?:source|reference)/.test(
        marker,
      );
    const local = { ...ctx, report: ctx.report || isReport, source: ctx.source || isCite };
    const kind = isSummary
      ? "thoughts"
      : isCite
        ? local.report || /research/.test(marker)
          ? "research"
          : "web"
        : el.matches(canvasSelector)
          ? "canvas"
          : "";
    const wrap = (items) => (kind && items.length ? [{ tag: "group", kind, children: items }] : items);
    if (t === "button" || el.getAttribute("role") === "button") {
      const links = Array.from(el.querySelectorAll("a[href],img")).flatMap((n) => readNode(n, local));
      if (links.length) return wrap(links);
      if (isCite) {
        const href = webURL(el.getAttribute("data-url") || el.getAttribute("data-href"));
        if (href)
          return [
            {
              tag: "a",
              href,
              kind: local.report ? "research" : "web",
              children: [el.textContent.trim() || href],
            },
          ];
      }
      if (isSummary || isCite) return wrap([el.textContent.trim()].filter(Boolean));
      return [];
    }
    if (t === "a") {
      const href = webURL(el.getAttribute("href"));
      const children = flatNodes(el, local);
      const mode =
        isCite || local.source || local.report || el.hasAttribute("data-citation-index")
          ? local.report
            ? "research"
            : "web"
          : "";
      return [
        {
          tag: "a",
          href,
          kind: mode,
          children: children.length ? children : [el.getAttribute("aria-label") || href],
        },
      ];
    }
    if (t === "details") {
      const summary = el.querySelector(":scope > summary");
      const children = summary ? [{ tag: "strong", children: flatNodes(summary, local) }] : [];
      if (el.open) for (const n of el.childNodes) if (n !== summary) children.push(...readNode(n, local));
      return wrap([{ tag: "section", children }]);
    }
    if (
      t === "div" &&
      el.childElementCount >= 2 &&
      !el.matches("[data-message-author-role],[data-message-role],[role]")
    ) {
      const style = getComputedStyle(el);
      if (
        style.display === "grid" ||
        style.display === "inline-grid" ||
        (style.display.includes("flex") && style.flexDirection === "row")
      ) {
        const cells = [...el.children].filter(
          (child) => child.getClientRects().length && !child.matches(ignored),
        );
        const xs = new Set(cells.map((c) => Math.round(c.getBoundingClientRect().left)));
        const columns = xs.size;
        // Preserve ordinary rectangular content grids. The browser also uses flex for toolbars.
        if (
          columns >= 2 &&
          columns <= 6 &&
          cells.length >= columns &&
          cells.every((c) => !c.matches("button,[role=button],svg,span") && (c.innerText || "").trim()) &&
          ![...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()) &&
          cells.every(
            (c, i) =>
              i < columns ||
              Math.abs(c.getBoundingClientRect().left - cells[i % columns].getBoundingClientRect().left) <
                2,
          )
        ) {
          const items = cells.map((c) => ({ tag: "div", children: readNode(c, local) }));
          return wrap([{ tag: "grid", columns, children: items }]);
        }
      }
    }
    const children = flatNodes(el, local);
    const aria = {
      table: "table",
      grid: "table",
      rowgroup: "tbody",
      row: "tr",
      columnheader: "th",
      rowheader: "th",
      cell: "td",
      gridcell: "td",
    }[el.getAttribute("role")];
    if (
      aria &&
      (aria === "table"
        ? el.querySelector('[role="row"]')
        : el.closest('[role="table"],[role="grid"],table'))
    ) {
      if (aria === "table") {
        const rows = children
          .flatMap((c) => (c?.tag === "tbody" ? c.children : [c]))
          .filter((c) => c?.tag === "tr");
        if (rows.length) {
          const first = rows[0].children.filter((c) => typeof c !== "string");
          if (first.length && first.every((c) => c.tag === "th"))
            return [
              {
                tag: "table",
                children: [
                  { tag: "thead", children: rows.slice(0, 1) },
                  { tag: "tbody", children: rows.slice(1) },
                ],
              },
            ];
          return [{ tag: "table", children: [{ tag: "tbody", children: rows }] }];
        }
      }
      return [
        {
          tag: aria,
          children,
          ...(aria === "td" || aria === "th"
            ? {
                colspan: Number(el.getAttribute("aria-colspan")) || 1,
                rowspan: Number(el.getAttribute("aria-rowspan")) || 1,
              }
            : {}),
        },
      ];
    }
    const mapped =
      { b: "strong", i: "em", s: "del", section: "section", article: "section", summary: "strong" }[t] ||
      t;
    if (blockTags.has(mapped) || mapped === "section") {
      const node = { tag: mapped, children };
      if (t === "ol" && el.hasAttribute("start")) node.start = el.start;
      if (t === "th" || t === "td") {
        node.colspan = el.colSpan;
        node.rowspan = el.rowSpan;
      }
      return wrap([node]);
    }
    if (
      t === "div" &&
      (el.classList.contains("whitespace-pre-wrap") || el.classList.contains("whitespace-pre-line"))
    )
      return wrap([{ tag: "raw", children }]);
    if (t === "div" && children.length) return wrap([{ tag: "div", children }]);
    return wrap(children);
  }
  const textOf = (nodes) =>
    nodes
      .map((x) => (typeof x === "string" ? x : (x.text ?? x.tex ?? x.alt ?? textOf(x.children || []))))
      .join("");
  function iso(raw) {
    if (!raw) return "";
    const n = Number(raw);
    const d = new Date(Number.isFinite(n) && /^\d+(\.\d+)?$/.test(raw) ? n * (n < 1e12 ? 1000 : 1) : raw);
    return Number.isFinite(d.getTime()) ? d.toISOString() : "";
  }
  function stamp(el) {
    const node = el.matches("[data-timestamp],[data-create-time],[datetime]")
      ? el
      : el.querySelector("time[datetime],[data-timestamp],[data-create-time]");
    return iso(
      node?.getAttribute("datetime") ||
        node?.getAttribute("data-timestamp") ||
        node?.getAttribute("data-create-time"),
    );
  }
  function readTurn(turn) {
    const { el, marked } = turn;
    const participant = el.querySelector(
      '[data-testid="author-name"],[data-testid="message-author"],[data-testid="sender-name"]',
    );
    const authorNode = el.matches("[data-author-name],[data-sender-name]")
      ? el
      : el.querySelector("[data-author-name],[data-sender-name]");
    const author =
      authorNode?.getAttribute("data-author-name") ||
      authorNode?.getAttribute("data-sender-name") ||
      participant?.textContent?.trim() ||
      "";
    const context = { report: false, source: false, cited: new Set() };
    return {
      id: turn.id,
      index: turn.index,
      role: turn.role,
      author,
      time: stamp(marked) || stamp(el),
      nodes: el.matches(userBody + "," + assistantBody) ? readNode(el, context) : flatNodes(el, context),
    };
  }
  function capture() {
    const list = turns();
    const messages = list
      .map(readTurn)
      .filter((m) => textOf(m.nodes).trim() || JSON.stringify(m.nodes).includes('"tag":"image"'));
    const canvases = Array.from(document.querySelectorAll(canvasSelector)).filter(
      (n) =>
        n.getClientRects().length &&
        !n.closest(containers + ',form,[data-testid*="composer"],#prompt-textarea') &&
        !n.parentElement.closest(canvasSelector),
    );
    for (const [i, el] of canvases.entries()) {
      const body = el.matches(".cm-content,.view-lines") ? [codeBlock(el)] : flatNodes(el, {});
      if (!body.length) continue;
      const label = el.closest("[aria-label]")?.getAttribute("aria-label") || "Canvas";
      messages.push({
        id: "canvas-" + i,
        index: null,
        role: "canvas",
        author: label,
        time: "",
        nodes: [{ tag: "group", kind: "canvas", children: body }],
      });
    }
    const reports =
      '[data-testid="deep-research-report"],[data-testid="research-report"],[data-testid="deep-research-content"],[data-testid*="deep-research"] [role="document"]';
    const sourcePanels =
      '[data-testid="sources-panel"],[data-testid="sources-drawer"],[data-testid="web-search-sources"]';
    for (const panel of document.querySelectorAll(reports + "," + sourcePanels)) {
      if (
        !panel.getClientRects().length ||
        panel.closest(containers) ||
        panel.parentElement.closest(reports + "," + sourcePanels)
      )
        continue;
      const isReport = panel.matches(reports);
      const body = flatNodes(panel, { report: isReport, source: !isReport });
      const summary = textOf(body).trim();
      if (!summary || messages.some((m) => textOf(m.nodes).includes(summary))) continue;
      const id = "panel-" + hash(summary.slice(0, 1000));
      messages.push({
        id,
        index: null,
        role: "assistant",
        author: isReport ? "Deep Research" : "Web search",
        visibleWhen: isReport ? "" : "web",
        time: "",
        nodes: isReport ? body : [{ tag: "group", kind: "web", children: body }],
      });
    }
    const activeLink = Array.from(document.querySelectorAll("nav a[href],aside a[href]")).find(
      (a) => a.pathname === location.pathname,
    );
    const title = (activeLink?.innerText?.trim() || document.title || "")
      .replace(/^(?:ChatGPT|OpenAI)\s*[-|–—]\s*|\s*[-|–—]\s*(?:ChatGPT|OpenAI)$/gi, "")
      .trim();
    const meta = (key) =>
      iso(document.querySelector('meta[property="' + key + '"],meta[name="' + key + '"]')?.content);
    const thread = document.querySelector(
      "main[data-created-at],main[data-updated-at],[data-conversation-id][data-created-at],[data-conversation-id][data-updated-at]",
    );
    const created = iso(thread?.getAttribute("data-created-at")) || meta("article:published_time");
    const updated = iso(thread?.getAttribute("data-updated-at")) || meta("article:modified_time");
    return {
      title:
        title && !/^ChatGPT(?:$|:\s*Chat,?\s*Work)/i.test(title)
          ? title
          : textOf(messages[0]?.nodes || [])
              .trim()
              .slice(0, 75) || "Conversation",
      url: location.origin + location.pathname,
      created,
      updated,
      messages,
    };
  }
  function expandSummaries() {
    const main = document.querySelector("main") || document.body;
    for (const d of main.querySelectorAll("details:not([open])")) {
      if (
        /thought|thinking|reasoning|思考|réflexion|razonamiento/i.test(
          (d.dataset.testid || "") + " " + (d.querySelector("summary")?.textContent || ""),
        )
      )
        d.open = true;
    }
    for (const b of main.querySelectorAll('button[aria-expanded="false"]')) {
      if (
        /thought|thinking|reasoning|思考|réflexion|razonamiento/i.test(
          (b.dataset.testid || "") + " " + b.textContent,
        )
      )
        b.click();
    }
  }
  globalThis.ThreadfolioReader = { turns, capture, expandSummaries, textOf };
})();
