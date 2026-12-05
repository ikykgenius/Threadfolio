// Palette order is shared by the studio swatches and each exported document.
export const themes = {
  light: {
    name: "Light",
    colors: ["#ffffff", "#19251f", "#526158", "#22664d", "#edf4ee", "#d8e2da"],
    title: "serif",
  },
  dark: {
    name: "Dark",
    colors: ["#19221f", "#ecf1e9", "#b2c4ba", "#a2d8b6", "#29382f", "#46584e"],
    dark: true,
    title: "serif",
  },
  parchment: {
    name: "Parchment",
    colors: ["#fff6e4", "#3f2b21", "#715f4d", "#91452b", "#f6e7c9", "#dbc9a8"],
    title: "serif",
  },
  blueprint: {
    name: "Blueprint",
    colors: ["#edf5ff", "#102f4b", "#42607c", "#1557a3", "#daebfc", "#b8cfe7"],
    title: "mono",
  },
  sakura: {
    name: "Sakura",
    colors: ["#fff5f7", "#3e2532", "#765363", "#98395c", "#f8e3ea", "#e6c9d3"],
    title: "serif",
  },
  tidal: {
    name: "Tidal",
    colors: ["#effaf8", "#143b3c", "#406569", "#086970", "#d8efec", "#b6d8d5"],
    title: "sans",
  },
  midnight: {
    name: "Midnight",
    colors: ["#121a30", "#ebefff", "#bbc5e4", "#b1bfff", "#222e4f", "#3d4b75"],
    dark: true,
    title: "sans",
  },
  graphite: {
    name: "Graphite",
    colors: ["#1e1f23", "#f1f1ed", "#c4c4bc", "#f5cd78", "#303137", "#53545b"],
    dark: true,
    title: "mono",
  },
};
export function themeFor(key) {
  return Object.hasOwn(themes, key) ? themes[key] : themes.light;
}
export function stylePaper(paper, key) {
  const theme = themeFor(key);
  const [bg, ink, muted, accent, soft, rule] = theme.colors;
  const values = {
    "--paper": bg,
    "--ink": ink,
    "--muted": muted,
    "--accent": accent,
    "--soft": soft,
    "--rule": rule,
    "--code": soft,
    "--title-face": {
      serif: 'Georgia, "Noto Serif", serif',
      sans: "Arial, sans-serif",
      mono: "Consolas, monospace",
    }[theme.title],
  };
  for (const [k, v] of Object.entries(values)) paper.style.setProperty(k, v);
  paper.classList.toggle("dark", Boolean(theme.dark));
}
