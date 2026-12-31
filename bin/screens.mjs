#!/usr/bin/env node
// Build each block's screen into <block>/dist, for a host to serve at /b/<id> (host/src/screen.ts: mountScreen).
//   node bin/screens.mjs [--out <dir>] [--jobs <n>] [block ...]     (default: every block with web/screen.tsx, into <block>/dist)
// One Vite build per block: host/web/screen.tsx boots the block's web/screen.tsx (its default export, a BlockScreen)
// in a page whose assets live under /b/<id>/assets/, styled by host/web/screen.css (Tailwind over the kit's tokens).
// The page carries <script type="application/json" id="block-host">null</script>: a host writes what the screen
// should know there (its name, sign-in page, language and places). bin/release.mjs runs this on the staged tree, so
// every release ships the built screens and RELEASE.json lists each file. Prints one line per block, then PASS or FAIL.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const PKG = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Every block (a folder with block.json) that has a screen: a web/screen.tsx whose default export is its BlockScreen. */
export const SCREEN_BLOCKS = readdirSync(PKG).filter((d) => existsSync(join(PKG, d, "block.json")) && existsSync(join(PKG, d, "web", "screen.tsx"))).sort();

/** Resolve bounded build concurrency from CLI `--jobs`, `SCREEN_BUILD_JOBS`, or `min(4, availableParallelism())`. */
export function resolveBuildJobs({ jobsArg, env = process.env, count = SCREEN_BLOCKS.length } = {}) {
  const raw = jobsArg ?? env.SCREEN_BUILD_JOBS;
  if (raw !== undefined && String(raw).trim() !== "") {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1) throw new Error(`invalid screen build jobs "${raw}" (must be a positive integer)`);
    return Math.max(1, Math.min(n, Math.max(1, count)));
  }
  const auto = Math.min(4, Math.max(1, availableParallelism()));
  return Math.max(1, Math.min(auto, Math.max(1, count)));
}

async function runPool(items, concurrency, fn) {
  const out = new Array(items.length);
  let next = 0;
  let failed = false;
  const workers = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (!failed && next < items.length) {
        const i = next++;
        try {
          out[i] = await fn(items[i], i);
        } catch (err) {
          failed = true;
          throw err;
        }
      }
    }),
  );
  return out;
}

/** Build the requested block screens with bounded parallelism and fail-closed verification. */
export async function buildScreens({ blocks = SCREEN_BLOCKS, out = null, jobs, env = process.env } = {}) {
  if (!blocks.length) throw new Error("zero screen blocks selected");
  for (const b of blocks) if (!SCREEN_BLOCKS.includes(b)) throw new Error(`${b} has no web/screen.tsx`);
  const concurrency = resolveBuildJobs({ jobsArg: jobs, env, count: blocks.length });
  const { build } = await import("vite");
  const tailwind = (await import("@tailwindcss/vite")).default;
  const work = mkdtempSync(join(tmpdir(), "blocks-screens-"));
  try {
    const built = await runPool(blocks, concurrency, async (id) => {
      const dest = out ? join(out, id) : join(PKG, id, "dist");
      // The page and its entry live in isolated per-block scratch, outside the release; every import is by path into this package.
      const root = join(work, id);
      mkdirSync(root, { recursive: true });
      const rel = (p) => JSON.stringify(join(PKG, p));
      writeFileSync(join(root, "main.ts"), [
        `import { bootScreen } from ${rel("host/web/screen.tsx")};`,
        `import screen from ${rel(`${id}/web/screen.tsx`)};`,
        `import ${rel("host/web/screen.css")};`,
        `if (screen.id !== ${JSON.stringify(id)}) throw new Error("${id}/web/screen.tsx is the screen of " + screen.id);`,
        "bootScreen(screen);",
        "",
      ].join("\n"));
      writeFileSync(join(root, "index.html"), `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="block-screen" content="${id}">
<title>${id}</title>
<script type="application/json" id="block-host">null</script>
</head>
<body>
<div id="root"></div>
<script type="module" src="./main.ts"></script>
</body>
</html>
`);
      rmSync(dest, { recursive: true, force: true });
      await build({
        root,
        base: `/b/${id}/`,
        configFile: false,
        logLevel: "error",
        plugins: [tailwind()],
        oxc: { jsx: { runtime: "automatic", importSource: "react" } },
        define: { "process.env.NODE_ENV": JSON.stringify("production") },
        build: { outDir: dest, emptyOutDir: true, assetsDir: "assets", sourcemap: false, reportCompressedSize: false, chunkSizeWarningLimit: 4096 },
      });
      const files = readdirSync(dest, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dest, join(e.parentPath, e.name))).sort();
      const html = readFileSync(join(dest, "index.html"), "utf8");
      if (!html.includes('<script type="application/json" id="block-host">null</script>')) throw new Error(`${id}: the built page lost the block-host script`);
      if (!files.some((f) => f.endsWith(".js")) || !files.some((f) => f.endsWith(".css"))) throw new Error(`${id}: the build made no script or no stylesheet (${files.join(", ")})`);
      return { id, dest, files };
    });
    return { blocks, jobs: concurrency, built };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function fail(msg) {
  console.error(`FAIL screens: ${msg}`);
  process.exit(1);
}

async function main(argv = process.argv.slice(2)) {
  let out = null;
  let jobsArg;
  const named = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") {
      out = argv[++i];
      if (!out) fail("--out requires a directory");
    } else if (a.startsWith("--out=")) {
      out = a.slice("--out=".length);
      if (!out) fail("--out requires a directory");
    } else if (a === "--jobs") {
      jobsArg = argv[++i];
      if (!jobsArg) fail("--jobs requires a positive integer");
    } else if (a.startsWith("--jobs=")) {
      jobsArg = a.slice("--jobs=".length);
      if (!jobsArg) fail("--jobs requires a positive integer");
    } else if (a.startsWith("--")) {
      fail(`unknown option ${a}`);
    } else {
      named.push(a);
    }
  }
  const blocks = named.length ? named : SCREEN_BLOCKS;
  try {
    const { built } = await buildScreens({ blocks, out, jobs: jobsArg });
    for (const { id, dest, files } of built) {
      console.log(`screen ${id}: ${files.length} files in ${dest.startsWith(PKG) ? relative(PKG, dest) : dest}`);
    }
    console.log(`PASS screens: ${blocks.join(", ")}`);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  await main();
}
