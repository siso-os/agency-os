// Industry packs: what one industry adds to the SISO Agency OS base, as data the host loads. A pack declares its
// objects (each with its fields and stages), its roles (mapped onto the host's role map, host/access.json, plus the
// pack's own capabilities), its pages and its agents. It ships demo data only and is versioned with the release it ships
// in (packs/<id>/pack.json). A partner changes it from its own partner layer (partner-layer/<pack id>/pack/pack.json)
// without editing the pack. The host checks a pack before it uses it: a bad pack is refused with every problem named,
// never half-loaded. Optional and additive: a host that never calls loadPacks has no packs, as before. See ../../packs/README.md.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { ACCESS, blockOf, extendAccess, grantCovers, type AccessMap, type AccessPolicy, type AccessRole } from "./access.ts";
import type { BlockHost, BlockUser } from "./index.ts";
import { displayMoney } from "./money.ts";

/**
 * The newest pack contract this host reads. A pack names the contract it was written for; a newer one is refused.
 * 1: currency values are whole units (450 is 450 THB), and names are written camelCase or with "-".
 * 2: the format Bedrock's industry packs (siso-ecosystem, packages/packs) share. Currency values are whole minor units
 *    (720 is £7.20) and the pack names its currency; names may use "_"; an agent may start on "event:<object>.<verb>".
 */
export const PACK_CONTRACT = 2;

export const PACK_TONES = ["ok", "warn", "bad", "idle", "live", "info"] as const;
export type PackTone = (typeof PACK_TONES)[number];
export const PACK_FIELD_TYPES = ["text", "number", "currency", "percent", "date", "boolean"] as const;
export type PackFieldType = (typeof PACK_FIELD_TYPES)[number];
export const PACK_VIEWS = ["board", "list", "team"] as const;
export type PackView = (typeof PACK_VIEWS)[number];

/** One field of an object. currency is in the pack's currency (contract 2: whole minor units); date is YYYY-MM-DD. */
export type PackField = { label: string; type: PackFieldType; about?: string };
/** One step an object's records move through, in order. tone colours it (the kit's data-tone). */
export type PackStage = { id: string; name: string; tone?: PackTone; about?: string };
/** A kind of record the industry keeps (a lot, a sale, a customer). title (and subtitle) name a record by its fields. */
export type PackObject = {
  name: string;
  plural: string;
  about?: string;
  title: string;
  subtitle?: string;
  fields: Record<string, PackField>;
  stages?: PackStage[];
};
/** One number at the top of a page: how many records of an object sit at one stage. */
export type PackGlance = { object: string; stage: string; label: string };
/**
 * One page of the pack. The first page answers at /b/<pack id>, the others at /b/<pack id>/<page id>. board: an
 * object's records by stage; list: its records as rows (columns, else every field); team: who may do what here.
 * capability: what a person needs to open it (default <pack id>.read). hide: a partner's overlay takes it away.
 */
export type PackPage = {
  id: string;
  name: string;
  title: string;
  about?: string;
  icon?: string;
  view: PackView;
  object?: string;
  columns?: string[];
  glance?: PackGlance[];
  capability?: string;
  hide?: boolean;
};
/** A role the pack adds to the host. grants name the pack's own capabilities and base ones (host/access.json). */
export type PackRole = { name: string; about?: string; grants: string[] };
/**
 * An agent the pack declares: what it does, the role it acts as, the capabilities it uses (each held by that role) and
 * what starts it: "ask" (a person asks it), "stage:<object>.<stage>" (a record reaches that stage) or, from contract 2,
 * "event:<object>.<created|updated|deleted>". Never a timer.
 * The host lists agents; a host that runs them starts each only from its trigger. off: a partner's overlay stops it.
 */
export type PackAgent = { id: string; name: string; about: string; role: string; capabilities: string[]; on: string; off?: boolean };
export type PackValue = string | number | boolean | null;
export type PackRecord = { id: string; stage?: string } & Record<string, PackValue | undefined>;
/** The pack's demo records by object. demo: true is required: a pack ships made-up records, never anyone's real ones. */
export type PackDemo = { demo: true; about?: string; records: Record<string, PackRecord[]> };

export type Pack = {
  contract: number;
  id: string;
  version: string;
  name: string;
  industry: string;
  about?: string;
  icon?: string;
  /** ISO 4217 code for currency fields (THB). */
  currency?: string;
  capabilities: Record<string, string>;
  roles: Record<string, PackRole>;
  objects: Record<string, PackObject>;
  pages: PackPage[];
  agents: PackAgent[];
  demo?: PackDemo;
  /** Where readPack found it, and the partner overlay it applied. */
  source?: { dir: string; overlay?: string; extends?: string };
};

/**
 * A partner's change to a pack (partner-layer/<pack id>/pack/pack.json). extends names the pack and the versions it
 * was written against ("dispensary@^0.1.0"). Everything else is optional and merges by key or id: rename the pack, its
 * objects, fields, stages, pages and roles; add fields, stages, capabilities (<pack id>.<verb>), roles, pages and
 * agents; add grants to a role; hide a page or stop an agent; give its own demo records. It cannot change the pack's
 * id, version or contract, and the result is checked like any pack.
 */
export type PackOverlay = {
  extends: string;
  name?: string;
  about?: string;
  icon?: string;
  currency?: string;
  capabilities?: Record<string, string>;
  roles?: Record<string, Partial<PackRole>>;
  objects?: Record<string, Partial<Omit<PackObject, "fields" | "stages">> & { fields?: Record<string, Partial<PackField>>; stages?: PackStage[] }>;
  pages?: Array<Partial<PackPage> & { id: string }>;
  agents?: Array<Partial<PackAgent> & { id: string }>;
  demo?: PackDemo;
};

/** A pack the host will not load, with every problem it found. */
export class PackError extends Error {
  readonly pack: string;
  readonly problems: string[];
  constructor(pack: string, problems: string[]) {
    super(`pack ${pack} refused: ${problems.join("; ")}`);
    this.name = "PackError";
    this.pack = pack;
    this.problems = problems;
  }
}

