// The block's host words, as settings, the way the spend block reads them: an option passed to createAtlasBlock wins
// over the environment, then the defaults. A bad value stops the host at mount with the setting's name, never at the
// first request. The folder itself may be missing or empty: the page says so.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type AtlasSettings = {
  /** The house's Atlas folder, or null when none is set. Env ATLAS_DIR; default <BOX_ROOT>/atlas when BOX_ROOT is set. */
  dir: string | null;
  /** The folder holding the kit's siso.css and siso.js. Env ATLAS_KIT_DIR. */
  kitDir: string;
  /** The name at the top of the page's side nav. Env ATLAS_HOST_NAME. */
  hostName: string;
  /** The kit's icon beside that name; none for a host that names itself and asks for none. Env ATLAS_MARK. */
  mark: string;
  /** Where a visitor without a session is sent (with ?next=). Env ATLAS_SIGN_IN_PATH. */
  signInPath: string;
  /** The host's home, the nav's first row. Env ATLAS_HOME_PATH. */
  homePath: string;
};

export type AtlasSettingsInput = Partial<AtlasSettings>;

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

/** The settings in force: options, then the environment, then the defaults. Throws ATLAS_SETTINGS on a bad value. */
export function atlasSettings(input: AtlasSettingsInput = {}, env: Env = process.env): AtlasSettings {
  const text = (name: string) => unquote(env[name]);
  const fail = (what: string): never => {
    throw new Error(`ATLAS_SETTINGS: ${what}`);
  };
  const boxRoot = text("BOX_ROOT");
  const rawDir = input.dir !== undefined ? input.dir : text("ATLAS_DIR") ?? (boxRoot ? join(boxRoot, "atlas") : null);
  const hostName = (input.hostName ?? text("ATLAS_HOST_NAME") ?? "Agency OS").trim();
  const settings: AtlasSettings = {
    dir: rawDir === null || rawDir.trim() === "" ? null : resolve(rawDir.trim()),
    kitDir: input.kitDir ?? text("ATLAS_KIT_DIR") ?? defaultKitDir(),
    hostName,
    mark: input.mark ?? text("ATLAS_MARK") ?? "",
    signInPath: input.signInPath ?? text("ATLAS_SIGN_IN_PATH") ?? "/sign-in",
    homePath: input.homePath ?? text("ATLAS_HOME_PATH") ?? "/",
  };
  if (settings.hostName.length < 1 || settings.hostName.length > 60) fail("the host name must be 1 to 60 characters");
  if (!/^[a-z0-9-]*$/.test(settings.mark)) fail("the mark must be the name of one of the kit's icons");
  for (const [name, path] of [["sign-in path", settings.signInPath], ["home path", settings.homePath]] as const)
    if (!path.startsWith("/") || path.startsWith("//")) fail(`the ${name} must start with one /`);
  return settings;
}
