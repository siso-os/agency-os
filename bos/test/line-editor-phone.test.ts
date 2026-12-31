// bos/src/docs/docs.css, the line editor at 600 px and under. Seen in a real browser at 390 px:
// an editable line is name, qty, price, discount, total, remove. The grid is two halves plus a 44 px column for the
// remove button, so the discount fell into the 44 px column and the kit's money input shrank its amount to fit
// (18x9 px). The price and the total now span the last two columns. jsdom cannot lay out a grid, so this holds the
// rule and the markup order it relies on; the sizes are checked in a real browser (docs/BANK.md, /bank?c=line-editor).
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.join(HERE, "../src/docs/docs.css"), "utf8");
const tsx = readFileSync(path.join(HERE, "../src/docs/line-editor.tsx"), "utf8");
const phone = css.slice(css.indexOf("@container (max-width: 600px)"));

describe("the line editor on a phone", () => {
  it("three columns: two halves and 44 px for the remove button", () => {
    expect(phone).toContain(".bos-line { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 44px;");
    expect(phone).toContain(".bos-line .bos-line-remove { grid-column: 3; grid-row: 1;");
  });

  it("the price and the total span the last two columns of an editable line", () => {
    expect(phone).toMatch(/\.bos-lines:not\(\[data-readonly\]\) \.bos-line > \.bos-line-cell:nth-child\(3\),\s*\.bos-lines:not\(\[data-readonly\]\) \.bos-line > \.bos-line-total \{ grid-column: 2 \/ 4; \}/);
  });

  it("the markup order the rule counts on: name, qty, price, discount, total", () => {
    const order = ["bos-line-name", "lines.qtyOf", "lines.priceOf", "lines.discountOf", "bos-line-total"].map((s) => tsx.indexOf(s));
    expect(order.every((n) => n > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
