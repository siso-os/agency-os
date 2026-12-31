// A block's tests leave nothing outside the block: every relative path written in a block's test files that climbs out
// of that block and names no file the tree holds can only be a place to write (Atlas 0.1.2 wrote blocks/node_modules/;
// fixed in #938). Ported from the base batch builder's scan (a Python script in laptop-bridge specs/).
// In a git checkout the tree is `git ls-files` (with the files the release copies in); in a release folder (no git) it
// is the files on disk, and a path that leaves the release folder is not judged there (the monorepo run judges it).
// A partner's copy (RELEASE.json at the root, the marker vendor.mjs writes) holds only the blocks it pins: a path to a
// file the release lists is a read the monorepo run already judged, and a path out of the copy is judged there too
// (a partner, 16 Nov 2026: a tree pinned to eight blocks failed on the monorepo's packages/ui/bin and on people's files).
// scratch-paths.test.ts runs it on the tree; `node host/test/scratch-paths.ts <package dir>` on any copy.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, normalize, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// bin/release.mjs KIT_FILES and ATLAS_FILES: the files the release copies in are the release's too.
// From the repository's path to the place in this package.
const COPIED: Record<string, string> = {
  "packages/ui/kit": "ui-kit",
  "packages/ui/bin/pagecheck.js": "ui-kit/bin/pagecheck.js",
  "apps/projects/docs/partner-build-standard.md": "atlas/docs/partner-build-standard.md",
};
const LITERAL = /["'`]((?:\.\.\/)+[^"'`$]*)["'`]/g;

function git(dir: string, args: string[]): string | null {
  try {
    return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 256 * 1024 * 1024 });
  } catch {
    return null;
  }
}

function walk(dir: string, base = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules" || e.name === ".git") return [];
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [relative(base, p).split(sep).join("/")];
  });
}

/** Every "<file>:<line>: <literal> -> <where it lands>" in the blocks' tests that climbs out of its block to no tracked file. */
export function scratchPaths(root: string): string[] {
  const topRaw = git(root, ["rev-parse", "--show-toplevel"])?.trim();
  // Paths are kept relative to `top` (the repository, or the release folder without git). git names the top by its real
  // path, so `root` is taken by its real path too: through a link (a Mac's /var is /private/var) the two never meet.
  const real = realpathSync(root);
  const top = topRaw || real;
  const pkg = relative(top, real).split(sep).join("/");
  const tracked = new Set<string>();
  if (topRaw) {
    for (const t of git(top, ["ls-files"])!.split("\n").filter(Boolean)) {
      tracked.add(t);
      for (const [src, dst] of Object.entries(COPIED)) if (t === src || t.startsWith(`${src}/`)) tracked.add((pkg ? `${pkg}/` : "") + dst + t.slice(src.length));
    }
  } else {
    for (const f of walk(root)) tracked.add(f);
  }
  // A copy of a release: every file it lists is held, wherever the copy sits in the partner's repo.
  let listed: string[] = [];
  try {
    listed = Object.keys((JSON.parse(readFileSync(join(root, "RELEASE.json"), "utf8")) as { files?: Record<string, string> }).files ?? {});
  } catch {
    // no marker: the monorepo or a release being built
  }
  const copy = listed.length > 0;
  for (const f of listed) tracked.add(pkg ? `${pkg}/${f}` : f);
  // The release folder itself is held too ("../.." from a block's test is the package root, as in the monorepo).
  const dirs = new Set<string>(topRaw && !copy ? [] : [pkg || "."]);
  for (const t of tracked) for (let d = dirname(t); d !== "." && d !== "/" && !dirs.has(d); d = dirname(d)) dirs.add(d);
  const held = (full: string) => !full.split("/").includes("node_modules") && (tracked.has(full) || dirs.has(full));
  const inPkg = (p: string) => (pkg ? `${pkg}/${p}` : p);
  const tests = [...tracked].filter((t) => (pkg ? t.startsWith(`${pkg}/`) : true)).map((t) => (pkg ? t.slice(pkg.length + 1) : t)).filter((f) => /^[^/]+\/test\//.test(f)).sort();
  const hits: string[] = [];
  for (const f of tests) {
    const block = f.split("/")[0]!;
    let text: string;
    try {
      text = readFileSync(join(root, f), "utf8");
    } catch {
      continue;
    }
    if (text.includes("\u0000")) continue;
    text.split("\n").forEach((line, i) => {
      for (const m of line.matchAll(LITERAL)) {
        const rel = m[1]!;
        const p = normalize(join(dirname(f), rel)).split(sep).join("/").replace(/\/$/, "");
        if (p === block || p.startsWith(`${block}/`)) continue; // stays in its block
        if (p.startsWith("..") && (!topRaw || copy)) continue; // leaves the release folder or copy: judged in the monorepo
        const full = normalize(inPkg(p)).split(sep).join("/").replace(/\/$/, "");
        if (held(full)) continue; // a read of a file or folder the tree holds
        hits.push(`${f}:${i + 1}: ${rel} -> ${full}`);
      }
    });
  }
  return hits;
}

if (process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1])) {
  const root = process.argv[2] ?? join(fileURLToPath(new URL(".", import.meta.url)), "../..");
  const hits = scratchPaths(root);
  for (const h of hits) console.log(h);
  console.log(hits.length ? `FAIL scratch-paths: ${hits.length} path(s) in the blocks' tests climb out of their block to no tracked file` : "PASS scratch-paths: every path in the blocks' tests stays in its block or names a tracked file");
  process.exit(hits.length ? 1 : 0);
}
