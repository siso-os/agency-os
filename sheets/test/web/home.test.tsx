// The sheets home never shows two filled buttons (the page check's rule 12, one primary action). A manager sees the
// header's "Base mới" filled only once a base exists; while loading and with no bases yet, the empty state's
// "Tạo base mẫu" is the one filled button. Rendered on the server: no database, no DOM.
// Web code: typechecked by tsconfig.web-test.json, left out of the server typecheck (tsconfig.json).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SheetBase } from "../../src/contracts/sheets.ts";
import { Home, type Me } from "../../web/index.tsx";
import { createApi } from "../../web/lib.ts";
import { sheetWords } from "../../web/words.ts";

const manager: Me = {
  id: "u1", name: "Manager", roles: ["manager"], can: { read: true, write: true, manage: true },
  erp: true, erpBase: true, lookupKind: "product", erpBaseName: "ERP", demoBaseName: "Sample", currency: "VND",
};
const base: SheetBase = {
  id: "00000000-0000-4000-8000-000000000001", name: "Stock", color: "blue", initials: "ST", tableCount: 2,
  starred: false, lastOpenedAt: null, createdAt: "2026-11-15T00:00:00.000Z",
};

const render = (bases: SheetBase[] | null) => renderToStaticMarkup(createElement(Home, {
  api: createApi(), me: manager, bases, loadError: null, load: async () => {}, open: () => {},
}));
const buttons = (html: string) => [...html.matchAll(/<button\b[^>]*\bclass="([^"]*)"[^>]*>(.*?)<\/button>/g)]
  .map(([, cls = "", inner = ""]) => ({ classes: cls.split(/\s+/), text: inner.replace(/<[^>]*>/g, "").trim() }));
const filled = (html: string) => buttons(html).filter((b) => b.classes.includes("sb-btn-primary"));

describe("sheets home: one filled button", () => {
  it("while loading, none is filled and Base mới is a plain sb-btn", () => {
    const html = render(null);
    expect(filled(html)).toEqual([]);
    expect(buttons(html).find((b) => b.text === sheetWords("Base mới"))?.classes).toEqual(["sb-btn"]);
  });

  it("with no bases, Tạo base mẫu is the one filled button among the five", () => {
    const html = render([]);
    const all = buttons(html).filter((b) => b.classes.includes("sb-btn"));
    expect(all.map((b) => b.text)).toEqual([
      sheetWords("Bảng ERP"), sheetWords("Nhập dữ liệu"), sheetWords("Base mới"),
      `${sheetWords("Tạo base mẫu")} “${manager.demoBaseName}”`, "Nhập từ Excel / Google Sheets",
    ]);
    expect(filled(html).map((b) => b.text)).toEqual([`${sheetWords("Tạo base mẫu")} “${manager.demoBaseName}”`]);
  });

  it("on a host that holds real data (no demo base name), no sample base is offered and import is the filled button", () => {
    const html = renderToStaticMarkup(createElement(Home, {
      api: createApi(), me: { ...manager, demoBaseName: null }, bases: [], loadError: null, load: async () => {}, open: () => {},
    }));
    expect(html).not.toContain(sheetWords("Tạo base mẫu"));
    expect(filled(html).map((b) => b.text)).toEqual(["Nhập từ Excel / Google Sheets"]);
    const one = renderToStaticMarkup(createElement(Home, {
      api: createApi(), me: { ...manager, demoBaseName: null }, bases: [base], loadError: null, load: async () => {}, open: () => {},
    }));
    expect(one).not.toContain(sheetWords("Tạo base mẫu"));
  });

  it("with one base, Base mới is the one filled button", () => {
    const html = render([base]);
    expect(filled(html).map((b) => b.text)).toEqual([sheetWords("Base mới")]);
    expect(filled(html)[0]?.classes).toEqual(["sb-btn", "sb-btn-primary"]);
  });
});
