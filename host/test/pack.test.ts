// The pack contract (host/src/pack.ts): a bad pack is refused with every problem named, a good one loads, a partner's
// overlay merges and is checked again, pack roles map onto base's role map, and a mounted pack serves its pages and its
// read API on the person's session. Pure, no database: the host here is a role on a header.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterAll, describe, expect, it } from "vitest";
import {
  accessPolicy, caretAllows, checkPack, loadPacks, mountPack, packAccess, packValue, PACK_CONTRACT, PackError, readPack, type Pack, type PackOverlay,
} from "../src/index.ts";

/** A small good pack, made up for the test: a shop with items. */
const good = (): Record<string, any> => ({
  contract: 1,
  id: "shop",
  version: "0.2.1",
  name: "Shop",
  industry: "Test shops",
  currency: "USD",
  capabilities: { "shop.read": "See the shop", "shop.sell": "Sell an item", "shop.count": "Count stock" },
  roles: {
    SHOP_CLERK: { name: "Clerk", about: "At the till", grants: ["shop.read", "shop.sell", "chat.read"] },
    SHOP_BOT: { name: "Shop bot", grants: ["shop.read"] },
  },
  objects: {
    item: {
      name: "Item", plural: "Items", title: "label", subtitle: "kind",
      fields: { label: { label: "Item", type: "text" }, kind: { label: "Kind", type: "text" }, price: { label: "Price", type: "currency" }, left: { label: "Left", type: "number" }, since: { label: "Since", type: "date" }, ok: { label: "Checked", type: "boolean" } },
      stages: [{ id: "on-sale", name: "On sale", tone: "ok" }, { id: "held", name: "Held", tone: "warn" }],
    },
    note: { name: "Note", plural: "Notes", title: "body", fields: { body: { label: "Note", type: "text" } } },
  },
  pages: [
    { id: "today", name: "Today", title: "Shop today", view: "board", object: "item", columns: ["price", "left"], glance: [{ object: "item", stage: "held", label: "held" }] },
    { id: "items", name: "Items", title: "Items", view: "list", object: "item", columns: ["price", "left", "since", "ok"] },
    { id: "count", name: "Count", title: "Stock count", view: "list", object: "item", capability: "shop.count" },
    { id: "team", name: "Team", title: "Team", view: "team" },
  ],
  agents: [
    { id: "helper", name: "Helper", about: "Answers questions", role: "SHOP_BOT", capabilities: ["shop.read"], on: "ask" },
    { id: "held-check", name: "Held check", about: "Looks at a held item", role: "SHOP_BOT", capabilities: ["shop.read"], on: "stage:item.held" },
  ],
  demo: {
    demo: true,
    records: {
      item: [
        { id: "i1", stage: "on-sale", label: "Blue mug", kind: "Mug", price: 12, left: 30, since: "2026-11-01", ok: true },
        { id: "i2", stage: "held", label: "Red <b>mug</b>", kind: "Mug", price: 9, left: 0, since: null, ok: false },
      ],
      note: [{ id: "n1", body: "Made up" }],
    },
  },
});

const refused = (raw: unknown, opts = {}) => {
  try {
    checkPack(raw, opts);
  } catch (e) {
    expect(e).toBeInstanceOf(PackError);
    return (e as PackError).message;
  }
  throw new Error("the pack was not refused");
};

