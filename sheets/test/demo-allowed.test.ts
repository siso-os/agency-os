// The host's demoAllowed option (no, once a server holds real data): /me
// names no demo base, so the page offers none, and POST /demo is refused with 409 and makes nothing. A host that says
// yes, or says nothing, keeps the demo base as released (block.test.ts "the demo base"). Its own fresh database.
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ADMIN, bench, type Bench } from "./helpers.ts";

let real: Bench, demo: Bench;
beforeAll(async () => {
  real = await bench({ block: { demoAllowed: async () => false } });
  demo = await bench({ block: { demoAllowed: () => true } });
});
afterAll(async () => {
  await real?.close();
  await demo?.close();
});

describe("the demo base on a host that holds real data", () => {
  test("/me names none, POST /demo answers 409 and no base is made", async () => {
    const a = real.as(ADMIN);
    expect((await a.data(a.get("/me"))).demoBaseName).toBeNull();
    const r = await a.post("/demo");
    expect(r.status).toBe(409);
    expect((await a.data(a.get("/bases"))).length).toBe(0);
  });

  test("a host that allows it keeps the demo base", async () => {
    const a = demo.as(ADMIN);
    expect(typeof (await a.data(a.get("/me"))).demoBaseName).toBe("string");
    const base = await a.data(a.post("/demo"));
    expect(base.id).toBeTruthy();
  });
});
