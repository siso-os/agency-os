// The UI kit and pagecheck.js are not built here: in the monorepo the blocks read them where they live, in packages/ui,
// and bin/release.mjs copies them into ui-kit/. A sparse checkout of this package alone does not hold them, so the pages'
// and the page check's tests failed on a fresh clone. This puts them on the cone before a test file
// loads. A whole checkout, a release folder and a partner's copy are left as they are.
// It also gives the tests a Postgres 16 of their own when nobody named one: without it a whole run failed at its end, for want of a server.
// When CHROME_SHARED=1 is set, it also starts ONE Playwright Chromium server per Vitest run and exports
// CHROME_WS_ENDPOINT so browser tests connect in ~15ms and disconnect on `.close()` instead of launching a cold Chromium per file.
// When SEE_STATIC=1 (or SEE_STATIC_DIR) is set, it also builds static see.html once and serves it on loopback via SEE_STATIC_URL
// so browser tests skip per-file Vite+Tailwind dev server startup.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync, statfsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// The sibling packages the blocks import by relative path (bos/workspace imports pack-vn-sea and
// labs-frame; platform.json pins a file of online): without them a sparse checkout fails at import, which reads as red tests.
const KIT = ["packages/ui/kit", "packages/ui/bin", "packages/labs-frame", "packages/online", "packages/pack-vn-sea"];
const git = (dir: string, ...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

export default async function setup(): Promise<(() => Promise<void>) | undefined> {
  widenCone();
  const [stopPg, stopChrome, stopSee] = await Promise.all([ownPostgres(), ownChrome(), ownSeeStatic()]);
  if (!stopPg && !stopChrome && !stopSee) return;
  return async () => {
    await stopChrome?.();
    await stopSee?.();
    stopPg?.();
  };
}

/** Opt-in shared Chromium BrowserServer per Vitest run (`CHROME_SHARED=1`). */
async function ownChrome(): Promise<(() => Promise<void>) | undefined> {
  if (process.env.CHROME_WS_ENDPOINT?.trim()) return;
  if (process.env.CHROME_SHARED !== "1") return;
  try {
    const [{ chromium }, pageMod] = await Promise.all([
      import("playwright-core"),
      import(new URL("../../bos/checks/page.mjs", import.meta.url).href),
    ]);
    const executablePath: string = pageMod.findBrowser(process.env);
    let shmFree = 0;
    try {
      const { bavail, bsize } = statfsSync("/dev/shm");
      shmFree = bavail * bsize;
    } catch { /* macOS or no /dev/shm */ }
    const shm = shmFree >= 512 * 2 ** 20
      ? { args: [] as string[], ignoreDefaultArgs: ["--disable-dev-shm-usage"] }
      : { args: ["--disable-dev-shm-usage"] };
    const server = await chromium.launchServer({
      executablePath,
      ...shm,
      args: ["--no-sandbox", "--disable-gpu", pageMod.NO_SPEECH, ...shm.args],
    });
    process.env.CHROME_WS_ENDPOINT = server.wsEndpoint();
    process.env.CHROME_WS_EXECUTABLE = executablePath;
    return async () => {
      delete process.env.CHROME_WS_ENDPOINT;
      delete process.env.CHROME_WS_EXECUTABLE;
      await server.close().catch(() => {});
    };
  } catch (err) {
    console.warn(`kit-setup: shared Chrome server skipped (${String((err as Error)?.message ?? err).split("\n")[0]})`);
    return;
  }
}

/** Opt-in pre-built static see.html server per Vitest run (`SEE_STATIC=1` or `SEE_STATIC_DIR=<dir>`). */
async function ownSeeStatic(): Promise<(() => Promise<void>) | undefined> {
  if (process.env.SEE_STATIC_URL?.trim()) return;
  const presetDir = process.env.SEE_STATIC_DIR?.trim();
  if (process.env.SEE_STATIC !== "1" && !presetDir) return;
  const seeApp = new URL("../../bos/bin/see-app.mjs", import.meta.url);
  if (!existsSync(seeApp)) return;
  let ownedDir = "";
  try {
    const { buildStaticSee, serveStaticSee } = await import(seeApp.href);
    let distDir = presetDir ?? "";
    if (!distDir || !existsSync(join(distDir, "see.html"))) {
      ownedDir = mkdtempSync(join(tmpdir(), "see-static-"));
      distDir = join(ownedDir, "dist");
      await buildStaticSee(distDir);
    }
    const served = await serveStaticSee(distDir);
    process.env.SEE_STATIC_URL = served.url;
    return async () => {
      delete process.env.SEE_STATIC_URL;
      await served.close().catch(() => {});
      if (ownedDir) rmSync(ownedDir, { recursive: true, force: true });
    };
  } catch (err) {
    if (ownedDir) rmSync(ownedDir, { recursive: true, force: true });
    console.warn(`kit-setup: static see.html skipped (${String((err as Error)?.message ?? err).split("\n")[0]})`);
    return;
  }
}

/** A few named files run without one where Postgres 16 is not installed: most need none, and those that do say so. A whole run asks for it, and stops at once when there is no way to get it. */
async function ownPostgres(): Promise<(() => void) | undefined> {
  const runner = join(fileURLToPath(new URL("../..", import.meta.url)), "bin", "ci-run.mjs");
  if (process.env.DATABASE_URL_TEST?.trim() || !existsSync(runner)) return;
  const { findLocalPg16Bin, startThrowawayPg16 } = await import(pathToFileURL(runner).href);
  const named = process.argv.slice(2).some((one) => one !== "run" && !one.startsWith("-"));
  if (named && !findLocalPg16Bin()) return;
  const pg: { url: string; pgBin?: string; stop: () => void } = await startThrowawayPg16();
  process.env.DATABASE_URL_TEST = pg.url;
  // Ahead of a version manager's own: that one may answer with a newer Postgres.
  if (pg.pgBin) Object.assign(process.env, { PG_BIN: pg.pgBin, PATH: [pg.pgBin, dirname(process.execPath), process.env.PATH].join(":") });
  return pg.stop;
}

function widenCone(): void {
  const pkg = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));
  let top: string;
  try {
    top = git(pkg, "rev-parse", "--show-toplevel").trim();
  } catch {
    return; // no git: a release folder, which carries ui-kit/
  }
  if (relative(top, pkg).split(sep)[0] !== "packages") return; // a partner's copy sits elsewhere
  const listed = git(top, "ls-files", "-t", "--", ...KIT);
  const want = KIT.filter((dir) => new RegExp(`^S ${dir}/`, "m").test(listed));
  if (!want.length) return;
  git(top, "sparse-checkout", "add", ...want);
  console.log(`kit-setup: added ${want.join(", ")} to this checkout's sparse cone`);
}
