// The REAL tree of this package, rendered into a partner's namespace as vendor.mjs renders it: every file comes back byte
// for byte, and no file's text or path names the upstream beyond namespace.mjs's small allowlist.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs, no types
import * as ns from "../bin/namespace.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
// What no partner copy gets: build output, and what stays in the monorepo (bin/release.mjs).
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "engines"]);
// What bin/release.mjs keeps back, read from its own list; a released copy has no release.mjs and nothing to keep back.
const RELEASE = join(ROOT, "bin/release.mjs"), release = existsSync(RELEASE) ? readFileSync(RELEASE, "utf8") : "";
const KEPT_BACK = new Set([...(/MONOREPO_ONLY = new Set\(\[([^\]]*)\]/.exec(release)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]!));
const FRONT = new RegExp(/^const FRONT = \/(.+)\/;$/m.exec(release)?.[1] ?? "$^");
const NOT_RELEASED = /^(RELEASE\.json|bos\/bin\/bank-json\.mjs)$|(^|\/)proof\/[^/]+\.log$/;
// A staged release also holds the UI kit's files, copied from packages/ui/kit: not this package's, and not yet white-labelled.
const KIT_COPY = /^ui-kit\/(?!package\.json$|test\/)/;
const NO_RENDER = new Set(["host/bin/vendor.mjs", "host/bin/namespace.mjs", "host/bin/tenant-words.mjs"]);

function walk(dir: string, out: string[] = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile()) out.push(relative(ROOT, p).split("\\").join("/"));
  }
  return out;
}

const files = walk(ROOT).filter((f) => !KEPT_BACK.has(f) && !FRONT.test(f) && !NOT_RELEASED.test(f) && !KIT_COPY.test(f));
const blocks = [...new Set(files.filter((f) => f.includes("/")).map((f) => f.split("/")[0]!))];
const profile = ns.makeProfile({ scope: "@acme", prefix: "block-" }, blocks);
const rendered = (f: string, buf: Buffer): Buffer => (NO_RENDER.has(f) ? buf : ns.renderBuffer(buf, profile));

