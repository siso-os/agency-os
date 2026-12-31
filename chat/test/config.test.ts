// Settings and install checks that need no relay: the room pack (options, CHAT_PACK, the default), identity keys,
// the pinned images, the migrations folder, and the upgrade of earlier category ids (0004).
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrateBlock } from "@siso-blocks/host";
import { freshDatabase, type TestDb } from "@siso-blocks/host/testkit";
import { Hono } from "hono";
import { assertRelayOwnerMatchesServiceKey, deriveKeys, RelayOwnerMismatchError, signEvent, verifyEvent } from "../src/nostr.ts";
import { checkPack, DEFAULT_ROOMS, readPack, ROOM_CATEGORIES } from "../src/rooms.ts";
import { chatBlock, ChatService, configFromEnv, migrationsDir, packFor } from "../src/server.ts";
import { RELAY_IMAGE, VALKEY_IMAGE } from "./images.ts";
import { TEST_PACK } from "./helpers.ts";

const SECRET = "s".repeat(32);
const scratch = () => mkdtempSync(join(tmpdir(), "blocks-chat-config-"));

describe("the room pack", () => {
  it("options win, then the CHAT_PACK file, then one room for everyone", () => {
    const dir = scratch();
    const file = join(dir, "pack.json");
    writeFileSync(file, JSON.stringify({ rooms: [{ slug: "front", name: "front", about: "", roles: null, sort: 1, category: "store" }] }));
    expect(packFor({ rooms: TEST_PACK.rooms, bots: TEST_PACK.bots }, { CHAT_PACK: file }).rooms.map((r) => r.slug)).toContain("approvals");
    expect(packFor({}, { CHAT_PACK: file })).toEqual({ rooms: [{ slug: "front", name: "front", about: "", roles: null, sort: 1, category: "store" }], bots: [] });
    expect(packFor({}, {})).toEqual({ rooms: DEFAULT_ROOMS, bots: [] });
    expect(DEFAULT_ROOMS.map((r) => [r.slug, r.roles, r.category])).toEqual([["general", null, "general"]]);
  });

  it("a bad pack is refused with where and what (a host never boots chat on a half-read pack)", () => {
    const room = { slug: "ok", name: "ok", about: "", roles: null, sort: 1 };
    const bad: Array<[unknown, RegExp]> = [
      [[], /not an object/],
      [{ rooms: [] }, /rooms must be a non-empty list/],
      [{ rooms: [{ ...room, slug: "Có Dấu" }] }, /rooms\[0\]\.slug/],
      [{ rooms: [room, room] }, /repeated/],
      [{ rooms: [{ ...room, roles: [] }] }, /roles must be null or a list/],
      [{ rooms: [{ ...room, category: "secret" }] }, new RegExp(`category must be one of ${ROOM_CATEGORIES.join(", ")}`)],
      [{ rooms: [{ ...room, sort: 1.5 }] }, /sort must be a whole number/],
      [{ rooms: [room], bots: {} }, /bots must be a list/],
      [{ rooms: [room], bots: [{ name: "x", rooms: [] }] }, /bots\[0\]\.name/],
      [{ rooms: [room], bots: [{ name: "ok-bot", rooms: "general" }] }, /bots\[0\]\.rooms/],
    ];
    for (const [input, why] of bad) expect(() => checkPack(input, "test"), JSON.stringify(input)).toThrow(why);
    const dir = scratch();
    writeFileSync(join(dir, "broken.json"), "{ not json");
    expect(() => readPack(join(dir, "broken.json"))).toThrow(/^CHAT_PACK .*broken\.json/);
    expect(() => packFor({}, { CHAT_PACK: join(dir, "missing.json") })).toThrow(/CHAT_PACK .*missing\.json/);
  });

  it("test/pack.json (the API.md example) is a valid pack: every bot posts into rooms that exist", () => {
    expect(readPack(new URL("./pack.json", import.meta.url).pathname)).toEqual(TEST_PACK);
    const slugs = new Set(TEST_PACK.rooms.map((r) => r.slug));
    for (const b of TEST_PACK.bots) for (const r of b.rooms) expect(slugs.has(r), `${b.name} -> ${r}`).toBe(true);
  });
});

