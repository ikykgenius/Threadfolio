const enc = new TextEncoder();
const crcTable = Array.from({ length: 256 }, (_, i) => {
  let value = i;
  for (let k = 0; k < 8; k++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc(bytes) {
  let v = 0xffffffff;
  for (const b of bytes) v = (v >>> 8) ^ crcTable[(v ^ b) & 255];
  return (v ^ 0xffffffff) >>> 0;
}
function header(length, values) {
  const bytes = new Uint8Array(length),
    v = new DataView(bytes.buffer);
  for (const [offset, size, value] of values)
    v[size === 2 ? "setUint16" : "setUint32"](offset, value, true);
  return bytes;
}
export async function zipImages(files) {
  const data = [],
    central = [];
  let offset = 0,
    centralSize = 0;
  for (const { name, blob } of files) {
    const n = enc.encode(name),
      bytes = new Uint8Array(await blob.arrayBuffer()),
      size = bytes.length,
      hash = crc(bytes);
    const h = header(30, [
      [0, 4, 0x04034b50],
      [4, 2, 20],
      [6, 2, 0x800],
      [12, 2, 33],
      [14, 4, hash],
      [18, 4, size],
      [22, 4, size],
      [26, 2, n.length],
    ]);
    data.push(h, n, bytes);
    const dir = header(46, [
      [0, 4, 0x02014b50],
      [4, 2, 20],
      [6, 2, 20],
      [8, 2, 0x800],
      [14, 2, 33],
      [16, 4, hash],
      [20, 4, size],
      [24, 4, size],
      [28, 2, n.length],
      [42, 4, offset],
    ]);
    central.push(dir, n);
    centralSize += dir.length + n.length;
    offset += h.length + n.length + size;
  }
  const end = header(22, [
    [0, 4, 0x06054b50],
    [8, 2, files.length],
    [10, 2, files.length],
    [12, 4, centralSize],
    [16, 4, offset],
  ]);
  return new Blob([...data, ...central, end], { type: "application/zip" });
}
const svgNS = "http://www.w3.org/2000/svg";
let css;
function imageFrom(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(Error("image"));
    img.src = url;
  });
}
export async function mountPaper(doc, width, padding = 0) {
  css ||= await fetch(new URL("./report.css", import.meta.url)).then((r) => {
    if (!r.ok) throw Error("image");
    return r.text();
  });
  const stage = document.createElement("div");
  stage.style.cssText =
    "position:fixed;inset:0 auto auto -100000px;pointer-events:none;visibility:hidden;width:" +
    width +
    "px";
  doc.style.cssText += ";box-sizing:border-box;width:" + width + "px;padding:" + padding + "px;margin:0;";
  stage.append(doc);
  document.body.append(stage);
  try {
    await Promise.all(Array.from(doc.querySelectorAll("img"), (img) => img.decode().catch(() => {})));
    await document.fonts.ready;
    const box = doc.getBoundingClientRect();
    const blocks = Array.from(doc.children, (element) => {
      const r = element.getBoundingClientRect();
      return { element, x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
    });
    return {
      doc,
      width,
      height: Math.max(1, Math.ceil(box.height)),
      bg: getComputedStyle(doc).backgroundColor,
      blocks,
      remove: () => stage.remove(),
    };
  } catch (e) {
    stage.remove();
    throw e;
  }
}
export async function rasterSlice(layout, top, part, mime = "image/png", repeat = null) {
  const { doc, width, bg, blocks } = layout;
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("width", String(width));
  const headerHeight = repeat?.height || 0,
    total = part + headerHeight;
  svg.setAttribute("height", String(total));
  const foreign = document.createElementNS(svgNS, "foreignObject");
  foreign.setAttribute("width", String(width));
  foreign.setAttribute("height", String(total));
  const wrap = document.createElement("div"),
    sheet = document.createElement("style");
  sheet.textContent = css;
  wrap.append(sheet);
  function strip(start, height) {
    const slice = doc.cloneNode(false);
    slice.style.cssText += ";position:relative;padding:0;height:" + height + "px;overflow:hidden;";
    for (const b of blocks) {
      if (b.y + b.h < start || b.y >= start + height) continue;
      const copy = b.element.cloneNode(true);
      copy.style.cssText +=
        ";position:absolute;margin:0;left:" + b.x + "px;top:" + (b.y - start) + "px;width:" + b.w + "px";
      slice.append(copy);
    }
    wrap.append(slice);
  }
  if (repeat) strip(repeat.top, repeat.height);
  strip(top, part);
  foreign.append(wrap);
  svg.append(foreign);
  const url =
    "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  const img = await imageFrom(url),
    canvas = document.createElement("canvas"),
    mul = Math.min(mime === "image/jpeg" ? 2.5 : 1.5, Math.sqrt(16000000 / (width * total)));
  canvas.width = Math.ceil(width * mul);
  canvas.height = Math.ceil(total * mul);
  const context = canvas.getContext("2d");
  context.fillStyle = bg;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(mul, mul);
  context.drawImage(img, 0, 0, width, total);
  const blob = await new Promise((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(Error("image"))), mime, 0.94),
  );
  const pixels = [canvas.width, canvas.height];
  canvas.width = canvas.height = 1;
  return { blob, pixels };
}
export async function imageExport(paper, name) {
  const width = 900;
  const layout = await mountPaper(paper, width, 48);
  try {
    const height = layout.height,
      maxPart = 5400,
      files = [];
    // Choose boundaries between turns when possible, and tile exceptionally tall messages.
    const bounds = Array.from(paper.querySelectorAll(":scope > .turn"), (n) =>
      Math.round(n.getBoundingClientRect().top - paper.getBoundingClientRect().top),
    );
    for (let top = 0; top < height;) {
      const cut = top + maxPart;
      const next =
        height <= cut ? height : bounds.filter((n) => n <= cut && n > top + maxPart / 2).at(-1) || cut;
      const { blob } = await rasterSlice(layout, top, next - top);
      files.push({ name: name + "-" + String(files.length + 1).padStart(3, "0") + ".png", blob });
      top = next;
    }
    if (files.length === 1) return { blob: files[0].blob, filename: name + ".png" };
    return { blob: await zipImages(files), filename: name + "-images.zip" };
  } finally {
    layout.remove();
  }
}
