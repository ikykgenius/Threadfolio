// Each preset has its own storage key so other tabs can save independently.
import { defaults, papers, margins } from "./settings.js";
import { themes } from "./themes.js";
const prefix = "threadfolio.layout.";
const values = {
  theme: Object.keys(themes),
  paper: Object.keys(papers),
  orientation: ["portrait", "landscape"],
  margins: Object.keys(margins),
  family: ["sans", "serif", "mono"],
};
const flags = ["numbers", "icons", "toc", "promptBreak"];
export function layoutSettings(source) {
  const layout = {};
  for (const [key, options] of Object.entries(values))
    layout[key] = options.includes(source[key]) ? source[key] : defaults[key];
  layout.scale = Math.min(200, Math.max(20, Number(source.scale) || 100));
  for (const key of flags) layout[key] = typeof source[key] === "boolean" ? source[key] : defaults[key];
  return layout;
}
export async function listLayouts() {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([id, v]) => id.startsWith(prefix) && typeof v?.name === "string" && v.layout)
    .map(([id, v]) => ({ id, name: v.name, layout: layoutSettings(v.layout) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
export async function saveLayout(name, prefs) {
  const trimmed = name.trim().slice(0, 60);
  if (!trimmed) throw Error("Empty name");
  const id = prefix + crypto.randomUUID();
  await chrome.storage.local.set({ [id]: { name: trimmed, layout: layoutSettings(prefs) } });
  return id;
}
export async function deleteLayout(id) {
  if (id.startsWith(prefix)) await chrome.storage.local.remove(id);
}
