import { packRolePrefix } from "../../pack.ts";
import { registerPack, type Composition, type PackRegistration } from "../registry.ts";

const domainGroups = [
  ["retail-pos", 4], ["treasury", 4], ["inventory", 7], ["dealer", 5], ["warranty-field", 5],
] as const;

export function neutralTopology() {
  const registrations: PackRegistration[] = [];
  const roleScopes: Record<string, string[]> = {};
  function add(audience: PackRegistration["audience"], number: number, industry: string, requires: string[]) {
    const id = "pack-" + audience + "-" + String(number).padStart(2, "0");
    const role = packRolePrefix(id) + "READER";
    const read = id + ".read";
    const write = id + ".write";
    const port = (verb: string, capability: string) => ({ id: id + "." + verb, capability });
    roleScopes[role] = [read];
    registrations.push(registerPack({
      schema: "PackRegistration.v1", id, version: "2.0.0", audience, hostApiRange: "^2.0.0",
      priorReaderVersion: "1.0.0",
      compatibility: { oldClient: true, fallback: "read-only", retirementTest: id + ".retire" },
      requires, routes: ["/summary/" + id],
      queries: [port("list", requires[0] ?? read)], commands: [port("save", write)],
      jobs: [{ ...port("sync", read), owner: id }], effects: [port("publish", write)],
      uiSlots: [{ id: id + ".summary", page: "summary" }], migrations: [id + ".initial"],
      manifest: {
        contract: 2, id, version: "2.0.0", name: id, industry, currency: "VND",
        capabilities: { [read]: "Read entries", [write]: "Write entries" },
        roles: { [role]: { name: "Reader", grants: [read] } },
        objects: { entry: { name: "Entry", plural: "Entries", title: "amount",
          fields: { amount: { label: "Amount", type: "currency" } } } },
        pages: [{ id: "summary", name: "Entries", title: "Entries", view: "list", object: "entry" }],
        agents: ["ask", "event:entry.created"].map((on, i) => ({
          id: i ? "observe" : "lookup", name: "Read", about: "Read entries", role, capabilities: [read], on,
        })),
        demo: { demo: true, records: { entry: [{ id: "entry-01", amount: 12500 }] } },
      },
    }));
  }
  for (let n = 1; n <= 9; n++) add("core", n, "core", []);
  let domain = 0;
  for (const [group, count] of domainGroups)
    for (let n = 0; n < count; n++) add("domain", ++domain, group, ["pack-core-01.read"]);
  for (let n = 1; n <= 32; n++) add("private", n, "private", ["pack-domain-01.read", "pack-core-01.read"]);
  const host: Composition = { hostApiVersion: "2.1.0", enabled: registrations.map(r => r.id), roleScopes };
  return { registrations, host };
}