const ID = /^[a-z][a-z0-9-]{1,31}$/;
const KEY = /^[a-z][a-z0-9-]{0,47}$/;
const FIELD = /^[a-z][a-zA-Z0-9]{0,47}$/;
/** Contract 2: the same names, with "_" as well. */
const KEY_2 = /^[a-z][a-z0-9_-]{0,47}$/;
const FIELD_2 = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const CAPABILITY = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Words that start an agent on a clock. Agents start on an ask or an event. */
const TIMER = /^(every|cron|schedule|interval|at|daily|hourly|weekly|timer)\b/i;
const TIMER_KEYS = ["every", "cron", "schedule", "interval", "timer"];
/** Names a pack id may never take: the host's own places. */
const RESERVED = new Set(["host", "packs", "api", "box", "sign-in", "sign-out", "assets", "home"]);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => typeof v === "string" && v.trim().length > 0;
/** The pack's role prefix: "dispensary" -> "DISPENSARY_", "cafe-bar" -> "CAFE_BAR_". */
export const packRolePrefix = (id: string) => `${id.toUpperCase().replace(/-/g, "_")}_`;

/** True when version satisfies a caret range: ^1.2.3 = 1.x from 1.2.3; ^0.2.3 = 0.2.x from 0.2.3. */
export function caretAllows(range: string, version: string): boolean {
  const r = /^\^?(\d+)\.(\d+)\.(\d+)$/.exec(range.trim());
  const v = SEMVER.exec(version);
  if (!r || !v) return false;
  const [ra, rb, rc] = [Number(r[1]), Number(r[2]), Number(r[3])];
  const [va, vb, vc] = [Number(v[1]), Number(v[2]), Number(v[3])];
  if (va !== ra) return false;
  if (ra === 0) return vb === rb && vc >= rc;
  return vb > rb || (vb === rb && vc >= rc);
}

export type CheckPackOptions = {
  /** Block ids on this host: a pack may not take one as its id (default: the base blocks of host/access.json). */
  blocks?: string[];
  /** The host's role map the pack's roles are mapped onto (default: base's own, host/access.json). */
  map?: AccessMap;
  /** Where the pack was read from, for the error. */
  where?: string;
};