// A partner's copy holds the blocks it pins, not the package: nothing to render there.
describe.skipIf(!existsSync(join(ROOT, "install.sh")))("the real tree, rendered for @acme", () => {
  it("is the whole package", () => {
    expect(files.length).toBeGreaterThan(300);
    expect(blocks).toEqual(expect.arrayContaining(["host", "ui", "chat", "sheets", "spend", "paperclip"]));
  });

  it("unrender(render(f)) === f for every file", () => {
    const broken = files.filter((f) => {
      const buf = readFileSync(join(ROOT, f));
      const back = NO_RENDER.has(f) ? buf : ns.unrenderBuffer(rendered(f, buf), profile);
      return !back.equals(buf);
    });
    expect(broken).toEqual([]);
  });

  it("names the upstream nowhere outside the allowlist, in text or path", () => {
    const hits = files.flatMap((f) => {
      const out = rendered(f, readFileSync(join(ROOT, f)));
      return ns.fileBrandHits(f, out.includes(0) ? null : out.toString("latin1")).map((h: { line: number; token: string }) => `${f}:${h.line}: ${h.token}`);
    });
    expect(hits).toEqual([]);
  });

  it("a test that ships opens nothing that stays home without asking first whether it is there", () => {
    const home = [...KEPT_BACK, "bos/bin/bank-json.mjs"].filter((f) => f !== "module.json");
    // These two read the lists themselves: one makes its own files, one stops where the house's list is not there.
    const own = new Set(["host/test/brand-tree.test.ts", "bin/test/tenant-guard.test.ts"]);
    const blind = files.filter((f) => /\.test\.tsx?$/.test(f) && !own.has(f)).flatMap((f) => {
      const text = readFileSync(join(ROOT, f), "utf8");
      return home.filter((h) => text.includes(`'${h}'`) || text.includes(`"${h}"`)).filter((h) => {
        const named = new RegExp(`(\\w+) = [^\\n;]*?["']${h.replaceAll(".", "\\.")}["']`).exec(text)?.[1];
        return !(named && text.includes(`existsSync(${named})`));
      }).map((h) => `${f} opens ${h}`);
    });
    expect(blind).toEqual([]);
  });

  it("what ships imports nothing that stays home", async () => {
    // Only what is loaded as the file starts: an `await import()` may ask first whether the file is there.
    // The Vietnamese files kept back here are copies: a release takes them from their own package.
    const vietnamFile = join(ROOT, "bos/bin/vietnam-files.mjs");
    expect(existsSync(vietnamFile), "bos/bin/vietnam-files.mjs").toBe(true);
    const { VIETNAM_FILES } = (await import(pathToFileURL(vietnamFile).href)) as { VIETNAM_FILES: Record<string, string> };
    const brought = new Set(Object.values(VIETNAM_FILES).map((to) => `bos/workspace/packages/${to}`));
    const starts = /^(?:import|export)\b[^;'"]*?["'](\.{1,2}\/[^"']+)["']/gm;
    const lost = files.filter((f) => /\.[cm]?[jt]sx?$/.test(f)).flatMap((f) => [...readFileSync(join(ROOT, f), "utf8").matchAll(starts)]
      .map((m) => relative(ROOT, join(ROOT, f, "..", m[1]!)).split("\\").join("/")).filter((to) => KEPT_BACK.has(to) && !brought.has(to)).map((to) => `${f} imports ${to}`));
    expect(lost).toEqual([]);
  });

  it("rejects the retired v3.39.6 screen-check/DST/vaccine names everywhere now that Bedrock v3.43.2 neutralized them", () => {
    const laid = "bos/bin/verify/ui-verify/chrome.ts";
    const retired = ["SISO_CHROMIUM", "SISO_DST_SEED", "SISO_OWN_SITES", "SISO_PIXEL_DIFF_BIN", "SISO_PIXEL_DIFF_FORCE_NATIVE", "SISO_PIXEL_DIFF_DISABLE_NATIVE", "siso-pixel-diff", "siso-dst-explore.ts", "siso.seeds/1", "siso.vaccines/1"];
    for (const name of retired) {
      expect(ns.fileBrandHits(laid, `const a = '${name}'`), `${name} in verify folder`).not.toEqual([]);
      expect(ns.fileBrandHits("bos/bin/prove-screens.mjs", `const a = '${name}'`), `${name} outside verify folder`).not.toEqual([]);
    }
    for (const stillAllowed of ["SISO_LIVE_HOSTS", "siso-ui", "siso.contract-lock/1", ".siso/receipts"]) {
      expect(ns.fileBrandHits(laid, `const a = '${stillAllowed}'`), stillAllowed).toEqual([]);
      expect(ns.fileBrandHits("bos/bin/prove-screens.mjs", `const a = '${stillAllowed}'`), `${stillAllowed} outside the folder`).not.toEqual([]);
    }
    for (const other of ["SISO_CHROMIUM_LIBS", "SISO_PIXEL_DIFF_OTHER", "SISO_NEW", "siso-pixel-diff-two", "siso.seeds/2", "siso.other/1"]) {
      expect(ns.fileBrandHits(laid, `const a = '${other}'`), other).not.toEqual([]);
    }
  });

  it("every allowlisted name is still used, so the list does not outlive what needed it", () => {
    const text = files.map((f) => ({ f, s: readFileSync(join(ROOT, f), "latin1") }));
    const unused = ns.BRAND_ALLOW.filter((a: { re: RegExp; under: string }) => !text.some(({ f, s }) => f.startsWith(a.under) && !f.startsWith("host/") && s.match(a.re)));
    expect(unused.map((a: { why: string }) => a.why)).toEqual([]);
  });
});
