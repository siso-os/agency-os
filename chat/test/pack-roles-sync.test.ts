// A pack room takes the pack's roles at every setup, not only when
// it is first made (doSetup in ../src/service.ts). With ON CONFLICT DO NOTHING a role added to the pack never reached a
// room that already existed. A personal room and a
// room made at run time are never touched, and a row that already matches is not written. The relay is faked at its HTTP
// edge (as in person-rooms-check.test.ts), so this runs on any machine with the test Postgres, relay or not.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ChatService } from "../src/service.ts";
import { makeHost, TEST_PACK, type Host } from "./helpers.ts";

function fakeRelay(s: ChatService): ChatService {
  (s.relay as unknown as { post: (path: string, payload: unknown) => Promise<unknown> }).post = async (path) => {
    if (path === "/events") return { accepted: true };
    if (path === "/query") return [];
    throw new Error(`unexpected relay call ${path}`);
  };
  return s;
}

let h: Host, svc: ChatService;
const pack = (slug: string) => TEST_PACK.rooms.find((r) => r.slug === slug)!;
const roles = async (slug: string) =>
  (await h.db.pool.query<{ roles: string[] | null }>("SELECT roles FROM chat.rooms WHERE slug=$1", [slug])).rows[0]!.roles;
const setRoles = (slug: string, r: string[] | null) => h.db.pool.query("UPDATE chat.rooms SET roles=$2 WHERE slug=$1", [slug, r]);
/** The row's version: a setup that writes nothing leaves it as it was. */
const version = async (slug: string) =>
  (await h.db.pool.query<{ v: string }>("SELECT xmin::text AS v FROM chat.rooms WHERE slug=$1", [slug])).rows[0]!.v;
/** A fresh setup, as at the next start of the API or the next worker round. */
const setupAgain = async () => {
  (svc as unknown as { setup: Promise<void> | null }).setup = null;
  await svc.ensureSetup();
};

beforeAll(async () => {
  h = await makeHost();
  svc = fakeRelay(h.block.service()!);
  await svc.ensureSetup();
});
afterAll(async () => { await h?.close(); });

describe("pack rooms keep the pack's roles at every setup", () => {
  it("a pack room missing a role gets it back; one holding a role the pack dropped loses it", async () => {
    await setRoles("store-web", ["CEO", "MARKETING"]);
    await setRoles("stock", [...pack("stock").roles!, "MARKETING"]);
    await setupAgain();
    expect(await roles("store-web")).toEqual(pack("store-web").roles);
    expect(await roles("stock")).toEqual(pack("stock").roles);
  });

  it("a room the pack opens to everyone (roles null) is opened to everyone again", async () => {
    expect(pack("general").roles).toBeNull();
    await setRoles("general", ["CEO"]);
    await setupAgain();
    expect(await roles("general")).toBeNull();
  });

  it("a room made at run time keeps its roles, and so does a personal row even on a pack slug", async () => {
    await h.db.pool.query(
      "INSERT INTO chat.rooms (slug, name, about, roles, sort, category) VALUES ('run-time-room','run-time-room','',$1,200,'general')", [["CEO"]]);
    await h.db.pool.query("UPDATE chat.rooms SET roles='{}', person='u-test' WHERE slug='team-trade'");
    await setupAgain();
    expect(await roles("run-time-room")).toEqual(["CEO"]);
    expect(await roles("team-trade")).toEqual([]);
  });

  it("a setup with nothing to fix writes no row", async () => {
    await setupAgain();
    const before = await Promise.all(TEST_PACK.rooms.map((r) => version(r.slug)));
    await setupAgain();
    expect(await Promise.all(TEST_PACK.rooms.map((r) => version(r.slug)))).toEqual(before);
  });
});