/** A pack, checked against the contract. Returns it typed; throws PackError naming every problem. */
export function checkPack(raw: unknown, o: CheckPackOptions = {}): Pack {
  const p: string[] = [];
  const name = isObj(raw) && typeof raw.id === "string" && raw.id ? raw.id : "(no id)";
  const label = o.where ? `${name} (${o.where})` : name;
  if (!isObj(raw)) throw new PackError(label, ["pack.json is not a JSON object"]);
  const base = o.map ?? ACCESS;
  const blocks = new Set([...(o.blocks ?? []), ...Object.keys(base.capabilities).map(blockOf)]);

  // Who and which version.
  const contract = raw.contract;
  if (!Number.isInteger(contract) || (contract as number) < 1) p.push(`contract must be a whole number from 1 (this host reads contract ${PACK_CONTRACT})`);
  else if ((contract as number) > PACK_CONTRACT) p.push(`contract ${contract} needs a newer host: this host reads contract ${PACK_CONTRACT}; take a newer release`);
  // Bedrock's packs carry "kind", and said contract 1 while already counting money in minor units: read as this host's
  // contract 1, £7.20 would show as £720.
  else if (contract === 1 && raw.kind !== undefined) p.push('contract 1 with a "kind" is a Bedrock pack whose money is in minor units: say contract 2');
  const v2 = contract === 2;
  const keyName = v2 ? KEY_2 : KEY;
  const fieldName = v2 ? FIELD_2 : FIELD;
  const id = typeof raw.id === "string" ? raw.id : "";
  if (!ID.test(id)) p.push(`id "${id}" must be 2 to 32 of a-z, 0-9 and -, starting with a letter`);
  else if (blocks.has(id)) p.push(`id "${id}" is a block's id on this host; a pack takes its own`);
  else if (RESERVED.has(id)) p.push(`id "${id}" is one of the host's own names`);
  if (typeof raw.version !== "string" || !SEMVER.test(raw.version)) p.push(`version must be x.y.z (got ${JSON.stringify(raw.version ?? null)})`);
  for (const k of ["name", "industry"]) if (!text(raw[k])) p.push(`${k} is missing`);
  if (raw.currency !== undefined && (typeof raw.currency !== "string" || !/^[A-Z]{3}$/.test(raw.currency))) p.push("currency must be a 3-letter ISO 4217 code");

  // Capabilities: the pack's own, <id>.<verb>, never a base one.
  const caps = isObj(raw.capabilities) ? (raw.capabilities as Record<string, unknown>) : {};
  if (!isObj(raw.capabilities)) p.push("capabilities is missing");
  for (const [cap, about] of Object.entries(caps)) {
    if (!CAPABILITY.test(cap)) p.push(`capability "${cap}" is not <pack>.<verb>`);
    else if (blockOf(cap) !== id) p.push(`capability "${cap}" must start "${id}."; a pack declares only its own`);
    if (Object.hasOwn(base.capabilities, cap)) p.push(`capability "${cap}" is a base capability; a pack cannot redefine it`);
    if (!text(about)) p.push(`capability "${cap}" says nothing about what it lets a person do`);
  }
  if (id && !Object.hasOwn(caps, `${id}.read`)) p.push(`capability "${id}.read" is missing: every pack has one, the default to open its pages`);
  const known = (cap: string) => Object.hasOwn(base.capabilities, cap) || Object.hasOwn(caps, cap);
  const allCaps = [...Object.keys(base.capabilities), ...Object.keys(caps)];

  // Roles: added to the host's map under the pack's prefix; each grant covers something.
  const roles = isObj(raw.roles) ? (raw.roles as Record<string, unknown>) : {};
  if (raw.roles !== undefined && !isObj(raw.roles)) p.push("roles must be an object of role -> { name, grants }");
  const prefix = packRolePrefix(id);
  for (const [role, value] of Object.entries(roles)) {
    if (Object.hasOwn(base.roles, role)) p.push(`role "${role}" is a base role; a pack adds its own roles and leaves the host's alone`);
    else if (!/^[A-Z][A-Z0-9_]*$/.test(role) || !role.startsWith(prefix)) p.push(`role "${role}" must be upper case and start "${prefix}"`);
    if (!isObj(value)) {
      p.push(`role "${role}" must be { name, grants }`);
      continue;
    }
    if (!text(value.name)) p.push(`role "${role}" has no name`);
    const grants = Array.isArray(value.grants) ? value.grants : [];
    if (!grants.length) p.push(`role "${role}" grants nothing`);
    for (const g of grants) {
      if (typeof g !== "string" || !g) p.push(`role "${role}" has an empty grant`);
      else if (g === "*" || g.startsWith("*.")) p.push(`role "${role}" grants "${g}": a pack role holds named capabilities or "${id}.*", never every block's`);
      else if (!allCaps.some((cap) => grantCovers(g, cap))) p.push(`role "${role}" grants "${g}", which covers no capability on this host`);
    }
  }

  // Objects, their fields and stages.
  const objects = isObj(raw.objects) ? (raw.objects as Record<string, unknown>) : {};
  if (!isObj(raw.objects) || !Object.keys(objects).length) p.push("objects is missing: a pack declares at least one");
  for (const [key, ob] of Object.entries(objects)) {
    if (!keyName.test(key)) p.push(`object "${key}" must be a-z, 0-9 and -${v2 ? " or _" : ""}`);
    if (!isObj(ob)) {
      p.push(`object "${key}" must be { name, plural, title, fields }`);
      continue;
    }
    for (const k of ["name", "plural"]) if (!text(ob[k])) p.push(`object "${key}" has no ${k}`);
    const fields = isObj(ob.fields) ? ob.fields : {};
    if (!Object.keys(fields).length) p.push(`object "${key}" has no fields`);
    for (const [f, def] of Object.entries(fields)) {
      if (!fieldName.test(f) || f === "id" || f === "stage") p.push(`object "${key}" field "${f}" must be camelCase${v2 ? " or snake_case" : ""} and not id or stage`);
      if (!isObj(def) || !text(def.label)) p.push(`object "${key}" field "${f}" has no label`);
      else if (!(PACK_FIELD_TYPES as readonly unknown[]).includes(def.type)) p.push(`object "${key}" field "${f}" type must be one of ${PACK_FIELD_TYPES.join(", ")}`);
      else if (v2 && def.type === "currency" && raw.currency === undefined) p.push(`object "${key}" field "${f}" is money, so the pack must name its currency`);
    }
    for (const k of ["title", "subtitle"]) {
      if (ob[k] === undefined && k === "subtitle") continue;
      if (typeof ob[k] !== "string" || !Object.hasOwn(fields, ob[k] as string)) p.push(`object "${key}" ${k} must name one of its fields`);
    }
    if (ob.stages !== undefined) {
      const stages = Array.isArray(ob.stages) ? ob.stages : [];
      if (!stages.length) p.push(`object "${key}" stages must be a list of { id, name }`);
      const seen = new Set<string>();
      for (const s of stages) {
        const sid = isObj(s) && typeof s.id === "string" ? s.id : "";
        if (!keyName.test(sid)) p.push(`object "${key}" has a stage without a good id`);
        else if (seen.has(sid)) p.push(`object "${key}" stage "${sid}" is listed twice`);
        seen.add(sid);
        if (!isObj(s) || !text(s.name)) p.push(`object "${key}" stage "${sid}" has no name`);
        else if (s.tone !== undefined && !(PACK_TONES as readonly unknown[]).includes(s.tone)) p.push(`object "${key}" stage "${sid}" tone must be one of ${PACK_TONES.join(", ")}`);
      }
    }
  }
  const objectOf = (k: unknown) => (typeof k === "string" && isObj(objects[k]) ? (objects[k] as Record<string, unknown>) : null);
  const stagesOf = (k: unknown) => {
    const ob = objectOf(k);
    return Array.isArray(ob?.stages) ? (ob!.stages as Array<Record<string, unknown>>).map((s) => String(s?.id)) : [];
  };

  // Pages.
  const pages = Array.isArray(raw.pages) ? raw.pages : [];
  if (!pages.length) p.push("pages is missing: a pack has at least one page");
  const pageIds = new Set<string>();
  for (const pg of pages) {
    const pid = isObj(pg) && typeof pg.id === "string" ? pg.id : "";
    if (!KEY.test(pid)) p.push(`a page has no good id (${JSON.stringify(pid)})`);
    else if (pageIds.has(pid)) p.push(`page "${pid}" is listed twice`);
    else if (pid === "assets") p.push(`page "assets" is the host's own name`);
    pageIds.add(pid);
    if (!isObj(pg)) continue;
    for (const k of ["name", "title"]) if (!text(pg[k])) p.push(`page "${pid}" has no ${k}`);
    if (!(PACK_VIEWS as readonly unknown[]).includes(pg.view)) p.push(`page "${pid}" view must be one of ${PACK_VIEWS.join(", ")}`);
    if (pg.view === "board" || pg.view === "list") {
      const ob = objectOf(pg.object);
      if (!ob) p.push(`page "${pid}" shows object "${String(pg.object)}", which the pack does not declare`);
      else {
        if (pg.view === "board" && !stagesOf(pg.object).length) p.push(`page "${pid}" is a board of "${pg.object}", which has no stages`);
        const fields = isObj(ob.fields) ? ob.fields : {};
        for (const c of Array.isArray(pg.columns) ? pg.columns : []) if (typeof c !== "string" || !Object.hasOwn(fields, c)) p.push(`page "${pid}" column "${String(c)}" is not a field of "${pg.object}"`);
      }
    }
    if (pg.capability !== undefined && (typeof pg.capability !== "string" || !known(pg.capability))) p.push(`page "${pid}" needs capability "${String(pg.capability)}", which is not on this host or in the pack`);
    for (const g of Array.isArray(pg.glance) ? pg.glance : []) {
      if (!isObj(g) || !objectOf(g.object) || !stagesOf(g.object).includes(String(g.stage)) || !text(g.label)) p.push(`page "${pid}" glance ${JSON.stringify(g)} must name an object, one of its stages and a label`);
    }
  }
  const shown = pages.filter((pg) => isObj(pg) && !pg.hide);
  if (pages.length && !shown.length) p.push("every page is hidden: a pack shows at least one");

  // Agents: an ask or an event starts each, never a clock; each uses only what its role holds.
  const agents = Array.isArray(raw.agents) ? raw.agents : [];
  if (raw.agents !== undefined && !Array.isArray(raw.agents)) p.push("agents must be a list");
  const roleMap = extendAccess(base, { capabilities: Object.fromEntries(Object.entries(caps).map(([k, v]) => [k, String(v)])), roles: Object.fromEntries(Object.entries(roles).filter(([, v]) => isObj(v) && Array.isArray(v.grants)).map(([k, v]) => [k, { grants: (v as { grants: string[] }).grants }])) });
  const holds = (role: string, cap: string) => (roleMap.roles[role]?.grants ?? []).some((g) => grantCovers(g, cap));
  const agentIds = new Set<string>();
  for (const a of agents) {
    const aid = isObj(a) && typeof a.id === "string" ? a.id : "";
    if (!KEY.test(aid)) p.push(`an agent has no good id (${JSON.stringify(aid)})`);
    else if (agentIds.has(aid)) p.push(`agent "${aid}" is listed twice`);
    agentIds.add(aid);
    if (!isObj(a)) continue;
    for (const k of ["name", "about"]) if (!text(a[k])) p.push(`agent "${aid}" has no ${k}`);
    for (const k of TIMER_KEYS) if (k in a) p.push(`agent "${aid}" has "${k}": agents start on an ask or an event, never a timer`);
    const on = typeof a.on === "string" ? a.on : "";
    if (TIMER.test(on)) p.push(`agent "${aid}" starts on "${on}": agents start on an ask or an event, never a timer`);
    else if (on !== "ask") {
      const m = /^stage:([a-z][a-z0-9_-]*)\.([a-z][a-z0-9_-]*)$/.exec(on);
      const event = v2 ? /^event:([a-z][a-z0-9_-]*)\.(?:created|updated|deleted)$/.exec(on) : null;
      if (event) {
        if (!objectOf(event[1])) p.push(`agent "${aid}" starts on an event of "${event[1]}", which the pack does not declare`);
      } else if (!m) p.push(`agent "${aid}" on must be "ask" or "stage:<object>.<stage>"${v2 ? ' or "event:<object>.<created|updated|deleted>"' : ""} (got ${JSON.stringify(a.on ?? null)})`);
      else if (!stagesOf(m[1]).includes(m[2]!)) p.push(`agent "${aid}" starts on stage "${m[2]}" of "${m[1]}", which the pack does not declare`);
    }
    const role = typeof a.role === "string" ? a.role : "";
    if (!Object.hasOwn(roleMap.roles, role)) p.push(`agent "${aid}" acts as role "${role}", which is neither the pack's nor the host's`);
    const used = Array.isArray(a.capabilities) ? a.capabilities : [];
    if (!used.length) p.push(`agent "${aid}" names no capabilities`);
    for (const cap of used) {
      if (typeof cap !== "string" || !known(cap)) p.push(`agent "${aid}" uses "${String(cap)}", which is not on this host or in the pack`);
      else if (Object.hasOwn(roleMap.roles, role) && !holds(role, cap)) p.push(`agent "${aid}" uses "${cap}", which its role ${role} does not hold`);
    }
  }

  // Demo records: made up, marked so, and shaped like their objects.
  if (raw.demo !== undefined) {
    const demo = raw.demo;
    if (!isObj(demo) || demo.demo !== true) p.push('demo must say "demo": true: a pack ships made-up records only');
    const records = isObj(demo) && isObj(demo.records) ? demo.records : {};
    for (const [key, list] of Object.entries(records)) {
      const ob = objectOf(key);
      if (!ob) {
        p.push(`demo has records of "${key}", which the pack does not declare`);
        continue;
      }
      if (!Array.isArray(list)) {
        p.push(`demo records of "${key}" must be a list`);
        continue;
      }
      const fields = (isObj(ob.fields) ? ob.fields : {}) as Record<string, { type?: string }>;
      const stages = stagesOf(key);
      const ids = new Set<string>();
      for (const r of list) {
        const rid = isObj(r) && typeof r.id === "string" && r.id ? r.id : "";
        if (!rid) {
          p.push(`a demo ${key} has no id`);
          continue;
        }
        if (ids.has(rid)) p.push(`demo ${key} "${rid}" is listed twice`);
        ids.add(rid);
        const rec = r as Record<string, unknown>;
        if (stages.length && !stages.includes(String(rec.stage))) p.push(`demo ${key} "${rid}" is at stage ${JSON.stringify(rec.stage ?? null)}, not one of ${stages.join(", ")}`);
        if (!stages.length && rec.stage !== undefined) p.push(`demo ${key} "${rid}" has a stage, but "${key}" has none`);
        for (const [f, v] of Object.entries(rec)) {
          if (f === "id" || f === "stage") continue;
          const def = fields[f];
          if (!def) {
            p.push(`demo ${key} "${rid}" has "${f}", which is not a field of "${key}"`);
            continue;
          }
          if (v === null) continue;
          const ok = def.type === "text" ? typeof v === "string"
            : def.type === "boolean" ? typeof v === "boolean"
            : def.type === "date" ? typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v))
            : typeof v === "number" && Number.isFinite(v);
          if (ok && v2 && def.type === "currency" && !Number.isSafeInteger(v)) p.push(`demo ${key} "${rid}" ${f} must be whole minor units, such as 720 for £7.20 (got ${JSON.stringify(v)})`);
          if (!ok) p.push(`demo ${key} "${rid}" ${f} must be ${def.type === "date" ? "a YYYY-MM-DD date" : `a ${def.type === "text" ? "string" : def.type === "boolean" ? "boolean" : "number"}`} (got ${JSON.stringify(v)})`);
        }
      }
    }
  }

  if (p.length) throw new PackError(label, p);
  return raw as unknown as Pack;
}

