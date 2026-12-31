// Names the server and the web share (the browser imports no server code). The ERP base's name is a setting
// (SHEETS_ERP_BASE_NAME, see settings.ts); /me tells the page which name is in force.
export const DEFAULT_ERP_BASE_NAME = "Kho, giá, nhà cung cấp (ERP)";
/** The demo base: made-up lists of a made-up shop, seeded on request. */
export const DEMO_BASE_NAME = "Cửa hàng mẫu";
/** The demo base's name in English, for a screen that asks for English (`?lang=en`). */
export const DEMO_BASE_NAME_EN = "Sample shop";
/** The demo base's name in force: the one SHEETS_DEMO_BASE_NAME sets, else the default in the screen's language. */
export const demoBaseNameFor = (configured: string, lang: "vi" | "en") =>
  configured !== DEMO_BASE_NAME ? configured : lang === "en" ? DEMO_BASE_NAME_EN : DEMO_BASE_NAME;
/** What the server names for a person when it makes a table, in the screen's language (RequestActor.lang). */
export const DEFAULT_VIEW_NAME = { vi: "Dạng lưới", en: "Grid view" } as const;
export const DEFAULT_LABEL_FIELD = { vi: "Tên", en: "Name" } as const;

/** The ISO 4217 code a currency column and the ERP base use when nothing names one (the SHEETS_CURRENCY setting changes the ERP base's). */
export const DEFAULT_CURRENCY = "USD";
