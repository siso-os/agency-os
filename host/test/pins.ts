// Each block pins a sibling block at that sibling's own version: its package.json and its entry in package-lock.json.
// v0.1.24's first release run stopped at `npm ci` because chat and sheets still pinned ui 0.2.0 after ui went to 0.2.1
// (#939); a local `npm ci` and the changed-only CI run both passed with it. pins.test.ts runs this on the tree;
// `node host/test/pins.ts <package dir>` runs it on any copy of packages/siso-blocks (an older commit's, say).
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const KINDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"] as const;
type Pkg = { name?: string; version?: string; workspaces?: string[] } & Partial<Record<(typeof KINDS)[number], Record<string, string>>>;
const read = (path: string): Pkg | null => (existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Pkg) : null);

/** Every pin of a sibling at another version than the sibling's own, as "<where>: <name> <pin>, but <sibling> is <version>". */
export function pinProblems(root: string): string[] {
  const top = read(join(root, "package.json"));
  const lock = (read(join(root, "package-lock.json")) as { packages?: Record<string, Pkg> } | null)?.packages ?? {};
  const workspaces = (top?.workspaces ?? []).filter((w) => existsSync(join(root, w, "package.json")));
  const own = new Map<string, { dir: string; version: string }>();
  for (const w of workspaces) {
    const p = read(join(root, w, "package.json"))!;
    if (p.name && p.version) own.set(p.name, { dir: w, version: p.version });
  }
  const problems: string[] = [];
  for (const w of workspaces) {
    const sources: Array<[string, Pkg | undefined]> = [[`${w}/package.json`, read(join(root, w, "package.json"))!], [`package-lock.json packages["${w}"]`, lock[w]]];
    for (const [where, p] of sources) {
      if (!p) continue;
      for (const kind of KINDS) {
        for (const [name, pin] of Object.entries(p[kind] ?? {})) {
          const sibling = own.get(name);
          if (sibling && pin !== sibling.version) problems.push(`${where} ${kind}: ${name} ${pin}, but ${sibling.dir}/package.json is ${sibling.version}`);
        }
      }
    }
  }
  return problems;
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) {
  const root = process.argv[2] ?? join(fileURLToPath(new URL(".", import.meta.url)), "../..");
  const problems = pinProblems(root);
  for (const p of problems) console.log(p);
  console.log(problems.length ? `FAIL pins: ${problems.length} pin(s) at another version than the sibling's own` : "PASS pins: every sibling pinned at its own version");
  process.exit(problems.length ? 1 : 0);
}