describe("checkPack: what a pack declares", () => {
  it("a good pack loads, typed, as it was written", () => {
    const pack = checkPack(good());
    expect(pack.id).toBe("shop");
    expect(pack.pages.map((p) => p.id)).toEqual(["today", "items", "count", "team"]);
    expect(PACK_CONTRACT).toBe(2);
  });

  const cases: Array<[string, (p: Record<string, any>) => void, string]> = [
    ["no id", (p) => delete p.id, 'id "" must be 2 to 32'],
    ["no version", (p) => delete p.version, "version must be x.y.z (got null)"],
    ["a contract newer than the host's", (p) => (p.contract = 3), "contract 3 needs a newer host: this host reads contract 2"],
    ["an id that is a base block's", (p) => (p.id = "chat"), `id "chat" is a block's id on this host`],
    ["a capability not prefixed with the pack id", (p) => (p.capabilities["till.sell"] = "Sell"), 'capability "till.sell" must start "shop."'],
    ["no <id>.read", (p) => delete p.capabilities["shop.read"], 'capability "shop.read" is missing'],
    ["a role that is a base role", (p) => (p.roles.CEO = { name: "Boss", grants: ["shop.read"] }), 'role "CEO" is a base role'],
    ["a role without the pack's prefix", (p) => (p.roles.CLERK = { name: "Clerk", grants: ["shop.read"] }), 'role "CLERK" must be upper case and start "SHOP_"'],
    ["a grant that covers nothing", (p) => p.roles.SHOP_CLERK.grants.push("shop.fly"), 'grants "shop.fly", which covers no capability on this host'],
    ["a grant across every block", (p) => p.roles.SHOP_CLERK.grants.push("*.read"), 'grants "*.read": a pack role holds named capabilities'],
    ["a page on an unknown object", (p) => (p.pages[1].object = "widget"), 'page "items" shows object "widget", which the pack does not declare'],
    ["a board of an object with no stages", (p) => Object.assign(p.pages[1], { view: "board", object: "note" }), 'page "items" is a board of "note", which has no stages'],
    ["a column that is not a field", (p) => p.pages[1].columns.push("colour"), 'page "items" column "colour" is not a field of "item"'],
    ["a page needing an unknown capability", (p) => (p.pages[2].capability = "shop.dance"), 'page "count" needs capability "shop.dance"'],
    ["two pages with one id", (p) => (p.pages[1].id = "today"), 'page "today" is listed twice'],
    ["an agent on a timer", (p) => (p.agents[0].on = "every 15m"), 'agent "helper" starts on "every 15m": agents start on an ask or an event, never a timer'],
    ["an agent with a cron key", (p) => (p.agents[0].cron = "0 * * * *"), 'agent "helper" has "cron": agents start on an ask or an event, never a timer'],
    ["an agent using what its role does not hold", (p) => p.agents[0].capabilities.push("shop.sell"), 'agent "helper" uses "shop.sell", which its role SHOP_BOT does not hold'],
    ["an agent on a stage that does not exist", (p) => (p.agents[1].on = "stage:item.lost"), 'agent "held-check" starts on stage "lost" of "item"'],
    ["demo not marked demo", (p) => delete p.demo.demo, 'demo must say "demo": true'],
    ["a demo record at an unknown stage", (p) => (p.demo.records.item[0].stage = "sold"), 'demo item "i1" is at stage "sold", not one of on-sale, held'],
    ["a demo field of the wrong type", (p) => (p.demo.records.item[0].price = "twelve"), 'demo item "i1" price must be a number (got "twelve")'],
    ["a demo date that is not a date", (p) => (p.demo.records.item[0].since = "1 Nov"), 'demo item "i1" since must be a YYYY-MM-DD date'],
    ["a demo field the object lacks", (p) => (p.demo.records.note[0].colour = "red"), 'demo note "n1" has "colour", which is not a field of "note"'],
  ];
  for (const [what, mutate, says] of cases) {
    it(`refuses ${what}, and says why`, () => {
      const p = good();
      mutate(p);
      expect(refused(p)).toContain(says);
    });
  }

  /** A pack as Bedrock (siso-ecosystem, packages/packs) writes one: snake_case names, money in minor units, an event. */
  const bedrock = (): Record<string, any> => {
    const p = good();
    Object.assign(p, { contract: 2, kind: "industry", currency: "GBP" });
    p.objects.loyalty_entry = {
      name: "Loyalty entry", plural: "Loyalty entries", title: "display_name",
      fields: { display_name: { label: "Who", type: "text" }, total_minor: { label: "Total", type: "currency" } },
      stages: [{ id: "no_show", name: "No show" }],
    };
    p.demo.records.loyalty_entry = [{ id: "l1", stage: "no_show", display_name: "Made up", total_minor: 720 }];
    p.agents.push(
      { id: "on-new", name: "On new", about: "Looks at a new entry", role: "SHOP_BOT", capabilities: ["shop.read"], on: "event:loyalty_entry.created" },
      { id: "on-stage", name: "On stage", about: "Follows up", role: "SHOP_BOT", capabilities: ["shop.read"], on: "stage:loyalty_entry.no_show" },
    );
    return p;
  };

  it("contract 2: loads a Bedrock pack and shows its money in pounds and pence", () => {
    const pack = checkPack(bedrock());
    expect(packValue(pack, pack.objects.loyalty_entry!.fields.total_minor, 720)).toBe("£7.20");
    expect(packValue({ ...pack, currency: "JPY" }, pack.objects.loyalty_entry!.fields.total_minor, 720)).toBe("¥720");
  });

  it("contract 1 keeps its meaning: money in whole units, camelCase names, no events", () => {
    const pack = checkPack(good());
    expect(packValue(pack, pack.objects.item!.fields.price, 12)).toBe("$12");
    const old = bedrock();
    old.contract = 1;
    delete old.kind;
    const said = refused(old);
    expect(said).toContain('field "total_minor" must be camelCase and not id or stage');
    expect(said).toContain('agent "on-new" on must be "ask" or "stage:<object>.<stage>" (got');
  });

  it("refuses a Bedrock pack that still says contract 1, whose £7.20 would show as £720", () => {
    expect(refused({ ...good(), kind: "industry" })).toContain("money is in minor units: say contract 2");
  });

  it("contract 2: refuses money that is not whole minor units, money without a currency, and an event of nothing", () => {
    const p = bedrock();
    p.demo.records.loyalty_entry[0].total_minor = 7.2;
    delete p.currency;
    p.agents[2].on = "event:widget.created";
    const said = refused(p);
    expect(said).toContain('demo loyalty_entry "l1" total_minor must be whole minor units');
    expect(said).toContain('field "total_minor" is money, so the pack must name its currency');
    expect(said).toContain('starts on an event of "widget", which the pack does not declare');
  });

  it("names every problem at once, with the pack and where it came from", () => {
    const p = good();
    p.contract = 9;
    p.pages[0].object = "widget";
    try {
      checkPack(p, { where: "packs/shop" });
      throw new Error("not refused");
    } catch (e) {
      const err = e as PackError;
      expect(err.pack).toBe("shop (packs/shop)");
      expect(err.problems.length).toBe(2);
      expect(err.message).toMatch(/^pack shop \(packs\/shop\) refused: contract 9 needs a newer host.*; page "today" shows object "widget"/);
    }
  });

  it("refuses an id that one of this host's own blocks takes", () => {
    expect(refused(good(), { blocks: ["shop"] })).toContain(`id "shop" is a block's id on this host`);
  });

  it("refuses what is not a pack at all", () => {
    expect(refused("a string")).toContain("pack.json is not a JSON object");
  });
});