/** A partner's overlay merged onto a pack, by key and id. Checked by the caller (readPack) as a whole pack. */
export function mergePack(pack: Pack, overlay: PackOverlay, where = "overlay"): Pack {
  const p: string[] = [];
  if (!isObj(overlay)) throw new PackError(`${pack.id} (${where})`, ["the overlay is not a JSON object"]);
  for (const k of ["id", "version", "contract"]) if (k in overlay) p.push(`an overlay cannot change the pack's ${k}`);
  const m = typeof overlay.extends === "string" ? /^([a-z][a-z0-9-]*)@(\^?\d+\.\d+\.\d+)$/.exec(overlay.extends) : null;
  if (!m) p.push(`extends must be "<pack id>@^x.y.z" (got ${JSON.stringify(overlay.extends ?? null)})`);
  else if (m[1] !== pack.id) p.push(`extends names pack "${m[1]}", but this is pack "${pack.id}"`);
  else if (!caretAllows(m[2]!, pack.version)) p.push(`extends ${overlay.extends}, but the release ships ${pack.id} ${pack.version}: the overlay must be brought up to this version`);
  if (p.length) throw new PackError(`${pack.id} (${where})`, p);

  const out: Pack = structuredClone({ ...pack, source: undefined });
  for (const k of ["name", "about", "icon", "currency"] as const) if (overlay[k] !== undefined) out[k] = overlay[k];
  Object.assign(out.capabilities, overlay.capabilities ?? {});
  for (const [role, r] of Object.entries(overlay.roles ?? {})) {
    const was = out.roles[role];
    out.roles[role] = {
      name: r.name ?? was?.name ?? "",
      ...((r.about ?? was?.about) !== undefined ? { about: r.about ?? was?.about } : {}),
      grants: [...new Set([...(was?.grants ?? []), ...(r.grants ?? [])])],
    };
  }
  for (const [key, ob] of Object.entries(overlay.objects ?? {})) {
    const was = out.objects[key];
    const fields = { ...(was?.fields ?? {}) };
    for (const [f, def] of Object.entries(ob.fields ?? {})) fields[f] = { ...fields[f], ...def } as PackField;
    let stages = was?.stages ? [...was.stages] : undefined;
    for (const s of ob.stages ?? []) {
      stages ??= [];
      const i = stages.findIndex((x) => x.id === s.id);
      if (i >= 0) stages[i] = { ...stages[i], ...s };
      else stages.push(s);
    }
    const { fields: _f, stages: _s, ...rest } = ob;
    out.objects[key] = { ...(was ?? {}), ...rest, fields, ...(stages ? { stages } : {}) } as PackObject;
  }
  for (const pg of overlay.pages ?? []) {
    const i = out.pages.findIndex((x) => x.id === pg.id);
    if (i >= 0) out.pages[i] = { ...out.pages[i], ...pg } as PackPage;
    else out.pages.push(pg as PackPage);
  }
  for (const a of overlay.agents ?? []) {
    const i = out.agents.findIndex((x) => x.id === a.id);
    if (i >= 0) out.agents[i] = { ...out.agents[i], ...a } as PackAgent;
    else out.agents.push(a as PackAgent);
  }
  if (overlay.demo !== undefined) out.demo = overlay.demo;
  delete out.source;
  return out;
}

