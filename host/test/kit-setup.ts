// The UI kit and pagecheck.js are not built here: in the monorepo the blocks read them where they live, in packages/ui,
// and bin/release.mjs copies them into ui-kit/. A sparse checkout of this package alone does not hold them, so the pages'
// and the page check's tests failed on a fresh clone. This puts them on the cone before a test file
// loads. A whole checkout, a release folder and a partner's copy are left as they are.
// It also gives the tests a Postgres 16 of their own when nobody named one: without it a whole run failed at its end, for want of a server.
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// The sibling packages the blocks import by relative path (bos/workspace imports pack-vn-sea and
// labs-frame; platform.json pins a file of online): without them a sparse checkout fails at import, which reads as red tests.
const KIT = ["packages/ui/kit", "packages/ui/bin", "packages/labs-frame", "packages/online", "packages/pack-vn-sea"];
const git = (dir: string, ...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

export default async function setup(): Promise<(() => void) | undefined> {
  widenCone();
  return ownPostgres();
}

/** A few named files run without one where Postgres 16 is not installed: most need none, and those that do say so. A whole run asks for it, and stops at once when there is no way to get it. */
async function ownPostgres(): Promise<(() => void) | undefined> {
  const runner = new URL("../../bin/ci-run.mjs", import.meta.url);
  if (process.env.DATABASE_URL_TEST?.trim() || !existsSync(runner)) return;
  const { findLocalPg16Bin, startThrowawayPg16 } = await import(runner.href);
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
