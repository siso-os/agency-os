#!/usr/bin/env node
// Builds a house's Atlas as a static site, from the same page code a box draws: for a house with no box yet, served
// behind its own login. No sign-in parts in the shell, and no clock on the page: days are written as dates.
//
//   node atlas/scripts/build.mjs --dir <folder> --out <dir> [--base <path>] [--today YYYY-MM-DD]
//
// Writes <out>/index.html, <out>/run/index.html (the newest day with a record), <out>/run/<day>/index.html for every
// day from the first with a record or tokens up to today (at most 366), and <out>/assets/ (the kit's kit.css and
// kit.js, and atlas.css). Tokens come from the folder's usage.json. Files already in <out> with other names are kept.
// Prints one line: pages written, rows drawn, rows left out. Exit 0 built, 1 the folder could not be read, 2 usage.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const USAGE = "usage: build.mjs --dir <folder> --out <dir> [--base <path>] [--today YYYY-MM-DD]";
const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const dir = flag("dir");
const out = flag("out");
const rawBase = flag("base") ?? "/";
const todayFlag = flag("today");
if (!dir || !out || dir.startsWith("--") || out.startsWith("--") || rawBase.startsWith("--") || (todayFlag !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(todayFlag))) {
  console.error(USAGE);
  process.exit(2);
}
const base = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;

const { atlasReader } = await import("../src/read.ts");
const { dayView, fileTokens, homeView, notesOf, rangeDays } = await import("../src/view.ts");
const { renderDay, renderHome } = await import("../src/pages.ts");
const { dayIn } = await import("../src/rows.ts");
const { defaultKitDir } = await import("../src/settings.ts");
const { clientKitFile } = await import("@siso-blocks/host");

const house = atlasReader(resolve(dir)).read();
if (house.folder.state !== "ok") {
  console.error(`atlas: the folder ${dir} ${house.folder.state === "missing" ? "is not there" : `could not be read (${house.folder.why ?? house.folder.state})`}`);
  process.exit(1);
}

// The assets, each with a content hash in its URL, as the box serves them.
const kitDir = process.env.ATLAS_KIT_DIR?.trim() || defaultKitDir();
const assets = {
  "kit.css": join(kitDir, "siso.css"),
  "kit.js": join(kitDir, "siso.js"),
  "atlas.css": fileURLToPath(new URL("../web/atlas.css", import.meta.url)),
};
const hashes = {};
mkdirSync(join(out, "assets"), { recursive: true });
for (const [name, from] of Object.entries(assets)) {
  let body;
  try {
    body = clientKitFile(readFileSync(from, "utf8"), process.env.ATLAS_MARK ?? "");
  } catch {
    console.error(`atlas: ${name} could not be read from ${from}; set ATLAS_KIT_DIR to the kit's folder`);
    process.exit(1);
  }
  hashes[name] = createHash("sha256").update(body).digest("hex").slice(0, 10);
  writeFileSync(join(out, "assets", name), body);
}

const ctx = {
  mode: "static",
  hostName: house.config.name,
  mark: process.env.ATLAS_MARK ?? "",
  homePath: base,
  user: null,
  links: {
    home: base,
    run: `${base}run/`,
    day: (d) => `${base}run/${d}/`,
    asset: (name) => `${base}assets/${name}?v=${hashes[name] ?? "missing"}`,
  },
};

const today = todayFlag ?? dayIn(house.config.timeZone, new Date());
const tokens = fileTokens(house);
const notes = notesOf(house, tokens);
const home = homeView(house, tokens, today);
let pages = 0;
const write = (path, html) => {
  mkdirSync(join(out, path), { recursive: true });
  writeFileSync(join(out, path, "index.html"), html);
  pages++;
};
write(".", renderHome(home, notes, ctx));
write("run", renderDay(dayView(house, tokens, today, home.newest), notes, ctx));
for (const day of rangeDays(home.range)) write(join("run", day), renderDay(dayView(house, tokens, today, day), notes, ctx));

const set = house.records.set;
const drawn = set.rows.filter((r) => r.day >= home.range.first && r.day <= home.range.last).length;
console.log(`atlas: ${pages} pages written, ${drawn} rows drawn, ${set.leftOut.length} rows left out (${resolve(out)})`);