const readJson = (path: string, label: string): unknown => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new PackError(label, [`${path} is not readable JSON: ${(e as Error).message}`]);
  }
};

export type ReadPackOptions = CheckPackOptions & {
  /** The partner's overlay folder for this pack (partner-layer/<pack id>/pack): its pack.json is merged when present. */
  overlay?: string;
};

/** One pack from its folder (pack.json, and demo.json beside it), with the partner's overlay, checked. */
export function readPack(dir: string, o: ReadPackOptions = {}): Pack {
  const file = join(dir, "pack.json");
  if (!existsSync(file)) throw new PackError(dir, [`${file} is missing`]);
  const raw = readJson(file, dir) as Record<string, unknown>;
  const demoFile = join(dir, "demo.json");
  if (isObj(raw) && raw.demo === undefined && existsSync(demoFile)) raw.demo = readJson(demoFile, dir);
  let pack = checkPack(raw, { ...o, where: o.where ?? dir });
  const overlayFile = o.overlay ? join(o.overlay, "pack.json") : null;
  if (overlayFile && existsSync(overlayFile)) {
    const overlay = readJson(overlayFile, `${pack.id} (${overlayFile})`) as PackOverlay;
    pack = checkPack(mergePack(pack, overlay, overlayFile), { ...o, where: `${dir} with ${overlayFile}` });
    pack.source = { dir, overlay: overlayFile, extends: overlay.extends };
  } else pack.source = { dir };
  return pack;
}

export type LoadPacksOptions = CheckPackOptions & {
  /** The partner's layer (partner-layer/): a pack's overlay is <partnerLayer>/<pack id>/pack/pack.json. */
  partnerLayer?: string;
};

/** Every pack in a release's packs/ folder (a folder holding pack.json, named as its pack id), checked. */
export function loadPacks(root: string, o: LoadPacksOptions = {}): Pack[] {
  if (!existsSync(root)) return [];
  const packs: Pack[] = [];
  for (const d of readdirSync(root).sort()) {
    const dir = join(root, d);
    if (!statSync(dir).isDirectory() || !existsSync(join(dir, "pack.json"))) continue;
    const pack = readPack(dir, { ...o, overlay: o.partnerLayer ? join(o.partnerLayer, d, "pack") : undefined });
    if (pack.id !== d) throw new PackError(`${pack.id} (${dir})`, [`folder "${d}" holds pack "${pack.id}"; a pack's folder is its id`]);
    packs.push(pack);
  }
  return packs;
}

/** What packs add to the host's role map: their roles and capabilities, for accessPolicy() / extendAccess(). */
export function packAccess(packs: Pack[]): { roles: Record<string, AccessRole>; capabilities: Record<string, string> } {
  const roles: Record<string, AccessRole> = {};
  const capabilities: Record<string, string> = {};
  for (const pack of packs) {
    Object.assign(capabilities, pack.capabilities);
    for (const [role, r] of Object.entries(pack.roles)) roles[role] = { name: r.name, ...(r.about ? { about: r.about } : {}), grants: r.grants };
  }
  return { roles, capabilities };
}

/** The pack's pages a person may see, in the pack's order: hidden ones gone. */
export const packPages = (pack: Pack) => pack.pages.filter((pg) => !pg.hide);
/** The capability a page needs. */
export const pageCapability = (pack: Pack, page: PackPage) => page.capability ?? `${pack.id}.read`;
/** A page's address: the first page at /b/<id>, the rest at /b/<id>/<page>. */
export const pageHref = (pack: Pack, page: PackPage) => (packPages(pack)[0]?.id === page.id ? `/b/${pack.id}` : `/b/${pack.id}/${page.id}`);

