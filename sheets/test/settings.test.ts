// The block's host words are settings: options win over the environment, the defaults are neutral, and a bad value
// stops the block mounting with the setting's name.
import { describe, expect, test } from "vitest";
import { DEFAULT_SETTINGS, sheetsSettings } from "../src/settings.ts";
import { ADMIN, bench, fakeErp } from "./helpers.ts";

describe("sheetsSettings", () => {
  test("the defaults are neutral", () => {
    expect(sheetsSettings({}, {})).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({ lookupKind: "product", demoBaseName: "Cửa hàng mẫu", erp: { kinds: ["stock", "price_list", "suppliers"], baseName: "Kho, giá, nhà cung cấp (ERP)", currency: "USD" } });
    expect(sheetsSettings({}, { SHEETS_CURRENCY: "VND" }).erp.currency).toBe("VND"); // a host in Vietnam says so
    expect(sheetsSettings({ erp: { currency: "VND" } }, {}).erp.currency).toBe("VND");
  });

  test("the environment sets each one; an option wins over it; blank env values fall back to the default", () => {
    const env = { SHEETS_LOOKUP_KIND: "item", SHEETS_ERP_KINDS: " stock , suppliers ,", SHEETS_ERP_BASE_NAME: " Kho ", SHEETS_CURRENCY: "USD", SHEETS_DEMO_BASE_NAME: " Mẫu cũ " };
    expect(sheetsSettings({}, env)).toEqual({ lookupKind: "item", demoBaseName: "Mẫu cũ", erp: { kinds: ["stock", "suppliers"], baseName: "Kho", currency: "USD" } });
    expect(sheetsSettings({ lookupKind: "sku", demoBaseName: "Demo", erp: { currency: "EUR" } }, env)).toEqual({ lookupKind: "sku", demoBaseName: "Demo", erp: { kinds: ["stock", "suppliers"], baseName: "Kho", currency: "EUR" } });
    expect(sheetsSettings({}, { SHEETS_LOOKUP_KIND: " ", SHEETS_ERP_KINDS: ",", SHEETS_CURRENCY: "", SHEETS_DEMO_BASE_NAME: "  " })).toEqual(DEFAULT_SETTINGS);
  });

  test("a bad value is refused with its name", () => {
    expect(() => sheetsSettings({}, { SHEETS_LOOKUP_KIND: "Bad Kind" })).toThrow(/SHEETS_SETTINGS: lookup kind/);
    expect(() => sheetsSettings({}, { SHEETS_ERP_KINDS: "stock,DROP TABLE" })).toThrow(/SHEETS_SETTINGS: ERP kind/);
    expect(() => sheetsSettings({ erp: { kinds: [] } }, {})).toThrow(/at least one kind/);
    expect(() => sheetsSettings({}, { SHEETS_ERP_KINDS: "stock,stock" })).toThrow(/listed twice/);
    expect(() => sheetsSettings({}, { SHEETS_CURRENCY: "dong" })).toThrow(/SHEETS_SETTINGS: currency/);
    expect(() => sheetsSettings({ erp: { baseName: "x".repeat(121) } }, {})).toThrow(/base name/);
    expect(() => sheetsSettings({ demoBaseName: "x".repeat(121) }, {})).toThrow(/demo base name/);
  });
});

describe("on a host", () => {
  test("a lookup kind from the environment: new ERP record fields read it, and /me says so", async () => {
    const b = await bench({ lookup: fakeErp({ "IT-1": "Món một" }, "item"), block: { env: { SHEETS_LOOKUP_KIND: "item" } } });
    try {
      const api = b.as(ADMIN);
      expect(b.block.settings?.lookupKind).toBe("item");
      expect((await api.data(api.get("/me"))).lookupKind).toBe("item");
      const t = await api.data(api.post("/tables", { labelSingular: "Món", labelPlural: "Món" }));
      const f = await api.data(api.post(`/tables/${t.id}/columns`, { label: "Món", type: "erpRecord" }));
      expect(f.config).toEqual({ erpKind: "item" });
      const r = await api.data(api.post(`/tables/${t.id}/records`, { values: { [f.key]: ["IT-1"] } }));
      expect(r[f.key]).toEqual([{ id: "IT-1", label: "Món một", found: true }]);
    } finally {
      await b.close();
    }
  });

  test("a demo base name from the environment: the demo is made under it once, and an existing base of that name is the demo", async () => {
    const b = await bench({ block: { env: { SHEETS_DEMO_BASE_NAME: "Mẫu cũ" } } });
    try {
      const api = b.as(ADMIN);
      expect((await api.data(api.get("/me"))).demoBaseName).toBe("Mẫu cũ");
      const first = await api.data(api.post("/demo"));
      expect(first.name).toBe("Mẫu cũ");
      expect((await api.data(api.post("/demo"))).id).toBe(first.id);
      const bases = await api.data(api.get("/bases"));
      expect(bases.filter((x: { name: string }) => x.name === "Mẫu cũ")).toHaveLength(1);
    } finally {
      await b.close();
    }
  });

  test("a bad setting stops the mount", async () => {
    await expect(bench({ block: { env: { SHEETS_CURRENCY: "đồng" } } })).rejects.toThrow(/SHEETS_SETTINGS/);
  });
});
