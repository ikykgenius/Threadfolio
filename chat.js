(() => {
  if (globalThis.ThreadfolioChat) return;
  globalThis.ThreadfolioChat = true;
  const R = globalThis.ThreadfolioReader;
  let prefs = { preset: "all", showButton: true, language: "auto", expand: false };
  let selecting = false,
    overrides = new Map(),
    anchor = "",
    path = location.pathname;
  let host,
    ui,
    pending = 0,
    scan = null,
    prime = null,
    primeTimer = 0;
  const checks = new Map(),
    transfers = new Map();
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const t = (key) => globalThis.ThreadfolioWords.t(prefs.language, key);
  function enabled(role) {
    return (
      prefs.preset === "all" ||
      prefs.preset === role ||
      (role === "canvas" && prefs.preset === "assistant")
    );
  }
  function selected(turn) {
    return overrides.has(turn.id) ? overrides.get(turn.id) : enabled(turn.role);
  }
  function btn(text, fn) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = text;
    el.addEventListener("click", fn);
    return el;
  }
  function refreshRoute() {
    if (location.pathname !== path) {
      path = location.pathname;
      selecting = false;
      overrides.clear();
      anchor = "";
      if (scan) scan.cancel = true;
      transfers.clear();
      prime = null;
      clearTimeout(primeTimer);
    }
  }
  function toolbar() {
    if (!host?.isConnected) {
      host = document.createElement("div");
      host.dataset.threadfolioUi = "";
      host.id = "threadfolio-launcher";
      host.style.cssText =
        "all:initial!important;position:fixed!important;right:18px!important;bottom:82px!important;z-index:2147483620!important";
      document.documentElement.append(host);
      ui = host.attachShadow({ mode: "open" });
    }
    host.hidden = !prefs.showButton && !scan;
    host.style.setProperty("display", host.hidden ? "none" : "block", "important");
    const css = document.createElement("style");
    css.textContent =
      ":host{direction:ltr}*{box-sizing:border-box}.bar{display:flex;align-items:center;background:#fffefb;border:1px solid #bfc7be;border-radius:11px;box-shadow:0 4px 18px #0b302626;padding:4px;gap:3px;color:#183e34;font:600 13px/1.25 system-ui,sans-serif}button{font:inherit;color:inherit;border:0;border-radius:7px;padding:7px 9px;background:transparent;cursor:pointer}button:hover{background:#e6eee7}button:focus-visible{outline:2px solid #128164}.go{background:#194d3e;color:white}.go:hover{background:#286452}.bar span{padding:0 7px}.bar button[aria-pressed=true]{background:#d9e8dc}.menu{display:flex;position:absolute;right:0;bottom:calc(100% + 5px);white-space:nowrap}";
    const bar = document.createElement("div");
    bar.className = "bar";
    if (scan) {
      const label = document.createElement("span");
      label.textContent = t("reading");
      bar.append(
        label,
        btn(t("cancel"), () => {
          if (scan) scan.cancel = true;
        }),
      );
    } else {
      const select = btn(t("select"), async () => {
        selecting = !selecting;
        if (selecting && prefs.expand) R.expandSummaries();
        update();
      });
      select.setAttribute("aria-pressed", String(selecting));
      const go = btn("↗  " + t("export"), () =>
        chrome.runtime.sendMessage({ type: "tf.open" }).catch(() => {}),
      );
      go.className = "go";
      bar.append(select, go);
      if (selecting) {
        const menu = document.createElement("div");
        menu.className = "bar menu";
        for (const mode of ["all", "user", "assistant", "none"]) {
          const b = btn(t(mode), () => {
            prefs.preset = mode;
            overrides.clear();
            anchor = "";
            chrome.storage.sync.set({ preset: mode });
            update();
          });
          b.setAttribute("aria-pressed", String(!overrides.size && prefs.preset === mode));
          menu.append(b);
        }
        bar.append(menu);
      }
    }
    ui.replaceChildren(css, bar);
  }
  function clearChecks() {
    for (const entry of checks.values()) entry.host.remove();
    checks.clear();
  }
  function update() {
    refreshRoute();
    toolbar();
    if (!selecting || !prefs.showButton) {
      clearChecks();
      return;
    }
    const turns = R.turns(),
      live = new Set(turns.map((x) => x.el));
    for (const [el, entry] of checks)
      if (!live.has(el)) {
        entry.host.remove();
        checks.delete(el);
      }
    for (const turn of turns) {
      let entry = checks.get(turn.el);
      if (!entry || entry.id !== turn.id || !entry.host.isConnected) {
        entry?.host.remove();
        const box = document.createElement("span");
        box.dataset.threadfolioUi = "";
        box.style.cssText =
          "display:block;position:relative;height:0;z-index:5;overflow:visible;pointer-events:none";
        const root = box.attachShadow({ mode: "open" }),
          input = document.createElement("input");
        input.type = "checkbox";
        input.setAttribute("aria-label", t("select") + " · " + (turn.index ?? turn.role));
        input.style.cssText =
          "position:absolute;left:6px;top:4px;width:19px;height:19px;accent-color:#206348;cursor:pointer;pointer-events:auto";
        input.addEventListener("click", (e) => {
          const list = R.turns(),
            to = list.findIndex((x) => x.id === turn.id),
            from = e.shiftKey ? list.findIndex((x) => x.id === anchor) : -1;
          for (const x of from < 0 ? [turn] : list.slice(Math.min(to, from), Math.max(to, from) + 1))
            overrides.set(x.id, input.checked);
          anchor = turn.id;
          update();
        });
        root.append(input);
        turn.el.prepend(box);
        entry = { host: box, input, id: turn.id };
        checks.set(turn.el, entry);
      }
      entry.input.checked = selected(turn);
    }
  }
  function schedule() {
    if (pending) return;
    pending = setTimeout(() => {
      pending = 0;
      refreshRoute();
      if (selecting || !host?.isConnected) update();
    }, 180);
  }
  function scrollHost(first) {
    for (let p = first?.parentElement; p && p !== document.body; p = p.parentElement) {
      if (
        p.scrollHeight > p.clientHeight + 6 &&
        /auto|scroll|overlay/.test(getComputedStyle(p).overflowY)
      )
        return p;
    }
    return (
      document.querySelector("[data-app-action-timeline-scroll], [data-swipable-detail-body]") ||
      document.scrollingElement
    );
  }
  function merge(order, byId, items, seekingOlder = false) {
    // Insert a newly mounted run immediately before its next previously seen neighbour.
    if (seekingOlder && order.length && items.length && items.every((m) => !byId.has(m.id))) {
      order.unshift(...items.map((m) => m.id));
      for (const m of items) byId.set(m.id, m);
      return;
    }
    let pending = [];
    for (const m of items) {
      if (byId.has(m.id) && pending.length) {
        const at = order.indexOf(m.id);
        order.splice(at, 0, ...pending);
        pending = [];
      }
      if (!byId.has(m.id)) pending.push(m.id);
      byId.set(m.id, m);
    }
    order.push(...pending);
  }
  async function readAll(expand) {
    if (scan) throw Error("busy");
    const state = { cancel: false };
    scan = state;
    toolbar();
    const start = location.pathname,
      container = scrollHost(R.turns()[0]?.el),
      y = container.scrollTop;
    const reverse = getComputedStyle(container).flexDirection === "column-reverse";
    const extent = () => Math.max(0, container.scrollHeight - container.clientHeight);
    const position = () => (reverse ? extent() + container.scrollTop : container.scrollTop);
    const order = [],
      byId = new Map();
    let snapshot,
      signature = "",
      end = false;
    const setRaw = (n) => container.scrollTo({ top: n, behavior: "instant" });
    const setY = (n) => setRaw(reverse ? n - extent() : n);
    function check() {
      if (location.pathname !== start) throw Error("moved");
      if (state.cancel) throw Error("cancelled");
    }
    function take(force = false, seekingOlder = false) {
      check();
      if (expand) R.expandSummaries();
      const sig = R.turns()
        .map((t) => t.id)
        .join("|");
      if (sig === signature && !force) return;
      signature = sig;
      snapshot = R.capture();
      merge(order, byId, snapshot.messages, seekingOlder);
    }
    try {
      let last = "",
        stableSince = performance.now(),
        topStable = false;
      const startTime = performance.now();
      const quietMs = reverse && extent() > 4 ? 6500 : 510;
      do {
        setY(0);
        await sleep(170);
        take(!snapshot, true);
        const mark = signature + "|" + container.scrollHeight;
        if (last !== mark || Math.abs(position()) > 2) stableSince = performance.now();
        last = mark;
        topStable = performance.now() - stableSince >= quietMs && Math.abs(position()) < 3;
      } while (!topStable && performance.now() - startTime < 90000);
      let settled = 0;
      for (let step = 0; step < 400; step++) {
        check();
        const bottom = extent();
        if (position() >= bottom - 2) {
          const prev = container.scrollHeight;
          await sleep(180);
          take(true);
          settled = prev === container.scrollHeight && position() >= extent() - 2 ? settled + 1 : 0;
          if (settled >= 3) {
            end = true;
            break;
          }
        } else {
          settled = 0;
          setY(Math.min(bottom, position() + Math.max(120, Math.floor(container.clientHeight * 0.8))));
          await sleep(115);
          take();
        }
      }
      let messages = order.map((id) => byId.get(id));
      const regular = messages.filter((m) => m.role !== "canvas");
      if (regular.every((m) => m.index !== null))
        messages = [
          ...regular.sort((a, b) => a.index - b.index),
          ...messages.filter((m) => m.role === "canvas"),
        ];
      return { ...snapshot, messages, partial: !messages.length || !topStable || !end || gap(messages) };
    } finally {
      if (location.pathname === start) setRaw(y);
      scan = null;
      update();
    }
  }
  function gap(messages) {
    const indices = messages
      .map((m) => m.index)
      .filter(Number.isInteger)
      .sort((a, b) => a - b);
    return (
      indices.length > 0 && (indices[0] > 1 || indices.some((v, i) => i > 0 && v > indices[i - 1] + 1))
    );
  }
  function captureWhenReady(pathname) {
    const initial = R.capture();
    if (initial.messages.length) return Promise.resolve(initial);
    // A chat's title can arrive before the transcript mounts. Observe the source
    // tab so a late render can finish even while the export studio has focus.
    return new Promise((resolve, reject) => {
      let debounce;
      const observer = new MutationObserver(() => {
        if (!debounce) debounce = setTimeout(() => check(false), 80);
      });
      const deadline = setTimeout(() => check(true), 4000);
      function stop() {
        clearTimeout(deadline);
        clearTimeout(debounce);
        observer.disconnect();
      }
      function check(final) {
        debounce = 0;
        if (location.pathname !== pathname) {
          stop();
          reject(Error("moved"));
          return;
        }
        try {
          const next = R.capture();
          if (final || next.messages.length) {
            stop();
            resolve(next);
          }
        } catch (error) {
          stop();
          reject(error);
        }
      }
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: [
          "data-message-role",
          "data-message-author-role",
          "data-chatgpt-search-unit-key",
          "data-content-search-unit-key",
          "hidden",
          "aria-hidden",
        ],
      });
    });
  }
  async function prepare(req) {
    refreshRoute();
    if (req.path !== location.pathname) throw Error("moved");
    if (req.expand) {
      R.expandSummaries();
      await sleep(220);
    }
    let data;
    if (
      req.initial &&
      !req.full &&
      !req.expand &&
      prime?.path === req.path &&
      performance.now() - prime.at < 15000
    )
      data = prime.data;
    prime = null;
    clearTimeout(primeTimer);
    if (!data && (!req.full || !R.turns().length)) data = await captureWhenReady(req.path);
    if (req.full) data = await readAll(req.expand);
    if (req.path !== location.pathname) throw Error("moved");
    data.selection = { preset: prefs.preset, overrides: Array.from(overrides) };
    data.partial ||= gap(data.messages);
    const value = JSON.stringify(data),
      token = crypto.randomUUID();
    transfers.set(token, value);
    setTimeout(() => transfers.delete(token), 180000);
    return { token, length: value.length };
  }
  const studio = chrome.runtime.getURL("studio.html");
  chrome.runtime.onMessage.addListener((req, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (req.type === "tf.prime") {
      refreshRoute();
      clearTimeout(primeTimer);
      prime = null;
      if (req.path === location.pathname) {
        const data = R.capture();
        if (data.messages.length) {
          prime = { path, at: performance.now(), data };
          primeTimer = setTimeout(() => {
            prime = null;
          }, 15000);
        }
      }
      reply(true);
      return;
    }
    if (req.type === "tf.ping") {
      reply(true);
      return;
    }
    if (!sender.url || sender.url.split(/[?#]/)[0] !== studio) return;
    if (req.type === "tf.capture") {
      prepare(req).then(
        (x) => reply(x),
        (e) => reply({ error: e.message }),
      );
      return true;
    }
    if (req.type === "tf.chunk") {
      const text = transfers.get(req.token);
      reply(
        text === undefined
          ? { error: "expired" }
          : { value: text.slice(req.offset, req.offset + 524288) },
      );
      return;
    }
    if (req.type === "tf.release") {
      transfers.delete(req.token);
      reply(true);
    }
  });
  chrome.storage.sync.get(Object.keys(prefs)).then((values) => {
    Object.assign(prefs, values);
    update();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    for (const [k, c] of Object.entries(changes)) if (k in prefs) prefs[k] = c.newValue;
    update();
  });
  new MutationObserver((records) => {
    if (records.some((r) => !(r.target instanceof Element && r.target.closest("[data-threadfolio-ui]"))))
      schedule();
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("popstate", () => {
    refreshRoute();
    update();
  });
})();
