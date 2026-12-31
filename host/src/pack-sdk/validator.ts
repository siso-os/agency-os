import { ACCESS, blockOf } from "../access.ts";
import { caretAllows, checkPack, mergePack, packPages, type Pack, type PackOverlay } from "../pack.ts";
import { verifyRegistration, type Composition, type PackRegistration } from "./registry.ts";

const name = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*$/;
const version = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function requireValue(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

function closed(record: object, fields: string) {
  requireValue(record && typeof record === "object" && !Array.isArray(record), "expected record");
  const allowed = fields.split(" ");
  for (const [key, value] of Object.entries(record)) {
    requireValue(allowed.includes(key), "unexpected field " + key);
    if (key === "about" || key === "icon") requireValue(typeof value === "string", "invalid " + key);
    if (key === "off" || key === "hide") requireValue(typeof value === "boolean", "invalid " + key);
    if (key === "columns") requireValue(Array.isArray(value) && value.every(v => typeof v === "string"), "invalid columns");
  }
}

// checkPack owns the contract-2 semantics. Close extension points it otherwise ignores,
// including fields that would disappear when mergePack builds a fresh record.
function vocabulary(p: Pack | PackOverlay) {
  closed(p, ("extends" in p ? "extends" : "contract id version industry") +
    " name about icon currency capabilities roles objects pages agents demo");
  for (const role of Object.values(p.roles ?? {})) closed(role, "name about grants");
  for (const obj of Object.values(p.objects ?? {})) {
    closed(obj, "name plural about title subtitle fields stages");
    for (const field of Object.values(obj.fields ?? {})) closed(field, "label type about");
    for (const stage of obj.stages ?? []) closed(stage, "id name about tone");
  }
  for (const page of p.pages ?? []) {
    closed(page, "id name title about icon view object columns glance capability hide");
    for (const glance of page.glance ?? []) closed(glance, "object stage label");
  }
  for (const agent of p.agents ?? []) closed(agent, "id name about role capabilities on off");
  if (p.demo) closed(p.demo, "demo about records");
}

function checkHeader(r: PackRegistration, host: Composition) {
  closed(r, "schema id version audience digest hostApiRange priorReaderVersion compatibility manifest overlay requires routes queries commands jobs effects uiSlots migrations");
  requireValue(r.schema === "PackRegistration.v1" && ["core", "domain", "private"].includes(r.audience),
    "unsupported registration");
  requireValue(r.id === r.manifest.id && r.version === r.manifest.version && r.manifest.contract === 2,
    "manifest identity or contract mismatch");
  requireValue(typeof r.hostApiRange === "string" && r.hostApiRange.startsWith("^") &&
    caretAllows(r.hostApiRange, host.hostApiVersion), "incompatible host API");
  const c = r.compatibility;
  closed(c, "oldClient fallback retirementTest");
  requireValue(typeof r.priorReaderVersion === "string" && version.test(r.priorReaderVersion) &&
    c.oldClient === true && ["read-only", "disable"].includes(c.fallback) &&
    typeof c.retirementTest === "string" && name.test(c.retirementTest), "missing compatibility proof");
  for (const key of ["requires", "routes", "queries", "commands", "jobs", "effects", "uiSlots", "migrations"] as const)
    requireValue(Array.isArray(r[key]), "missing " + key);
  vocabulary(r.manifest);
  if (r.overlay !== undefined) vocabulary(r.overlay);
}

// Also check references outside requires (routes, descriptors, role names, overlays and metadata).
function checkReferences(r: PackRegistration, privateIds: Set<string>) {
  const json = JSON.stringify(r);
  requireValue(!/(?:\b(?:import|require|eval|Function)\s*\(|=>|\b(?:javascript|data|file):|<script\b)/i.test(json),
    "executable content");
  if (r.audience === "private") return;
  const normalized = json.toLowerCase().replaceAll("_", "-");
  requireValue(!normalized.includes("pack-private-"), "private namespace");
  for (const id of privateIds)
    requireValue(!new RegExp("(^|[^a-z0-9])" + id + "([^a-z0-9]|$)").test(normalized), "private namespace");
}

function resolve(r: PackRegistration, registry: Map<string, PackRegistration>, enabled: Set<string>, host: Composition) {
  const imports: Record<string, string> = {};
  for (const cap of r.requires) {
    requireValue(typeof cap === "string" && name.test(cap), "invalid capability");
    if (Object.hasOwn(ACCESS.capabilities, cap)) continue;
    const provider = registry.get(blockOf(cap));
    requireValue(provider && (!enabled.has(r.id) || enabled.has(provider.id)) && provider.id !== r.id &&
      Object.hasOwn(provider.manifest.capabilities, cap), "missing capability " + cap);
    imports[cap] = provider.manifest.capabilities[cap]!;
  }
  const map = { roles: ACCESS.roles, capabilities: { ...ACCESS.capabilities, ...imports } };
  const original = checkPack(r.manifest, { map });
  const pack = r.overlay ? checkPack(mergePack(original, r.overlay), { map }) : original;
  const available = new Set([...Object.keys(pack.capabilities), ...r.requires]);
  const need = (cap: string) => requireValue(available.has(cap), "missing capability " + cap);
  for (const [role, { grants }] of Object.entries(pack.roles)) {
    const scope = host.roleScopes[role];
    requireValue(Array.isArray(scope), "unscoped role " + role);
    for (const grant of grants) {
      requireValue(!grant.includes("*") && scope.includes(grant), "broadened grant " + grant);
      need(grant);
    }
  }
  for (const agent of pack.agents) {
    requireValue(Object.hasOwn(pack.roles, agent.role), "unscoped agent role");
    agent.capabilities.forEach(need);
  }
  for (const page of pack.pages) need(page.capability ?? pack.id + ".read");
  for (const group of ["queries", "commands", "jobs", "effects"] as const) {
    for (const port of r[group]) {
      closed(port, group === "jobs" ? "id capability owner" : "id capability");
      need(port.capability);
    }
  }
  for (const job of r.jobs) requireValue(job.owner === r.id && registry.has(job.owner), "orphaned job");
  for (const slot of r.uiSlots) {
    closed(slot, "id page");
    requireValue(packPages(pack).some(page => page.id === slot.page), "missing visible page");
  }
  return pack;
}

type Binding = { owner: string; id: string };
const kinds = ["routes", "queries", "commands", "jobs", "effects", "uiSlots", "migrations", "listeners", "asks", "screens"] as const;
type Mounts = Record<typeof kinds[number], Binding[]>;

/** May also be run on the final build output, after an adapter has added bindings. */
export function assertIsolation(enabled: ReadonlySet<string>, mounts: Mounts) {
  for (const kind of kinds)
    for (const { owner } of mounts[kind]) requireValue(enabled.has(owner), "disabled pack mounted " + kind);
}

export function composePacks(inputs: readonly PackRegistration[], host: Composition) {
  const registry = new Map<string, PackRegistration>();
  const privateIds = new Set<string>();
  const enabled = new Set(host.enabled);
  for (const raw of inputs) {
    const r = verifyRegistration(raw);
    checkHeader(r, host);
    requireValue(/^[a-z][a-z0-9-]{1,31}$/.test(r.id) && !registry.has(r.id), "invalid or duplicate pack");
    registry.set(r.id, r);
    if (r.audience === "private") privateIds.add(r.id);
  }
  for (const id of enabled) requireValue(registry.has(id), "unknown enabled pack " + id);

  const mounts = Object.fromEntries(kinds.map(key => [key, [] as Binding[]])) as Mounts;
  const claimed = new Set<string>();
  const packs: { registration: PackRegistration; pack: Pack }[] = [];
  for (const id of [...registry.keys()].sort()) {
    const r = registry.get(id)!;
    checkReferences(r, privateIds);
    const pack = resolve(r, registry, enabled, host);
    function claim(kind: keyof Mounts, key: string) {
      requireValue(typeof key === "string" && (kind === "routes" || name.test(key)), "invalid " + kind);
      const identity = kind + ":" + key;
      requireValue(!claimed.has(identity), "duplicate " + identity);
      claimed.add(identity);
      if (enabled.has(id)) mounts[kind].push({ owner: id, id: key });
    }
    // Reserve all four mountPack endpoints, including paths matched by parameterized routes.
    claim("routes", "/b/" + id);
    claim("routes", "/b/" + id + "/:page");
    claim("routes", "/api/b/" + id + "/pack");
    claim("routes", "/api/b/" + id + "/records/:object");
    for (const page of packPages(pack)) claim("screens", id + "." + page.id);
    for (const path of r.routes) {
      requireValue(typeof path === "string" && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(path), "invalid route");
      const reserved = /^\/b\/([^/]+)\/[^/]+$/.exec(path) ?? /^\/api\/b\/([^/]+)\/records\/[^/]+$/.exec(path);
      requireValue(!reserved || !registry.has(reserved[1]!), "duplicate routes " + path);
      claim("routes", path);
    }
    for (const key of ["queries", "commands", "jobs", "effects", "uiSlots"] as const)
      for (const port of r[key]) claim(key, port.id);
    for (const migration of r.migrations) claim("migrations", migration);
    for (const agent of pack.agents)
      if (!agent.off) claim(agent.on === "ask" ? "asks" : "listeners", id + "." + agent.id);
    if (enabled.has(id)) packs.push({ registration: r, pack });
  }
  assertIsolation(enabled, mounts);
  return { packs, mounts };
}
