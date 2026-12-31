// Every pack this release ships loads under the host's pack contract (host/src/pack.ts), on base's role map, beside the
// blocks in this tree, and draws each of its pages. A pack that breaks the contract fails here, before a release.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { accessPolicy, loadPacks, packAccess, packMain, packPages, pageCapability, type Pack } from "../../host/src/index.ts";

const PACKS = fileURLToPath(new URL("..", import.meta.url));
const ROOT = join(PACKS, "..");
/** The blocks in this tree (a folder with a package.json): a pack may not take one's id. */
const blocks = readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(ROOT, d.name, "package.json"))).map((d) => d.name);
const packs: Pack[] = loadPacks(PACKS, { blocks });
const policy = accessPolicy(packAccess(packs));

describe("the packs this release ships", () => {
  it("load under the contract (a partner's copy may pin none)", () => {
    if (!existsSync(join(PACKS, "dispensary"))) return;
    expect(packs.map((p) => p.id)).toContain("dispensary");
  });

  for (const pack of packs) {
    describe(`${pack.id} ${pack.version}`, () => {
      it("ships made-up records only, marked demo", () => {
        expect(pack.demo?.demo).toBe(true);
        expect(Object.values(pack.demo?.records ?? {}).flat().length).toBeGreaterThan(0);
      });

      for (const page of packPages(pack)) {
        it(`draws ${page.id}: its heading, its tabs and every record it reads`, () => {
          const html = packMain(pack, { page, pages: packPages(pack), records: pack.demo!.records, demo: true, access: policy });
          expect(html).toContain(`<h1>${page.title.replace(/&/g, "&amp;")}</h1>`);
          expect(html).toContain('aria-selected="true"');
          if (page.object) {
            const ob = pack.objects[page.object]!;
            for (const r of pack.demo!.records[page.object] ?? []) expect(html).toContain(String(r[ob.title]).replace(/&/g, "&amp;").replace(/</g, "&lt;"));
          }
        });
      }

      it("every page opens for base's Owner (CEO holds *), and none for a Bot", () => {
        for (const page of packPages(pack)) {
          expect(policy.can({ roles: ["CEO"] }, pageCapability(pack, page))).toBe(true);
          expect(policy.can({ roles: ["BOT"] }, pageCapability(pack, page))).toBe(false);
        }
      });
    });
  }
});

describe("the dispensary pack's roles on base's role map", () => {
  const pack = packs.find((p) => p.id === "dispensary");
  it.runIf(Boolean(pack))("an Agent (Agent Zero on the base's box) reads every page and sells nothing", () => {
    for (const page of packPages(pack!)) expect(policy.can({ roles: ["AGENT"] }, pageCapability(pack!, page))).toBe(true);
    expect(policy.can({ roles: ["AGENT"] }, "dispensary.sell")).toBe(false);
  });
  it.runIf(Boolean(pack))("the till's own rule: a budtender sells and refuses; only a manager or the shop owner voids, recalls or destroys", () => {
    const can = (role: string, verb: string) => policy.can({ roles: [role] }, `dispensary.${verb}`);
    expect(["sell", "refuse", "take-return", "witness", "notify"].every((v) => can("DISPENSARY_BUDTENDER", v))).toBe(true);
    expect(["approve-return", "void", "recall", "destroy", "set-pin"].some((v) => can("DISPENSARY_BUDTENDER", v))).toBe(false);
    expect(["approve-return", "void", "recall", "destroy"].every((v) => can("DISPENSARY_MANAGER", v))).toBe(true);
    expect(can("DISPENSARY_MANAGER", "set-pin")).toBe(false);
    expect(can("DISPENSARY_OWNER", "set-pin")).toBe(true);
    expect(can("DISPENSARY_AGENT", "sell")).toBe(false);
  });
});