describe("caretAllows: a partner overlay's extends range", () => {
  it("^0.y.z holds the minor; ^x.y.z (x >= 1) holds the major", () => {
    expect(caretAllows("^0.2.0", "0.2.1")).toBe(true);
    expect(caretAllows("^0.2.1", "0.2.0")).toBe(false);
    expect(caretAllows("^0.2.0", "0.3.0")).toBe(false);
    expect(caretAllows("^1.2.0", "1.9.0")).toBe(true);
    expect(caretAllows("^1.2.0", "2.0.0")).toBe(false);
    expect(caretAllows("nonsense", "1.0.0")).toBe(false);
  });
});

describe("readPack and loadPacks: from a release folder, with a partner's overlay", () => {
  const root = mkdtempSync(join(tmpdir(), "blocks-packs-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const put = (path: string, value: unknown) => {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), typeof value === "string" ? value : JSON.stringify(value));
  };
  const { demo, ...declared } = good();
  put("release/packs/shop/pack.json", declared);
  put("release/packs/shop/demo.json", demo);
  put("release/packs/test/packs.test.ts", "// not a pack");

  it("reads pack.json with demo.json beside it, and says where from", () => {
    const pack = readPack(join(root, "release/packs/shop"));
    expect(pack.demo?.records.item?.length).toBe(2);
    expect(pack.source).toEqual({ dir: join(root, "release/packs/shop") });
  });

  it("loads every folder holding a pack.json, and nothing for a release without packs", () => {
    expect(loadPacks(join(root, "release/packs")).map((p) => p.id)).toEqual(["shop"]);
    expect(loadPacks(join(root, "no-such-folder"))).toEqual([]);
  });

  it("refuses a folder named other than its pack", () => {
    put("misnamed/packs/store/pack.json", declared);
    expect(() => loadPacks(join(root, "misnamed/packs"))).toThrow('folder "store" holds pack "shop"; a pack\'s folder is its id');
  });

  it("refuses a pack.json that is not JSON, naming the file", () => {
    put("broken/packs/shop/pack.json", "{ not json");
    expect(() => loadPacks(join(root, "broken/packs"))).toThrow(/broken\/packs\/shop\/pack\.json is not readable JSON/);
  });

  const overlay: PackOverlay = {
    extends: "shop@^0.2.0",
    name: "Corner shop",
    objects: { item: { fields: { label: { label: "Product" }, aisle: { label: "Aisle", type: "text" } }, stages: [{ id: "held", name: "Back room" }] } },
    roles: { SHOP_CLERK: { grants: ["shop.count"] }, SHOP_OWNER: { name: "Owner", grants: ["shop.*"] } },
    capabilities: { "shop.refund": "Refund an item" },
    pages: [{ id: "count", hide: true }, { id: "today", title: "Corner shop today" }],
    agents: [{ id: "helper", off: true }],
  };

  it("merges the partner's overlay from partner-layer/<pack id>/pack, and checks the result", () => {
    put("partner-layer/shop/pack/pack.json", overlay);
    const [pack] = loadPacks(join(root, "release/packs"), { partnerLayer: join(root, "partner-layer") });
    expect(pack!.name).toBe("Corner shop");
    expect(pack!.version).toBe("0.2.1");
    expect(pack!.objects.item!.fields.label).toEqual({ label: "Product", type: "text" });
    expect(pack!.objects.item!.fields.aisle).toEqual({ label: "Aisle", type: "text" });
    expect(pack!.objects.item!.stages!.find((s) => s.id === "held")).toEqual({ id: "held", name: "Back room", tone: "warn" });
    expect(pack!.roles.SHOP_CLERK!.grants).toEqual(["shop.read", "shop.sell", "chat.read", "shop.count"]);
    expect(pack!.roles.SHOP_OWNER!.grants).toEqual(["shop.*"]);
    expect(pack!.pages.find((p) => p.id === "count")!.hide).toBe(true);
    expect(pack!.pages[0]!.title).toBe("Corner shop today");
    expect(pack!.agents.find((a) => a.id === "helper")!.off).toBe(true);
    expect(pack!.demo?.records.item?.length).toBe(2);
    expect(pack!.source).toEqual({ dir: join(root, "release/packs/shop"), overlay: join(root, "partner-layer/shop/pack/pack.json"), extends: "shop@^0.2.0" });
  });

  const overlaid = (o: unknown) => {
    put("partner-layer/shop/pack/pack.json", o);
    return () => readPack(join(root, "release/packs/shop"), { overlay: join(root, "partner-layer/shop/pack") });
  };
  it("refuses an overlay for another pack", () => {
    expect(overlaid({ ...overlay, extends: "cafe@^0.2.0" })).toThrow('extends names pack "cafe", but this is pack "shop"');
  });
  it("refuses an overlay written for another version of the pack", () => {
    expect(overlaid({ ...overlay, extends: "shop@^0.1.0" })).toThrow("extends shop@^0.1.0, but the release ships shop 0.2.1: the overlay must be brought up to this version");
  });
  it("refuses an overlay that changes the pack's version", () => {
    expect(overlaid({ ...overlay, version: "9.9.9" })).toThrow("an overlay cannot change the pack's version");
  });
  it("refuses an overlay that breaks the pack, naming the overlay", () => {
    const run = overlaid({ extends: "shop@^0.2.0", pages: [{ id: "extra", name: "Extra", title: "Extra", view: "list", object: "widget" }] });
    expect(run).toThrow(/with .*partner-layer\/shop\/pack\/pack\.json\) refused: page "extra" shows object "widget"/);
  });
  it("refuses an overlay that hides every page", () => {
    const run = overlaid({ extends: "shop@^0.2.0", pages: ["today", "items", "count", "team"].map((id) => ({ id, hide: true })) });
    expect(run).toThrow("every page is hidden");
  });
});