// ---------------------------------------------------------------------------------------------------------------------
// Drawing: a pack's page as the kit's <main> (packages/ui/kit: k-page-head, k-tabs, k-glance, k-board, k-list). The
// host puts it in its own shell (frame), so a pack page carries the same nav as every other page of the host.

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
const icon = (name: string) => `<svg class="i" aria-hidden="true"><use href="#i-${esc(name)}"/></svg>`;

/** One value as a person reads it. */
export function packValue(pack: Pack, field: PackField | undefined, v: PackValue | undefined): string {
  if (v === null || v === undefined || v === "") return "";
  switch (field?.type) {
    case "currency":
      try {
        if (pack.contract >= 2) return displayMoney(v as number, pack.currency!);
        return new Intl.NumberFormat("en", { style: "currency", currency: pack.currency ?? "USD", maximumFractionDigits: 0, currencyDisplay: "narrowSymbol" }).format(Number(v));
      } catch {
        return String(v);
      }
    case "percent":
      return `${Number(v).toLocaleString("en", { maximumFractionDigits: 1 })}%`;
    case "number":
      return Number(v).toLocaleString("en", { maximumFractionDigits: 2 });
    case "boolean":
      return v ? "Yes" : "No";
    case "date": {
      const d = new Date(`${String(v)}T00:00:00Z`);
      return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    }
    default:
      return String(v);
  }
}

export type PackDraw = {
  /** The page to draw. */
  page: PackPage;
  /** Every record of each object the page reads (the pack's demo, or the host's records()). */
  records: Record<string, PackRecord[]>;
  /** The pages this person may open, for the tabs. */
  pages: PackPage[];
  /** Whether these records are the pack's demo records (a pill says so). */
  demo: boolean;
  /** The host's role map with the pack added, for the team page (who may do what). */
  access?: AccessPolicy;
};

const stageOf = (ob: PackObject, id: unknown) => ob.stages?.find((s) => s.id === id);

/** A pack page's <main>: its head, its tabs, its glance and its view. Pure: HTML, every value escaped. */
export function packMain(pack: Pack, v: PackDraw): string {
  const page = v.page;
  const head = `      <div class="k-page-head" data-band="head">
        <div><h1>${esc(page.title)}</h1>${page.about ? `<p>${esc(page.about)}</p>` : ""}</div>
        ${v.demo && v.page.view !== "team" ? `<span class="k-pill" data-tone="info">${icon("sparkles")}Demo records</span>` : ""}
      </div>`;
  const tabs = v.pages.length > 1
    ? `      <div class="k-tabs" role="tablist" aria-label="${esc(pack.name)} pages" data-hash="off">
        ${v.pages.map((pg) => `<a class="k-tab" role="tab" href="${esc(pageHref(pack, pg))}" aria-selected="${pg.id === page.id}">${icon(pg.icon ?? "circle")}${esc(pg.name)}</a>`).join("\n        ")}
      </div>`
    : "";
  const parts = [head, tabs];
  if (page.glance?.length) parts.push(glance(pack, v));
  if (page.view === "board") parts.push(board(pack, v));
  else if (page.view === "list") parts.push(list(pack, v));
  else parts.push(team(pack, v));
  return parts.filter(Boolean).join("\n");
}

function glance(pack: Pack, v: PackDraw): string {
  const stats = (v.page.glance ?? []).map((g) => {
    const ob = pack.objects[g.object]!;
    const n = (v.records[g.object] ?? []).filter((r) => r.stage === g.stage).length;
    const stage = stageOf(ob, g.stage);
    // A number links to where its records are: this page's column when it shows them, else the page that does.
    const here = v.page.object === g.object && v.page.view === "board";
    const there = v.pages.find((pg) => pg.object === g.object);
    const href = here ? `#stage-${g.stage}` : there ? pageHref(pack, there) : "";
    const tone = n === 0 ? "" : stage?.tone ? ` data-tone="${esc(stage.tone)}"` : "";
    const body = `<b>${n}</b><span>${esc(g.label)}</span>`;
    return href ? `<a class="k-stat" href="${esc(href)}"${tone}${n === 0 ? " data-zero" : ""}>${body}</a>` : `<div class="k-stat"${tone}${n === 0 ? " data-zero" : ""}>${body}</div>`;
  });
  return `      <section class="k-glance" data-band="glance" aria-label="At a glance">
        ${stats.join("\n        ")}
      </section>`;
}

function columnsOf(ob: PackObject, page: PackPage): string[] {
  const all = Object.keys(ob.fields);
  return (page.columns?.length ? page.columns : all).filter((f) => f !== ob.title && f !== ob.subtitle);
}

function board(pack: Pack, v: PackDraw): string {
  const ob = pack.objects[v.page.object!]!;
  const rows = v.records[v.page.object!] ?? [];
  const foot = columnsOf(ob, v.page).slice(0, 2);
  const cols = (ob.stages ?? []).map((s) => {
    const here = rows.filter((r) => r.stage === s.id);
    const cards = here.length
      ? here.map((r) => {
        const sub = ob.subtitle ? packValue(pack, ob.fields[ob.subtitle], r[ob.subtitle]) : "";
        // Each value with its field's label, so a bare number on a card says what it counts.
        const bits = foot.flatMap((f) => {
          const val = packValue(pack, ob.fields[f], r[f]);
          return val ? [`<span>${esc(ob.fields[f]!.label)} <b>${esc(val)}</b></span>`] : [];
        });
        return `<div class="k-card"${s.tone ? ` data-tone="${esc(s.tone)}"` : ""}><b>${esc(packValue(pack, ob.fields[ob.title], r[ob.title]))}</b>${sub ? `<span class="k-muted">${esc(sub)}</span>` : ""}${bits.length ? `<span class="k-card-foot">${bits.join("")}</span>` : ""}</div>`;
      }).join("\n          ")
      : `<p class="k-empty">${icon("inbox")}<span>None ${esc(s.name.toLowerCase())}.</span></p>`;
    return `        <section class="k-col" id="stage-${esc(s.id)}"${s.tone ? ` data-tone="${esc(s.tone)}"` : ""} aria-label="${esc(s.name)}">
          <h3 class="k-col-head"><span>${esc(s.name)}</span><span class="k-count">${here.length}</span></h3>
          ${cards}
        </section>`;
  });
  return `      <section class="k-band" data-band="work" aria-labelledby="work-h">
        <div class="k-band-head"><h2 id="work-h">${esc(ob.plural)} by stage <span class="k-count">${rows.length}</span></h2></div>
        <div class="k-board">
${cols.join("\n")}
        </div>
      </section>`;
}

