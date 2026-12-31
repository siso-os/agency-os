// 0.2.1: a host gives the block every DOCS_* setting as an option. With `{ env }` (or the four pack fields in its
// config) the block takes its config at mount, its templates, its seed pages and the {{date}} / {{ngay}} locale and time
// zone from there, and never reads or changes the process's environment. With neither, the 0.2.0 behaviour: the
// process's environment on each request, then seed/ and templates/ beside the block, en-GB, UTC.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BLOCK_DIR, seedDir, templates, templatesDir } from "../src/server.ts";
import { MemoryBackend, person, rig, type Rig } from "./harness.ts";

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const PACK = ["DOCS_SEED_DIR", "DOCS_TEMPLATES_DIR", "DOCS_LOCALE", "DOCS_TIME_ZONE"] as const;
// 20:00 UTC on 7 November is 03:00 on 8 November in Ho Chi Minh City: the day shows which zone filled {{date}}.
const AT = new Date("2026-11-07T20:00:00Z");

// The process's environment holds none of the four in this file (whatever the shell had is put back after).
const saved = Object.fromEntries(PACK.map((k) => [k, process.env[k]]));
beforeAll(() => {
  for (const k of PACK) delete process.env[k];
});
afterAll(() => {
  for (const k of PACK) if (saved[k] !== undefined) process.env[k] = saved[k];
});
afterEach(() => {
  vi.useRealTimers();
});

/** The JSON answer; a route that does not exist (an unconfigured block) answers plain text, kept as { status }. */
const json = async (res: Response) =>
  (res.headers.get("content-type")?.includes("json") ? await res.json() : { status: res.status }) as Record<string, any>;

/** Every key of the process's environment, and every DOCS_* value. */
const snapshot = () => ({
  keys: Object.keys(process.env).sort(),
  docs: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith("DOCS_"))),
});

/** Runs fn with every read of a DOCS_* name from the process's environment recorded (DOCS_E2E_* are the harness's own). */
async function watchingReads<T>(fn: () => Promise<T>): Promise<{ out: T; reads: string[] }> {
  const real = process.env;
  const reads: string[] = [];
  const note = (k: string | symbol) => {
    if (typeof k === "string" && k.startsWith("DOCS_") && !k.startsWith("DOCS_E2E_")) reads.push(k);
  };
  process.env = new Proxy(real, {
    get: (t, k) => (note(k), Reflect.get(t, k)),
    has: (t, k) => (note(k), Reflect.has(t, k)),
  });
  try {
    return { out: await fn(), reads };
  } finally {
    process.env = real;
  }
}

/** What a host sees from the block: status, the template list, one filled template, a page made from one, the seed. */
async function drive(r: Rig, mem: MemoryBackend) {
  const ceo = await person(r.db.pool, "chu", "CEO");
  const status = await json(await r.req("/api/b/docs/status", { as: ceo }));
  const list = await json(await r.req("/api/b/docs/templates", { as: ceo }));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AT);
  const returns = await json(await r.req("/api/b/docs/templates/returns", { as: ceo }));
  const made = await json(await r.req("/api/b/docs/docs", { method: "POST", as: ceo, body: JSON.stringify({ template: "goods-in" }) }));
  vi.useRealTimers();
  const seed = await r.req("/api/b/docs/seed", { method: "POST", as: ceo, body: "{}" });
  const created = ((await json(seed)).created ?? []) as string[];
  return {
    configured: status.configured,
    ids: ((list.templates ?? []) as Array<{ id: string }>).map((t) => t.id),
    returns: returns.markdown as string,
    made: mem.docs.get(made.id)?.markdown,
    seed: { status: seed.status, titles: created.map((id) => mem.docs.get(id)?.title) },
  };
}

const SERVED = {
  configured: true,
  ids: ["goods-in", "returns"],
  returns: expect.stringContaining("Written by: Test chu · 08/11/2026"),
  made: expect.stringContaining("Written by: Test chu · 08/11/2026"),
  seed: { status: 201, titles: ["Welcome", "How we work"] },
};