describe("config", () => {
  it("no identity secret, or a short one: chat is not configured (the host still boots, no chat route)", () => {
    expect(() => configFromEnv({}, DEFAULT_ROOMS)).toThrow(/CHAT_IDENTITY_SECRET/);
    expect(() => configFromEnv({ CHAT_IDENTITY_SECRET: "short" }, DEFAULT_ROOMS)).toThrow(/32/);
    expect(configFromEnv({ CHAT_IDENTITY_SECRET: SECRET }, DEFAULT_ROOMS)).toMatchObject({ tenant: "default", relayUrl: "http://chat-relay:3000" });
    expect(configFromEnv({ CHAT_IDENTITY_SECRET: SECRET, CHAT_TENANT: " acme ", CHAT_RELAY_URL: "http://relay.test" }, DEFAULT_ROOMS)).toMatchObject({ tenant: "acme", relayUrl: "http://relay.test" });
  });

  it("CHAT_RELAY_OWNER_PUBKEY matching CHAT_TENANT passes; a default-tenant mismatch fails loudly at boot without leaking secrets", () => {
    const secret = randomBytes(32).toString("hex");
    const bakeryService = deriveKeys(secret, "bakery", "service");
    const defaultService = deriveKeys(secret, "default", "service");
    const bakerySecretHex = Buffer.from(bakeryService.secretKey).toString("hex");
    const defaultSecretHex = Buffer.from(defaultService.secretKey).toString("hex");

    // Matching CHAT_TENANT=bakery secret + owner pubkey passes across helper, configFromEnv, ChatService and chatBlock.mount.
    expect(() => assertRelayOwnerMatchesServiceKey({ secret, tenant: "bakery", relayOwnerPubkey: bakeryService.publicKey })).not.toThrow();
    expect(() => assertRelayOwnerMatchesServiceKey({ secret, tenant: "bakery", relayOwnerPubkey: bakeryService.publicKey.toUpperCase() })).not.toThrow();
    const okCfg = configFromEnv(
      { CHAT_IDENTITY_SECRET: secret, CHAT_TENANT: "bakery", CHAT_RELAY_OWNER_PUBKEY: bakeryService.publicKey },
      DEFAULT_ROOMS,
    );
    expect(okCfg).toMatchObject({ tenant: "bakery", relayOwnerPubkey: bakeryService.publicKey });
    expect(() => new ChatService({} as never, okCfg)).not.toThrow();
    const okApp = new Hono();
    expect(() => chatBlock({ env: { CHAT_IDENTITY_SECRET: secret, CHAT_TENANT: "bakery", CHAT_RELAY_OWNER_PUBKEY: bakeryService.publicKey } })
      .mount(okApp, { pool: {} as never, user: () => null, can: () => true })).not.toThrow();

    // Unset / blank CHAT_RELAY_OWNER_PUBKEY stays a no-op.
    expect(() => assertRelayOwnerMatchesServiceKey({ secret, tenant: "bakery", relayOwnerPubkey: "" })).not.toThrow();
    expect(() => assertRelayOwnerMatchesServiceKey({ secret, tenant: "bakery" })).not.toThrow();

    // CHAT_TENANT=bakery paired with a "default"-tenant owner pubkey fails loudly and leaks ZERO secret material.
    const badEnv = { CHAT_IDENTITY_SECRET: secret, CHAT_TENANT: "bakery", CHAT_RELAY_OWNER_PUBKEY: defaultService.publicKey };
    const assertCleanMismatch = (fn: () => void) => {
      let caught: unknown;
      try { fn(); } catch (e) { caught = e; }
      expect(caught).toBeInstanceOf(RelayOwnerMismatchError);
      const msg = (caught as Error).message;
      expect(msg).toMatch(/CHAT_RELAY_OWNER_PUBKEY/);
      expect(msg).toMatch(/CHAT_TENANT="bakery"/);
      expect(msg).toMatch(/CHAT_TENANT="default"/);
      expect(msg).toMatch(/relay_membership_required/);
      expect(msg).not.toContain(secret);
      expect(msg).not.toContain(bakerySecretHex);
      expect(msg).not.toContain(defaultSecretHex);
    };
    assertCleanMismatch(() => assertRelayOwnerMatchesServiceKey({ secret, tenant: "bakery", relayOwnerPubkey: defaultService.publicKey }));
    assertCleanMismatch(() => configFromEnv(badEnv, DEFAULT_ROOMS));
    assertCleanMismatch(() => new ChatService({} as never, { ...okCfg, relayOwnerPubkey: defaultService.publicKey }));
    assertCleanMismatch(() => chatBlock({ env: badEnv }).mount(new Hono(), { pool: {} as never, user: () => null, can: () => true }));
  });

  it("identity keys: stable, per person, per tenant, per secret; events sign and verify", () => {
    const a = deriveKeys(SECRET, "acme", "user:1");
    expect(deriveKeys(SECRET, "acme", "user:1").publicKey).toBe(a.publicKey);
    expect(a.publicKey).toMatch(/^[0-9a-f]{64}$/);
    expect(deriveKeys(SECRET, "acme", "user:2").publicKey).not.toBe(a.publicKey);
    expect(deriveKeys(SECRET, "other", "user:1").publicKey).not.toBe(a.publicKey);
    expect(deriveKeys(`${SECRET}x`, "acme", "user:1").publicKey).not.toBe(a.publicKey);
    expect(deriveKeys(SECRET, "acme", "service").publicKey).not.toBe(a.publicKey);
    expect(() => deriveKeys("short", "t", "u")).toThrow(/32/);
    const e = signEvent({ kind: 9, tags: [["h", "room"]], content: "xin chào" }, a);
    expect(e.pubkey).toBe(a.publicKey);
    expect(verifyEvent(e)).toBe(true);
    expect(verifyEvent({ ...e, content: "changed" })).toBe(false);
  });

  it("compose.yaml pins the relay and Valkey (BSD-3-Clause) images the tests run", () => {
    const compose = readFileSync(new URL("../compose.yaml", import.meta.url), "utf8");
    expect(compose).toContain(`image: ${RELAY_IMAGE}`);
    expect(compose).toContain(`image: ${VALKEY_IMAGE}`);
    const block = JSON.parse(readFileSync(new URL("../block.json", import.meta.url), "utf8"));
    expect(RELAY_IMAGE).toContain(block.origin.upstream.relay_image.split("@")[1]);
    expect(VALKEY_IMAGE).toContain(block.origin.other[0].digest);
    expect(block.origin.other[0].what).toBe("valkey/valkey:8-alpine");
  });

  it("block.json names every migration in the folder", () => {
    const block = JSON.parse(readFileSync(new URL("../block.json", import.meta.url), "utf8"));
    for (const f of readdirSync(migrationsDir()).filter((x) => x.endsWith(".sql"))) expect(block.migrations, f).toContain(f.replace(".sql", ""));
  });
});

