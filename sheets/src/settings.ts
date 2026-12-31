// The block's host words, as settings: which host lists the ERP base copies, what that base is called, the currency
// its money columns use, the host lookup kind an ERP record field reads when it names none, and the demo base's name. An option passed to
// createSheetsBlock wins over the environment; the defaults are neutral. The shared copy of the ERP base's name and
// the demo base's name are in names.ts (the web imports that file, never this one).
import { DEFAULT_CURRENCY, DEFAULT_ERP_BASE_NAME, DEMO_BASE_NAME } from "./names.ts";

export type SheetsSettings = {
  /** The BlockHost.lookup kind a new ERP record field reads. Env SHEETS_LOOKUP_KIND. */
  lookupKind: string;
  /** The demo base's name: the demo is made under it, and found by it so it is made once. Env SHEETS_DEMO_BASE_NAME. */
  demoBaseName: string;
  erp: {
    /** The BlockHost.datasets kinds the ERP base copies, in order. Env SHEETS_ERP_KINDS (comma-separated). */
    kinds: string[];
    /** The ERP base's name, set when the base is first made. Env SHEETS_ERP_BASE_NAME. */
    baseName: string;
    /** The ISO 4217 code of the ERP base's currency columns. Env SHEETS_CURRENCY (default USD; a host in Vietnam sets VND). */
    currency: string;
  };
};

export type SheetsSettingsInput = { lookupKind?: string; demoBaseName?: string; erp?: Partial<SheetsSettings["erp"]> };

export const DEFAULT_SETTINGS: SheetsSettings = {
  lookupKind: "product",
  demoBaseName: DEMO_BASE_NAME,
  erp: { kinds: ["stock", "price_list", "suppliers"], baseName: DEFAULT_ERP_BASE_NAME, currency: DEFAULT_CURRENCY },
};

const KIND = /^[a-z][a-z0-9_]{0,31}$/;
const CURRENCY = /^[A-Z]{3}$/;
type Env = Record<string, string | undefined>;

/** The settings in force: options, then the environment, then the defaults. Throws SHEETS_SETTINGS on a bad value. */
export function sheetsSettings(input: SheetsSettingsInput = {}, env: Env = process.env): SheetsSettings {
  const text = (name: string) => env[name]?.trim() || undefined;
  const list = (name: string) => {
    const items = text(name)?.split(",").map((item) => item.trim()).filter(Boolean);
    return items?.length ? items : undefined;
  };
  const settings: SheetsSettings = {
    lookupKind: input.lookupKind ?? text("SHEETS_LOOKUP_KIND") ?? DEFAULT_SETTINGS.lookupKind,
    demoBaseName: (input.demoBaseName ?? text("SHEETS_DEMO_BASE_NAME") ?? DEFAULT_SETTINGS.demoBaseName).trim(),
    erp: {
      kinds: input.erp?.kinds ?? list("SHEETS_ERP_KINDS") ?? DEFAULT_SETTINGS.erp.kinds,
      baseName: (input.erp?.baseName ?? text("SHEETS_ERP_BASE_NAME") ?? DEFAULT_SETTINGS.erp.baseName).trim(),
      currency: input.erp?.currency ?? text("SHEETS_CURRENCY") ?? DEFAULT_SETTINGS.erp.currency,
    },
  };
  const fail = (what: string): never => {
    throw new Error(`SHEETS_SETTINGS: ${what}`);
  };
  if (!KIND.test(settings.lookupKind)) fail(`lookup kind "${settings.lookupKind}" must match ${KIND}`);
  if (!settings.erp.kinds.length) fail("the ERP base needs at least one kind");
  for (const kind of settings.erp.kinds) if (!KIND.test(kind)) fail(`ERP kind "${kind}" must match ${KIND}`);
  if (new Set(settings.erp.kinds).size !== settings.erp.kinds.length) fail("an ERP kind is listed twice");
  if (settings.erp.baseName.length < 1 || settings.erp.baseName.length > 120) fail("the ERP base name must be 1 to 120 characters");
  if (settings.demoBaseName.length < 1 || settings.demoBaseName.length > 120) fail("the demo base name must be 1 to 120 characters");
  if (!CURRENCY.test(settings.erp.currency)) fail(`currency "${settings.erp.currency}" must be a three-letter ISO 4217 code`);
  return settings;
}