describe("packAccess: pack roles mapped onto base's role map (host/access.json)", () => {
  const pack = checkPack(good());
  const policy = accessPolicy(packAccess([pack]));
  it("adds the pack's capabilities and roles; a pack role holds its grants, base ones included", () => {
    expect(policy.known("shop.sell")).toBe(true);
    expect(policy.grants("SHOP_CLERK")).toEqual(["chat.read", "shop.read", "shop.sell"]);
    expect(policy.can({ roles: ["SHOP_BOT"] }, "shop.sell")).toBe(false);
  });
  it("a base role reaches a pack only through its own grants: CEO's * holds all, *.read reads", () => {
    expect(policy.capabilitiesOf({ roles: ["CEO"] }).filter((c) => c.startsWith("shop."))).toEqual(["shop.read", "shop.sell", "shop.count"]);
    expect(policy.can({ roles: ["AGENT"] }, "shop.read")).toBe(true);
    expect(policy.can({ roles: ["AGENT"] }, "shop.sell")).toBe(false);
    expect(policy.can({ roles: ["BOT"] }, "shop.read")).toBe(false);
  });
});

describe("mountPack: the pack's pages and read API on a host", () => {
  const app = new Hono();
  const pack: Pack = checkPack(good());
  const access = accessPolicy(packAccess([pack]));
  const frames: string[] = [];
  const host = {
    access,
    user: (c: unknown) => {
      const role = (c as { req: { header(n: string): string | undefined } }).req.header("x-role");
      return role ? { id: "1", username: "u", name: "Test person", roles: [role] } : null;
    },
    can: (u: { roles: string[] }, cap: string) => access.can(u, cap),
  };
  mountPack(app as never, {
    pack,
    host,
    frame: (_c, user, parts) => {
      frames.push(`${parts.id} ${parts.title} ${parts.status}`);
      return `<!doctype html><title>${parts.title}</title><nav>${user.name}</nav><main>${parts.main}</main>`;
    },
  });
  const get = (path: string, role?: string) => app.request(path, { headers: role ? { "x-role": role } : {} });

  it("sends a person with no session to sign in, back to the page after", async () => {
    const r = await get("/b/shop/items?x=1");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/sign-in?next=%2Fb%2Fshop%2Fitems%3Fx%3D1");
  });

  it("opens the first page at /b/<id> in the host's frame, with its heading, tabs, glance and board", async () => {
    const r = await get("/b/shop", "SHOP_CLERK");
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const html = await r.text();
    expect(html).toContain("<h1>Shop today</h1>");
    expect(html).toContain("<nav>Test person</nav>");
    expect(frames.at(-1)).toBe("shop Today 200");
    // Tabs: the pages this person may open (not Count: a clerk lacks shop.count), the current one selected.
    expect([...html.matchAll(/<a class="k-tab" role="tab" href="([^"]+)" aria-selected="(true|false)">/g)].map((m) => `${m[1]} ${m[2]}`))
      .toEqual(["/b/shop true", "/b/shop/items false", "/b/shop/team false"]);
    expect(html).toMatch(/<a class="k-stat" href="#stage-held" data-tone="warn"><b>1<\/b><span>held<\/span><\/a>/);
    expect(html).toContain('<section class="k-col" id="stage-on-sale" data-tone="ok" aria-label="On sale">');
    expect(html).toContain("Demo records");
    // Values as a person reads them, each card value with its field's label, and escaped.
    expect(html).toContain("$12");
    expect(html).toMatch(/<span class="k-card-foot"><span>Price <b>\$12[^<]*<\/b><\/span>/);
    expect(html).toContain("Red &lt;b&gt;mug&lt;/b&gt;");
    expect(html).not.toContain("Red <b>mug</b>");
  });

  it("draws a list page with every column, and the team page with who may do what", async () => {
    const list = await (await get("/b/shop/items", "CEO")).text();
    expect(list).toContain("<h1>Items</h1>");
    expect(list).toContain("1 Nov 2026");
    expect(list).toContain('<span class="k-pill" data-tone="warn">Held</span>');
    // A phone keeps the title, the first column with its own label (the head is hidden there) and the stage.
    expect(list).toContain("--cols-phone: minmax(0, 1fr) auto auto");
    expect(list).toMatch(/<span><span class="k-only-phone k-muted">[^<]+<\/span> [^<]+<\/span><span class="k-hide-phone">/);
    const team = await (await get("/b/shop/team", "CEO")).text();
    expect(team).toContain("<b>Clerk</b>");
    // CEO reaches the pack through its own "*": everything here, in base's own words for the role.
    expect(team).toMatch(/<b>Owner<\/b><span>Everything, in every block<\/span>[\s\S]*?Everything here/);
    // The roles that only read (*.read) say so once, in one row.
    expect(team).toContain("<b>Sales, Marketing, Support, Product, Agent</b>");
    expect(team).not.toMatch(/on this host<\/span>/);
    expect(team).toContain("When an item is held");
  });

  it("refuses a page the person's role does not open with 403, and an unknown page with 404", async () => {
    const r = await get("/b/shop/count", "SHOP_CLERK");
    expect(r.status).toBe(403);
    expect(await r.text()).toContain("Your role does not open this page. It needs &quot;Count stock&quot;.");
    expect((await get("/b/shop/count", "CEO")).status).toBe(200);
    expect((await get("/b/shop/nope", "CEO")).status).toBe(404);
    expect((await get("/b/shop", "BOT")).status).toBe(403);
  });

  it("answers its read API on the person's session", async () => {
    expect((await get("/api/b/shop/pack")).status).toBe(401);
    expect((await get("/api/b/shop/pack", "BOT")).status).toBe(403);
    const body = (await (await get("/api/b/shop/pack", "SHOP_CLERK")).json()) as { id: string; demo: boolean; pages: Array<{ id: string; href: string; open: boolean }>; agents: unknown[] };
    expect(body.id).toBe("shop");
    expect(body.demo).toBe(true);
    expect(body.pages.map((p) => `${p.href} ${p.open}`)).toEqual(["/b/shop true", "/b/shop/items true", "/b/shop/count false", "/b/shop/team true"]);
    expect(body.agents.length).toBe(2);
    const recs = (await (await get("/api/b/shop/records/item", "SHOP_CLERK")).json()) as { demo: boolean; data: Array<{ id: string }> };
    expect(recs.demo).toBe(true);
    expect(recs.data.map((x) => x.id)).toEqual(["i1", "i2"]);
    expect((await get("/api/b/shop/records/widget", "SHOP_CLERK")).status).toBe(404);
  });

  it("shows the host's own records instead of the demo when the host gives them", async () => {
    const own = new Hono();
    mountPack(own as never, { pack, host, records: (object) => (object === "item" ? [{ id: "r1", stage: "on-sale", label: "Real-shaped item" }] : []) });
    const html = await (await own.request("/b/shop", { headers: { "x-role": "CEO" } })).text();
    expect(html).toContain("Real-shaped item");
    expect(html).not.toContain("Blue mug");
    expect(html).not.toContain("Demo records");
    // No frame: the page stands on its own.
    expect(html).toMatch(/^<!doctype html>/);
  });
});
