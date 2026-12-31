import { test } from "node:test";
import assert from "node:assert/strict";
import { registerPack, type PackRegistration } from "./registry.ts";
import { assertIsolation, composePacks } from "./validator.ts";
import { neutralTopology } from "./fixtures/66-slot-neutral.ts";

const { registrations, host } = neutralTopology();
const [first, second] = registrations as [PackRegistration, PackRegistration, ...PackRegistration[]];

// Reseal each planted defect. A digest failure would prove nothing about composition.
function change(edit: (r: Omit<PackRegistration, "digest">) => void) {
  const { digest: _, ...r } = structuredClone(first);
  edit(r);
  return registerPack(r);
}

test("exact slot census and deterministic composition independent of discovery order", () => {
  const plan = composePacks(registrations, host);
  assert.deepEqual(plan, composePacks([...registrations].reverse(), host));
  const expected = { core: 9, domain: 25, private: 32 };
  for (const [kind, count] of Object.entries(expected)) {
    assert.deepEqual(plan.packs.filter(p => p.registration.audience === kind).map(p => p.pack.id),
      Array.from({ length: count }, (_, i) => "pack-" + kind + "-" + String(i + 1).padStart(2, "0")));
  }
  const counts: Record<string, number> = {};
  for (const { registration, pack } of plan.packs)
    if (registration.audience === "domain") counts[pack.industry] = (counts[pack.industry] ?? 0) + 1;
  assert.deepEqual(counts,
    { "retail-pos": 4, treasury: 4, inventory: 7, dealer: 5, "warranty-field": 5 });
  assert.equal(plan.packs.length, 66);
  for (const [key, entries] of Object.entries(plan.mounts)) {
    assert.equal(entries.length, key === "routes" ? 330 : 66);
    assert.equal(new Set(entries.map(x => x.id)).size, entries.length);
  }
});

test("no disabled descriptors, including ask and event handlers, even after adapter binding", () => {
  const { mounts, packs } = composePacks(registrations, { ...host, enabled: [] });
  assert.deepEqual(packs, []);
  for (const entries of Object.values(mounts)) assert.deepEqual(entries, []);
  mounts.listeners.push({ owner: first.id, id: first.id + ".observe" });
  assert.throws(() => assertIsolation(new Set(), mounts), /disabled pack mounted listeners/);
});

test("capability dependencies must exist and be enabled", () => {
  assert.throws(() => composePacks([registrations[9]!], { ...host, enabled: ["pack-domain-01"] }), /missing capability/);
  assert.throws(() => composePacks(registrations, { ...host, enabled: ["pack-domain-01"] }), /missing capability/);
  assert.throws(() => composePacks([first, first], { ...host, enabled: [] }), /duplicate pack/);
});

test("contract 2 and validated overlays remain the source of fields, pages, agents and grants", () => {
  const pack = change(r => {
    r.overlay = { extends: r.id + "@^2.0.0", agents: [{ id: "observe", off: true }],
      objects: { entry: { fields: { amount: { label: "Minor units" } } } } };
  });
  const result = composePacks([pack], { ...host, enabled: [first.id] });
  assert.equal(result.packs[0]!.pack.objects.entry!.fields.amount!.label, "Minor units");
  assert.equal(result.mounts.listeners.length, 0);
  assert.equal(result.mounts.asks.length, 1);
});

const cases: [string, (r: Omit<PackRegistration, "digest">) => void, RegExp][] = [
  ["duplicate route", r => { r.routes = second.routes; }, /duplicate routes/],
  ["page route shadow", r => { r.routes = ["/b/" + second.id]; }, /duplicate routes/],
  ["page parameter shadow", r => { r.routes = ["/b/" + second.id + "/entry"]; }, /duplicate routes/],
  ["records shadow", r => { r.routes = ["/api/b/" + second.id + "/records/entry"]; }, /duplicate routes/],
  ["duplicate job", r => { r.jobs[0]!.id = second.jobs[0]!.id; }, /duplicate jobs/],
  ["duplicate query", r => { r.queries[0]!.id = second.queries[0]!.id; }, /duplicate queries/],
  ["duplicate command", r => { r.commands[0]!.id = second.commands[0]!.id; }, /duplicate commands/],
  ["duplicate slot", r => { r.uiSlots = second.uiSlots; }, /duplicate uiSlots/],
  ["missing capability", r => { r.jobs[0]!.capability = r.id + ".missing"; }, /missing capability/],
  ["orphaned job", r => { r.jobs[0]!.owner = "pack-core-99"; }, /orphaned job/],
  ["wrong job owner", r => { r.jobs[0]!.owner = second.id; }, /orphaned job/],
  ["private import", r => { r.requires = ["pack-private-01.read"]; }, /private namespace/],
  ["private reference", r => { r.effects[0]!.id = "pack-private-01.send"; }, /private namespace/],
  ["wildcard", r => { r.manifest.roles.PACK_CORE_01_READER!.grants = ["*"]; }, /grants "\*"/],
  ["scoped wildcard", r => { r.manifest.roles.PACK_CORE_01_READER!.grants = [r.id + ".*"]; }, /broadened grant/],
  ["unscoped role", r => { r.manifest.roles.PACK_CORE_01_EXTRA = { name: "Extra", grants: [r.id + ".read"] }; }, /unscoped role/],
  ["broadened grant", r => { r.overlay = { extends: r.id + "@^2.0.0",
    roles: { PACK_CORE_01_READER: { grants: [r.id + ".write"] } } }; }, /broadened grant/],
  ["wrong overlay version", r => { r.overlay = { extends: r.id + "@^3.0.0" }; }, /overlay must be brought/],
  ["fractional currency", r => { r.manifest.demo!.records.entry![0]!.amount = 0.5; }, /whole minor units/],
  ["wrong host", r => { r.hostApiRange = "^3.0.0"; }, /incompatible host API/],
  ["missing retirement check", r => { r.compatibility.retirementTest = ""; }, /compatibility/],
  ["executable JSON", r => { Object.assign(r.jobs[0]!, { handler: "worker.js" }); }, /unexpected field/],
  ["nested loader", r => { Object.assign(r.manifest, { icon: { module: "worker" } }); }, /invalid icon/],
  ["runtime import", r => { r.migrations = ["import('worker')"]; }, /executable content/],
  ["function", r => { Object.assign(r, { load: () => 1 }); }, /declarative JSON/],
];
for (const [label, edit, error] of cases) test("reject " + label, () => {
  assert.throws(() => composePacks([change(edit), ...registrations.slice(1)], host), error);
});

test("domain metadata may not name a private pack, even when that pack is inactive", () => {
  const domain = registrations[9]!;
  const changed = registerPack({ ...domain, compatibility: { ...domain.compatibility, retirementTest: "pack-private-32.retire" } });
  const inputs = registrations.map(r => r === domain ? changed : r);
  assert.throws(() => composePacks(inputs, { ...host, enabled: [first.id, domain.id] }), /private namespace/);
});

test("reject altered registration without executing getters", () => {
  assert.throws(() => composePacks([{ ...first, routes: [] }], host), /digest mismatch/);
  const input = Object.defineProperty({ ...first }, "load", { get() { assert.fail("executed getter"); } });
  assert.throws(() => composePacks([input], host), /invalid JSON property/);
});
