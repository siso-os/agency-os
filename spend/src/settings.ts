// The block's host words, as settings. An option passed to createSpendBlock wins over the environment; the defaults
// are neutral (any client, UTC, the ECB reference rate through Frankfurter). A bad value stops the host at mount with
// the setting's name, never at the first request.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type SpendSettings = {
  /** The client values a cost may name, besides blank. Empty = any value. Env SPEND_CLIENTS (comma-separated). */
  clients: string[];
  /** The FX source, a URL template with {date} (YYYY-MM-DD) and {currency} (ISO 4217), or null when off. Env SPEND_FX_URL ("off" turns it off). */
  fxUrl: string | null;
  /** The IANA time zone that decides what "today" and a log line's day are. Env SPEND_TIME_ZONE. */
  timeZone: string;
  /** The name at the top of the page's side nav. Env SPEND_HOST_NAME. */
  hostName: string;
  /** Where a visitor without a session is sent (with ?next=). Env SPEND_SIGN_IN_PATH. */
  signInPath: string;
  /** The host's home, the nav's first row. Env SPEND_HOME_PATH. */
  homePath: string;
  /** The folder holding the kit's siso.css and siso.js. Env SPEND_KIT_DIR. */
  kitDir: string;
};

export type SpendSettingsInput = Partial<SpendSettings>;

/** The ECB reference rate, through Frankfurter's v2 API (free, no key), pinned to the ECB as the only provider. */
export const DEFAULT_FX_URL = "https://api.frankfurter.dev/v2/rates?date={date}&base={currency}&quotes=GBP&providers=ECB";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** The kit beside this block: ../ui-kit in a release tree, ../../ui/kit in the monorepo. */
export function defaultKitDir(): string {
  const candidates = [here("../../ui-kit"), here("../../../ui/kit")];
  return candidates.find((dir) => existsSync(dir + "/siso.css")) ?? candidates[0]!;
}

type Env = Record<string, string | undefined>;

/** A value as an env file may hold it: trimmed, with one pair of surrounding quotes taken off. */
function unquote(value: string | undefined): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  const m = /^(["'])(.*)\1$/s.exec(text);
  return (m ? m[2]!.trim() : text) || undefined;
}

/** The settings in force: options, then the environment, then the defaults. Throws SPEND_SETTINGS on a bad value. */
export function spendSettings(input: SpendSettingsInput = {}, env: Env = process.env): SpendSettings {
  const text = (name: string) => unquote(env[name]);
  const fail = (what: string): never => {
    throw new Error(`SPEND_SETTINGS: ${what}`);
  };
  const clients = (input.clients ?? (text("SPEND_CLIENTS")?.split(",") ?? []))
    .map((c) => c.trim().normalize("NFC"))
    .filter(Boolean);
  const rawFx = input.fxUrl === undefined ? text("SPEND_FX_URL") ?? DEFAULT_FX_URL : input.fxUrl;
  const fxUrl = rawFx === null || rawFx.toLowerCase() === "off" ? null : rawFx;
  const settings: SpendSettings = {
    clients,
    fxUrl,
    timeZone: input.timeZone ?? text("SPEND_TIME_ZONE") ?? "UTC",
    hostName: (input.hostName ?? text("SPEND_HOST_NAME") ?? "Agency OS").trim(),
    signInPath: input.signInPath ?? text("SPEND_SIGN_IN_PATH") ?? "/sign-in",
    homePath: input.homePath ?? text("SPEND_HOME_PATH") ?? "/",
    kitDir: input.kitDir ?? text("SPEND_KIT_DIR") ?? defaultKitDir(),
  };
  for (const c of settings.clients) if (c.length > 60) fail(`client "${c.slice(0, 20)}…" is longer than 60 characters`);
  if (new Set(settings.clients.map((c) => c.toLowerCase())).size !== settings.clients.length) fail("a client is listed twice");
  if (settings.fxUrl !== null) {
    let url: URL | null = null;
    try {
      url = new URL(settings.fxUrl.replace("{date}", "2000-01-01").replace("{currency}", "USD"));
    } catch {
      fail("SPEND_FX_URL is not a URL");
    }
    if (!/^https?:$/.test(url!.protocol)) fail("SPEND_FX_URL must be http or https");
    if (!settings.fxUrl.includes("{date}") || !settings.fxUrl.includes("{currency}")) fail("SPEND_FX_URL needs {date} and {currency}");
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: settings.timeZone });
  } catch {
    fail(`time zone "${settings.timeZone}" is not an IANA zone`);
  }
  if (settings.hostName.length < 1 || settings.hostName.length > 60) fail("the host name must be 1 to 60 characters");
  for (const [name, path] of [["sign-in path", settings.signInPath], ["home path", settings.homePath]] as const)
    if (!path.startsWith("/") || path.startsWith("//")) fail(`the ${name} must start with one /`);
  return settings;
}

/** The client a row names, as the list spells it, or an error. Blank is always allowed. */
export function checkClient(settings: Pick<SpendSettings, "clients">, value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const text = typeof value === "string" ? value.trim().normalize("NFC") : value === undefined || value === null ? "" : String(value);
  if (!text) return { ok: true, value: "" };
  if (!settings.clients.length) return text.length > 60 ? { ok: false, error: "client is longer than 60 characters" } : { ok: true, value: text };
  const found = settings.clients.find((c) => c.toLowerCase() === text.toLowerCase());
  return found ? { ok: true, value: found } : { ok: false, error: `client must be blank or one of: ${settings.clients.join(", ")}` };
}