describe("a host passes { env } (0.2.1)", () => {
  const env: NodeJS.ProcessEnv = {
    DOCS_OIDC_CLIENT_SECRET: "synthetic-client-secret",
    DOCS_AFFINE_ADMIN_PASSWORD: "synthetic-password",
    DOCS_PUBLIC_URL: "http://docs.test",
    DOCS_HOST_URL: "http://host.test",
    DOCS_SYNC_SECONDS: "0",
    DOCS_TEMPLATES_DIR: join(FIXTURES, "templates"),
    DOCS_SEED_DIR: join(FIXTURES, "seed"),
    DOCS_LOCALE: "vi-VN",
    DOCS_TIME_ZONE: "Asia/Ho_Chi_Minh",
  };

  it("config at mount, templates, {{ngay}} in its locale and zone, and seed pages come from env; the process's environment is never read or changed", async () => {
    for (const k of PACK) expect(process.env[k], k).toBeUndefined();
    const before = snapshot();
    const mem = new MemoryBackend();
    const { out, reads } = await watchingReads(async () => {
      const r = await rig({ env, backend: mem });
      try {
        return await drive(r, mem);
      } finally {
        await r.close();
      }
    });
    expect(out).toEqual(SERVED);
    expect(reads).toEqual([]);
    expect(snapshot()).toEqual(before);
  });
});

describe("a host passes the four in its config (0.2.1)", () => {
  it("seedDir, templatesDir, locale and timeZone in the config, no env: the same, and the process's environment is never read or changed", async () => {
    for (const k of PACK) expect(process.env[k], k).toBeUndefined();
    const before = snapshot();
    const mem = new MemoryBackend();
    const config = { templatesDir: join(FIXTURES, "templates"), seedDir: join(FIXTURES, "seed"), locale: "vi-VN", timeZone: "Asia/Ho_Chi_Minh" };
    const { out, reads } = await watchingReads(async () => {
      const r = await rig({ config, backend: mem });
      try {
        return await drive(r, mem);
      } finally {
        await r.close();
      }
    });
    expect(out).toEqual(SERVED);
    expect(reads).toEqual([]);
    expect(snapshot()).toEqual(before);
  });

  it("each setting: the config's field, then env, then the default", async () => {
    const r = await rig({
      config: { locale: "en-US" },
      env: { DOCS_TEMPLATES_DIR: join(FIXTURES, "templates"), DOCS_LOCALE: "vi-VN", DOCS_TIME_ZONE: "Asia/Ho_Chi_Minh" },
    });
    try {
      const ceo = await person(r.db.pool, "chu", "CEO");
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(AT);
      const one = await json(await r.req("/api/b/docs/templates/goods-in", { as: ceo }));
      expect(String(one.markdown)).toContain("Written by: Test chu · 11/08/2026"); // en-US from the config, the zone from env
    } finally {
      await r.close();
    }
  });
});

describe("a host passes neither (as 0.2.0)", () => {
  it("the process's environment, read on each request, then seed/ and templates/ beside the block, en-GB, UTC", async () => {
    const mem = new MemoryBackend();
    const r = await rig({ backend: mem });
    try {
      const ceo = await person(r.db.pool, "chu", "CEO");
      expect(seedDir()).toBe(join(BLOCK_DIR, "seed"));
      expect(templatesDir()).toBe(join(BLOCK_DIR, "templates"));
      const bare = await json(await r.req("/api/b/docs/templates", { as: ceo }));
      expect(bare.templates).toEqual(templates(join(BLOCK_DIR, "templates")).map(({ markdown: _m, ...t }) => t));
      // A 0.2.0 host writes the pack's folders into the process's environment, even after the block has mounted.
      process.env.DOCS_TEMPLATES_DIR = join(FIXTURES, "templates");
      process.env.DOCS_SEED_DIR = join(FIXTURES, "seed");
      expect((await json(await r.req("/api/b/docs/templates", { as: ceo }))).templates).toHaveLength(2);
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(AT);
      const one = await json(await r.req("/api/b/docs/templates/goods-in", { as: ceo }));
      expect(String(one.markdown)).toContain("Written by: Test chu · 07/11/2026"); // en-GB, UTC
      vi.useRealTimers();
      const seed = await r.req("/api/b/docs/seed", { method: "POST", as: ceo, body: "{}" });
      expect(seed.status).toBe(201);
      expect(((await json(seed)).created as string[]).map((id) => mem.docs.get(id)?.title)).toEqual(["Welcome", "How we work"]);
    } finally {
      delete process.env.DOCS_TEMPLATES_DIR;
      delete process.env.DOCS_SEED_DIR;
      await r.close();
    }
  });
});