describe("migrations", () => {
  let db: TestDb;
  beforeAll(async () => { db = await freshDatabase("blocks_chat_test"); });
  afterAll(async () => { await db?.drop(); });

  it("a database on the earlier category ids (chung, cua-hang, nhom, tu-dong) moves to general, store, team, automated", async () => {
    // Up to 0003 as a database that ran the earlier 0002 would be: the old check and the old ids.
    const dir = scratch();
    mkdirSync(join(dir, "m"));
    for (const f of ["0001_chat.sql", "0002_categories.sql", "0003_attachments.sql"]) copyFileSync(join(migrationsDir(), f), join(dir, "m", f));
    await migrateBlock(db.pool, { id: "chat", migrationsDir: join(dir, "m"), mount() {} });
    await db.pool.query("ALTER TABLE chat.rooms DROP CONSTRAINT rooms_category_check");
    await db.pool.query("ALTER TABLE chat.rooms ALTER COLUMN category SET DEFAULT 'chung'");
    await db.pool.query("ALTER TABLE chat.rooms ADD CONSTRAINT rooms_category_check CHECK (category IN ('chung','cua-hang','nhom','tu-dong'))");
    await db.pool.query(`INSERT INTO chat.rooms (slug, name, category) VALUES ('a','a','chung'), ('b','b','cua-hang'), ('c','c','nhom'), ('d','d','tu-dong')`);
    const r = await migrateBlock(db.pool, chatBlock());
    expect(r.applied).toEqual(["0004_category_ids.sql", "0005_person_rooms.sql"]);
    expect((await db.pool.query("SELECT slug, category FROM chat.rooms ORDER BY slug")).rows).toEqual([
      { slug: "a", category: "general" }, { slug: "b", category: "store" }, { slug: "c", category: "team" }, { slug: "d", category: "automated" },
    ]);
    await db.pool.query("INSERT INTO chat.rooms (slug, name) VALUES ('e','e')");
    expect((await db.pool.query("SELECT category FROM chat.rooms WHERE slug='e'")).rows[0].category).toBe("general");
    await expect(db.pool.query("INSERT INTO chat.rooms (slug, name, category) VALUES ('f','f','chung')")).rejects.toThrow(/rooms_category_check/);
    // and again: nothing left to apply
    expect((await migrateBlock(db.pool, chatBlock())).applied).toEqual([]);
  });
});