function list(pack: Pack, v: PackDraw): string {
  const ob = pack.objects[v.page.object!]!;
  const rows = v.records[v.page.object!] ?? [];
  const cols = columnsOf(ob, v.page);
  const staged = Boolean(ob.stages?.length);
  const grid = [`minmax(0, 1.6fr)`, ...cols.map(() => "minmax(0, 1fr)"), ...(staged ? ["auto"] : [])].join(" ");
  // On a phone the title, the first column and the stage stay; the other columns wait for a wider screen.
  const phone = ["minmax(0, 1fr)", ...(cols.length ? ["auto"] : []), ...(staged ? ["auto"] : [])].join(" ");
  const hide = (i: number) => (i ? " k-hide-phone" : "");
  const headRow = `<div class="k-list-head"><span class="k-label">${esc(ob.fields[ob.title]?.label ?? ob.name)}</span>${cols.map((f, i) => `<span class="k-label${hide(i)}">${esc(ob.fields[f]!.label)}</span>`).join("")}${staged ? `<span class="k-label">Stage</span>` : ""}</div>`;
  const body = rows.map((r) => {
    const sub = ob.subtitle ? packValue(pack, ob.fields[ob.subtitle], r[ob.subtitle]) : "";
    const s = staged ? stageOf(ob, r.stage) : undefined;
    // A phone hides the list's head, so the column it keeps carries its own label there.
    const cells = cols.map((f, i) => {
      const val = esc(packValue(pack, ob.fields[f], r[f]));
      return i ? `<span class="k-hide-phone">${val}</span>` : `<span>${val ? `<span class="k-only-phone k-muted">${esc(ob.fields[f]!.label)}</span> ` : ""}${val}</span>`;
    }).join("");
    const pill = staged ? `<span class="k-pill"${s?.tone ? ` data-tone="${esc(s.tone)}"` : ""}>${esc(s?.name ?? r.stage ?? "")}</span>` : "";
    return `<div class="k-row"><span class="k-row-main"><span class="k-row-text"><b>${esc(packValue(pack, ob.fields[ob.title], r[ob.title]))}</b>${sub ? `<span>${esc(sub)}</span>` : ""}</span></span>${cells}${pill}</div>`;
  });
  const inner = rows.length
    ? `<div class="k-list" style="--cols: ${grid}; --cols-phone: ${phone}">
          ${headRow}
          ${body.join("\n          ")}
        </div>`
    : `<p class="k-empty">${icon("inbox")}<span>No ${esc(ob.plural.toLowerCase())} yet.</span></p>`;
  return `      <section class="k-band" data-band="work" aria-labelledby="work-h">
        <div class="k-band-head"><h2 id="work-h">${esc(ob.plural)} <span class="k-count">${rows.length}</span></h2></div>
        ${inner}
      </section>`;
}

