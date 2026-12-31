// The one permission model: base's role map (host/access.json) holds every capability every block asks for, and a host
// that loads it refuses anything else. This file fails when a block asks for a capability the map does not hold.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ACCESS, accessPolicy, extendAccess, grantCovers } from "../src/access.ts";
import { blockHost } from "../testkit/index.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
/** Every block beside host in this tree (a partner's release folder may hold only some of them). */
const blocks = readdirSync(ROOT).filter((d) => d !== "host" && existsSync(join(ROOT, d, "block.json")));

/** Every .ts file under a block's src/. */
function sources(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : name.endsWith(".ts") ? [path] : [];
  });
}

describe("the role map in base (host/access.json)", () => {
  it("holds every capability each block's block.json declares", () => {
    const missing: string[] = [];
    for (const id of blocks) {
      const declared = Object.keys(JSON.parse(readFileSync(join(ROOT, id, "block.json"), "utf8")).capabilities ?? {});
      for (const cap of declared) if (!(cap in ACCESS.capabilities)) missing.push(`${id}: ${cap}`);
    }
    expect(missing).toEqual([]);
  });

  it("holds every capability a block's source asks for (a quoted <block>.read|write|manage)", () => {
    const ids = new Set(Object.keys(ACCESS.capabilities).map((c) => c.split(".")[0]));
    const missing: string[] = [];
    for (const id of blocks) {
      for (const file of sources(join(ROOT, id, "src"))) {
        const text = readFileSync(file, "utf8");
        for (const m of text.matchAll(/["'`]([a-z][a-z0-9-]*)\.(read|write|manage)["'`]/g)) {
          const cap = `${m[1]}.${m[2]}`;
          if ((ids.has(m[1]!) || blocks.includes(m[1]!)) && !(cap in ACCESS.capabilities)) missing.push(`${file.slice(ROOT.length)}: ${cap}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("holds no capability that no block declares (a stale line)", () => {
    const declared = new Set(blocks.flatMap((id) => Object.keys(JSON.parse(readFileSync(join(ROOT, id, "block.json"), "utf8")).capabilities ?? {})));
    // Only blocks this tree holds can be checked: a partner's folder with some blocks skips the rest.
    const here = Object.keys(ACCESS.capabilities).filter((c) => blocks.includes(c.split(".")[0]!));
    expect(here.filter((c) => !declared.has(c))).toEqual([]);
  });

  it("every grant names a capability the map holds, or a wildcard over them", () => {
    const caps = Object.keys(ACCESS.capabilities);
    const bad = Object.entries(ACCESS.roles).flatMap(([role, r]) => r.grants.filter((g) => !caps.some((c) => grantCovers(g, c))).map((g) => `${role}: ${g}`));
    expect(bad).toEqual([]);
  });
});

describe("accessPolicy: the host's can()", () => {
  const policy = accessPolicy({ onUnknown: () => {} });
  it("the owner holds everything; staff read and write but manage nothing; a bot holds nothing", () => {
    expect(policy.can({ roles: ["CEO"] }, "spend.manage")).toBe(true);
    expect(policy.can({ roles: ["SUPPORT"] }, "chat.write")).toBe(true);
    expect(policy.can({ roles: ["SUPPORT"] }, "chat.manage")).toBe(false);
    expect(policy.can({ roles: ["AGENT"] }, "docs.read")).toBe(true);
    expect(policy.can({ roles: ["AGENT"] }, "people.manage")).toBe(false);
    expect(policy.can({ roles: ["BOT"] }, "chat.read")).toBe(false);
    expect(policy.can({ roles: ["NOBODY"] }, "chat.read")).toBe(false);
  });
  it("the sso tools keep the roles they had before the map (docs and Paperclip for staff, mail for marketing)", () => {
    expect(policy.rolesHolding("sso.paperclip")).toEqual(["CEO", "SALES", "MARKETING", "SUPPORT", "PRODUCT", "AGENT"]);
    expect(policy.rolesHolding("sso.mail")).toEqual(["CEO", "MARKETING"]);
    expect(policy.rolesHolding("sso.paperless")).toEqual(["CEO", "ACCOUNTANT"]);
  });
  it("refuses a capability the map does not hold, even for the owner, and says so once", () => {
    const seen: string[] = [];
    const p = accessPolicy({ onUnknown: (c) => seen.push(c) });
    expect(p.can({ roles: ["CEO"] }, "chat.delete_everything")).toBe(false);
    expect(p.can({ roles: ["CEO"] }, "chat.delete_everything")).toBe(false);
    expect(seen).toEqual(["chat.delete_everything"]);
    expect(() => accessPolicy({ strict: true }).can({ roles: ["CEO"] }, "chat.delete_everything")).toThrow(/not in the role map/);
  });
  it("a host adds its own roles and capabilities, and cannot redefine a base one", () => {
    const p = accessPolicy({ roles: { WAREHOUSE: ["stock.read", "sheets.read"] }, capabilities: { "stock.read": "See stock" } });
    expect(p.can({ roles: ["WAREHOUSE"] }, "stock.read")).toBe(true);
    expect(p.can({ roles: ["WAREHOUSE"] }, "sheets.write")).toBe(false);
    expect(p.can({ roles: ["CEO"] }, "stock.read")).toBe(true);
    expect(() => extendAccess(ACCESS, { capabilities: { "chat.read": "mine" } })).toThrow(/base capability/);
  });
  it("capabilitiesOf lists what a person holds through all their roles", () => {
    expect(policy.capabilitiesOf({ roles: ["ACCOUNTANT", "BOT"] })).toEqual(["sso.paperless"]);
  });
});

describe("the reference host (testkit) loads the map", () => {
  const pool = {} as never;
  it("without roles it is base's policy, offered as host.access", () => {
    const host = blockHost(pool);
    expect(host.access).toBeDefined();
    expect(host.can({ id: "1", username: "a", name: "A", roles: ["SUPPORT"] }, "sheets.write")).toBe(true);
  });
  it("a block that asks for a base capability the map does not hold fails, with its own roles too", () => {
    const host = blockHost(pool, { CEO: ["*"] });
    expect(() => host.can({ id: "1", username: "a", name: "A", roles: ["CEO"] }, "sheets.everything")).toThrow(/not in the role map/);
    // A partner's own module keeps its own capabilities on the test host.
    expect(host.can({ id: "1", username: "a", name: "A", roles: ["CEO"] }, "stock.read")).toBe(true);
  });
});
