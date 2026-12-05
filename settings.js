export const formats = {
  pdf: ["PDF", "pdf", "application/pdf"],
  html: ["HTML", "html", "text/html"],
  epub: ["EPUB", "epub", "application/epub+zip"],
  md: ["Markdown", "md", "text/markdown"],
  txt: ["Text", "txt", "text/plain"],
  json: ["JSON", "json", "application/json"],
  csv: ["CSV", "csv", "text/csv"],
  png: ["PNG", "png", "image/png"],
};

export const defaults = {
  format: "pdf",
  preset: "all",
  language: "auto",
  prefix: "",
  name: "",
  email: "",
  showButton: true,
  showTitle: true,
  showLink: false,
  branding: false,
  quiet: false,
  copy: false,
  saveAs: false,
  dateType: "exported",
  dateOrder: "ymd",
  clock: "24",
  timestamps: false,
  canvas: true,
  thoughts: true,
  expand: false,
  research: true,
  web: true,
  theme: "light",
  family: "sans",
  scale: 100,
  paper: "A4",
  orientation: "portrait",
  margins: "normal",
  numbers: true,
  icons: true,
  toc: false,
  promptBreak: false,
};
export const papers = {
  A0: [841, 1189],
  A1: [594, 841],
  A2: [420, 594],
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6],
  Tabloid: [279.4, 431.8],
};
export const margins = { narrow: 10, normal: 17, wide: 25 };
const privateFields = ["name", "email"];
export async function preferences() {
  const [sync, local] = await Promise.all([
    chrome.storage.sync.get(Object.keys(defaults).filter((k) => !privateFields.includes(k))),
    chrome.storage.local.get(privateFields),
  ]);
  return { ...defaults, ...sync, ...local };
}
export async function saveSetting(key, value) {
  if (!Object.hasOwn(defaults, key)) return;
  await chrome.storage[privateFields.includes(key) ? "local" : "sync"].set({ [key]: value });
}
export function safeFilename(input) {
  let name = String(input || "")
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  const encoder = new TextEncoder();
  let bytes = 0;
  name =
    Array.from(name)
      .slice(0, 110)
      .filter((ch) => {
        bytes += encoder.encode(ch).length;
        return bytes <= 208;
      })
      .join("")
      .replace(/^[ .]+|[ .]+$/g, "") || "Conversation";
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name)) name = "_" + name;
  return name;
}
export function dateLabel(iso, opts) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  const y = date.getFullYear(),
    m = pad(date.getMonth() + 1),
    d = pad(date.getDate());
  const day = { ymd: [y, m, d], dmy: [d, m, y], mdy: [m, d, y] }[opts.dateOrder].join("/");
  const h = date.getHours(),
    minutes = pad(date.getMinutes());
  if (opts.clock === "hidden") return day;
  return (
    day +
    " " +
    (opts.clock === "12"
      ? (h % 12 || 12) + ":" + minutes + (h < 12 ? " AM" : " PM")
      : pad(h) + ":" + minutes)
  );
}