function team(pack: Pack, v: PackDraw): string {
  const caps = Object.keys(pack.capabilities);
  // Every role that holds something here: the pack's own, then the host's that reach it through their own grants.
  const map = v.access?.map ?? extendAccess(ACCESS, packAccess([pack]));
  const holds = (role: string) => caps.filter((cap) => (map.roles[role]?.grants ?? []).some((g) => grantCovers(g, cap)));
  type Row = { names: string[]; about: string; held: string[]; own: boolean };
  const rows: Row[] = Object.keys(pack.roles)
    .map((id) => ({ names: [map.roles[id]?.name ?? id], about: pack.roles[id]!.about ?? "", held: holds(id), own: true }))
    .filter((x) => x.held.length);
  // The host's roles, one row per set of rights: five roles that all only read say so once.
  for (const id of Object.keys(map.roles).filter((r) => !Object.hasOwn(pack.roles, r))) {
    const held = holds(id);
    if (!held.length) continue;
    const name = map.roles[id]?.name ?? id;
    const same = rows.find((x) => !x.own && x.held.join() === held.join());
    if (same) {
      same.names.push(name);
      same.about = "The host's roles that hold the same here";
    } else rows.push({ names: [name], about: map.roles[id]?.about ?? "A role on this host", held, own: false });
  }
  const roleRows = rows.map(({ names, about, held, own }) => {
    const may = held.length === caps.length ? "Everything here" : held.map((c) => pack.capabilities[c]).join(" · ");
    return `<div class="k-row"><span class="k-row-main"><span class="k-row-text"><b>${esc(names.join(", "))}</b><span>${esc(about)}</span></span></span><span class="k-row-text k-hide-phone"><span data-wrap>${esc(may)}</span></span><span class="k-pill"${own ? ' data-tone="live"' : ""}>${held.length} of ${caps.length}</span></div>`;
  });
  const agents = pack.agents.filter((a) => !a.off);
  const on = (a: PackAgent) => {
    if (a.on === "ask") return "When someone asks";
    const m = /^(stage|event):([^.]+)\.(.+)$/.exec(a.on);
    const ob = m ? pack.objects[m[2]!] : undefined;
    const noun = ob?.name.toLowerCase() ?? "";
    const what = m?.[1] === "stage" && ob ? (stageOf(ob, m[3]!)?.name ?? m[3]!).toLowerCase() : m?.[3];
    return ob ? `When ${/^[aeiou]/.test(noun) ? "an" : "a"} ${noun} is ${what}` : a.on;
  };
  const agentRows = agents.map((a) => `<div class="k-row"><span class="k-row-main">${icon("bot")}<span class="k-row-text"><b>${esc(a.name)}</b><span>${esc(a.about)}</span></span></span><span class="k-row-text k-hide-phone"><span>${esc(on(a))}</span></span><span class="k-pill">${esc(map.roles[a.role]?.name ?? a.role)}</span></div>`);
  return `      <section class="k-band" data-band="roles" aria-labelledby="roles-h">
        <div class="k-band-head"><h2 id="roles-h">Who may do what <span class="k-count">${rows.length}</span></h2></div>
        <div class="k-list" style="--cols: minmax(220px, 1fr) minmax(0, 2.2fr) auto; --cols-phone: minmax(0, 1fr) auto">
          ${roleRows.join("\n          ")}
        </div>
      </section>
      <section class="k-band" data-band="agents" aria-labelledby="agents-h">
        <div class="k-band-head"><h2 id="agents-h">Agents <span class="k-count">${agents.length}</span></h2></div>
        ${agents.length ? `<div class="k-list" style="--cols: minmax(0, 2fr) minmax(0, 1fr) auto; --cols-phone: minmax(0, 1fr) auto">
          ${agentRows.join("\n          ")}
        </div>
        <p class="k-muted">Each starts only when someone asks or a record reaches its stage, never on a clock.</p>` : `<p class="k-empty">${icon("bot")}<span>No agents in this pack.</span></p>`}
      </section>`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Mounting: the pack's pages and its read API on a host.

type Ctx = { req: { path: string; url: string; param(name: string): string | undefined } };
type App = { get(path: string, handler: (c: Ctx) => Response | Promise<Response>): unknown };

/** The parts a host's frame draws a pack page from. */
export type PackFrameParts = { id: string; title: string; main: string; status: number };

export type MountPackOptions = {
  pack: Pack;
  host: Pick<BlockHost, "user" | "can"> & { access?: AccessPolicy };
  /** The host's sign-in page (default /sign-in): a person with no session is sent there, with next=<the page>. */
  signInPath?: string;
  /**
   * The host's own page around a pack page (its shell and nav), given the page's <main>. Without it the page is served
   * on its own, with no shell.
   */
  frame?(c: Ctx, user: BlockUser, parts: PackFrameParts): string | Promise<string>;
  /**
   * The records a page shows, by object. Without it the pack's demo records are shown, marked as demo. A host with its
   * own records (a partner's real ones) gives them here; they never go into the pack.
   */
  records?(object: string, c: Ctx, user: BlockUser): PackRecord[] | Promise<PackRecord[]>;
};

const htmlHeaders = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "content-security-policy": "frame-ancestors 'none'" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const bare = (title: string, main: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title></head><body><main id="main">${main}</main></body></html>`;

/**
 * Serve a pack on a host: its pages at /b/<id> and /b/<id>/<page> (a person with no session goes to sign in; one
 * without the page's capability gets 403; an unknown page 404), and its read API at /api/b/<id>/pack (what the pack
 * declares and which pages this person may open) and /api/b/<id>/records/<object>. Mount it after the host's /api
 * guard and the blocks.
 */
export function mountPack(app: App, o: MountPackOptions): void {
  const { pack, host } = o;
  const signIn = o.signInPath ?? "/sign-in";
  const read = `${pack.id}.read`;
  const pages = () => packPages(pack);
  const recordsFor = async (object: string, c: Ctx, user: BlockUser) => (o.records ? await o.records(object, c, user) : pack.demo?.records[object] ?? []);
  const draw = async (c: Ctx, user: BlockUser, parts: PackFrameParts) => {
    const html = o.frame ? await o.frame(c, user, parts) : bare(parts.title, parts.main);
    return new Response(html, { status: parts.status, headers: htmlHeaders });
  };
  const note = (title: string, why: string) => `      <div class="k-page-head" data-band="head">
        <div><h1>${esc(title)}</h1></div>
      </div>
      <p class="k-note" data-tone="warn" role="alert">${icon("lock")}<span>${esc(why)}</span></p>`;

  const page = async (c: Ctx, pageId: string | null) => {
    const user = host.user(c);
    if (!user) {
      const u = new URL(c.req.url);
      return new Response(null, { status: 302, headers: { location: `${signIn}?next=${encodeURIComponent(u.pathname + u.search)}`, "cache-control": "no-store" } });
    }
    const all = pages();
    const pg = pageId === null ? all[0] : all.find((x) => x.id === pageId);
    if (!pg) return draw(c, user, { id: pack.id, title: pack.name, status: 404, main: note(`${pack.name}: no such page`, `This pack has no page "${pageId}".`) });
    if (!host.can(user, pageCapability(pack, pg))) {
      return draw(c, user, { id: pack.id, title: pg.name, status: 403, main: note(pg.title, `Your role does not open this page. It needs "${pack.capabilities[pageCapability(pack, pg)] ?? pageCapability(pack, pg)}".`) });
    }
    const open = all.filter((x) => host.can(user, pageCapability(pack, x)));
    const wanted = new Set<string>([pg.object, ...(pg.glance ?? []).map((g) => g.object)].filter((x): x is string => Boolean(x)));
    const records: Record<string, PackRecord[]> = {};
    for (const ob of wanted) records[ob] = await recordsFor(ob, c, user);
    const main = packMain(pack, { page: pg, pages: open, records, demo: !o.records && Boolean(pack.demo), ...(host.access ? { access: host.access } : {}) });
    return draw(c, user, { id: pack.id, title: pg.name, status: 200, main });
  };
  app.get(`/b/${pack.id}`, (c) => page(c, null));
  app.get(`/b/${pack.id}/:page`, (c) => page(c, c.req.param("page") ?? ""));

  app.get(`/api/b/${pack.id}/pack`, (c) => {
    const user = host.user(c);
    if (!user) return json({ detail: "Not signed in" }, 401);
    if (!host.can(user, read)) return json({ detail: `Needs ${read}` }, 403);
    const { demo, source: _source, ...declared } = pack;
    return json({
      ...declared,
      demo: Boolean(demo) && !o.records,
      pages: pages().map((pg) => ({ ...pg, href: pageHref(pack, pg), open: host.can(user, pageCapability(pack, pg)) })),
      agents: pack.agents.filter((a) => !a.off),
    });
  });
  app.get(`/api/b/${pack.id}/records/:object`, async (c) => {
    const user = host.user(c);
    if (!user) return json({ detail: "Not signed in" }, 401);
    if (!host.can(user, read)) return json({ detail: `Needs ${read}` }, 403);
    const object = c.req.param("object") ?? "";
    if (!Object.hasOwn(pack.objects, object)) return json({ detail: `No object "${object}" in pack ${pack.id}` }, 404);
    return json({ object, demo: !o.records && Boolean(pack.demo), data: await recordsFor(object, c, user) });
  });
}
