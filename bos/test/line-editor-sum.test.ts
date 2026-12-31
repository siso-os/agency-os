// @vitest-environment jsdom
// The goods total is said once. A LineEditor's footer sums its lines; a DocTotals below it says the same goods total
// again, so a screen that draws both passes `sum={false}` to the LineEditor.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { type DocLine, LineEditor } from "../src/docs/line-editor.tsx";

const LINES: DocLine[] = [
  { id: "1", sku: "NOI-01", name: "Nồi 24 cm", qty: 2, unit: "cái", price: 450_000, discount: 0 },
  { id: "2", sku: "CHAO-02", name: "Chảo 28 cm", qty: 1, unit: "cái", price: 390_000, discount: 40_000 },
];

function draw(props: Parameters<typeof LineEditor>[0]) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div"), root = createRoot(host);
  act(() => root.render(h(LineEditor, props)));
  return { host, done: () => act(() => root.unmount()) };
}

describe("LineEditor's goods total", () => {
  it("by default the footer sums the lines", () => {
    const { host, done } = draw({ lines: LINES, readOnly: true });
    expect(host.querySelectorAll(".bos-lines-sum")).toHaveLength(1);
    done();
  });

  it("sum={false} read-only: no footer at all", () => {
    const { host, done } = draw({ lines: LINES, readOnly: true, sum: false });
    expect(host.querySelectorAll(".bos-line")).toHaveLength(2);
    expect(host.querySelector(".bos-lines-sum")).toBeNull();
    expect(host.querySelector(".bos-lines-foot")).toBeNull();
    done();
  });

  it("sum={false} editable: the add button stays, the sum goes", () => {
    const { host, done } = draw({ lines: LINES, onChange: () => {}, sum: false });
    expect(host.querySelector(".bos-lines-foot button")).not.toBeNull();
    expect(host.querySelector(".bos-lines-sum")).toBeNull();
    done();
  });
});
