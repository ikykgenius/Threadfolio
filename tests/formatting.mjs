// Run with: node tests/formatting.mjs
import assert from "node:assert/strict";
import { stringContent } from "../export.js";
import { defaults } from "../settings.js";
const cell = (text, attributes = {}) => ({ tag: "td", children: [text], ...attributes });
const row = (...children) => ({ tag: "tr", children });
const table = {
  tag: "table",
  children: [
    row(cell("Group"), cell("Member")),
    row(cell("A", { rowspan: 2 }), cell("one")),
    row(cell("two")),
  ],
};
const md = stringContent([table], defaults, true, (k) => k);
assert.match(md, /\|  \| two \|/);
assert.equal(
  stringContent(["x", { tag: "sup", children: ["n−1"] }], defaults, false, (k) => k),
  "x^(n−1)",
);
assert.equal(
  stringContent(["R", { tag: "sub", children: ["1"] }], defaults, true, (k) => k),
  "R<sub>1</sub>",
);
console.log("PASS: merged cell alignment, exponent and index serialization.");
