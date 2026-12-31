// The one permission model of the SISO blocks: which capabilities a block may ask its host for (host.can), and which
// roles hold them. The map is ../access.json, shipped in base. A host loads it with accessPolicy() and uses the policy as
// its can(); it may add its own roles (or change what a base role holds) and its own capabilities, but a block's
// capability means the same on every host. A capability the map does not hold is refused, whoever asks.
import { readFileSync } from "node:fs";
import type { BlockUser } from "./index.ts";

export type AccessRole = { name?: string; about?: string; grants: string[] };
export type AccessMap = {
  /** Every capability a block may ask for, with what it lets a person do. */
  capabilities: Record<string, string>;
  /** Role (as the host names it on BlockUser.roles) -> what it holds. */
  roles: Record<string, AccessRole>;
};

export type AccessPolicy = {
  map: AccessMap;
  /** The host's can(): true when one of the person's roles holds the capability. Unknown capabilities are refused. */
  can(user: Pick<BlockUser, "roles">, capability: string): boolean;
  /** True when the map holds this capability. */
  known(capability: string): boolean;
  /** Every capability one role holds, wildcards spelled out, in the map's order. */
  grants(role: string): string[];
  /** Every capability a person holds through all their roles. */
  capabilitiesOf(user: Pick<BlockUser, "roles">): string[];
  /** The roles that hold a capability, in the map's order (the sso block's tool roles). */
  rolesHolding(capability: string): string[];
};

/** Base's own map, as shipped (../access.json). */
export const ACCESS: AccessMap = JSON.parse(readFileSync(new URL("../access.json", import.meta.url), "utf8"));

/** The block id of a capability: "chat.read" -> "chat". */
export const blockOf = (capability: string) => capability.slice(0, Math.max(0, capability.indexOf(".")));

/** One grant against one capability: "*", "<block>.*", "*.<verb>" or the capability itself. */
export function grantCovers(grant: string, capability: string): boolean {
  if (grant === "*" || grant === capability) return true;
  const dot = capability.indexOf(".");
  if (dot <= 0) return false;
  return grant === `${capability.slice(0, dot)}.*` || grant === `*.${capability.slice(dot + 1)}`;
}

export type AccessOptions = {
  /** The map to start from (default: base's own). */
  map?: AccessMap;
  /** The host's own roles: added, or replacing a base role of the same name. */
  roles?: Record<string, AccessRole | string[]>;
  /** The host's own capabilities (its own modules), added to the map. A base capability cannot be redefined. */
  capabilities?: Record<string, string>;
  /** Throw on an unknown capability instead of refusing it (tests: a block asking for one fails loudly). */
  strict?: boolean;
  /** Called once per unknown capability asked for (default: one JSON log line). */
  onUnknown?(capability: string): void;
};

/** The map with a host's own roles and capabilities added. */
export function extendAccess(base: AccessMap, options: Pick<AccessOptions, "roles" | "capabilities"> = {}): AccessMap {
  const capabilities = { ...base.capabilities };
  for (const [cap, about] of Object.entries(options.capabilities ?? {})) {
    if (cap in base.capabilities) throw new Error(`access: ${cap} is a base capability; a host cannot redefine it`);
    if (!/^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/.test(cap)) throw new Error(`access: ${cap} is not <block>.<verb>`);
    capabilities[cap] = about;
  }
  const roles = { ...base.roles };
  for (const [role, value] of Object.entries(options.roles ?? {})) roles[role] = Array.isArray(value) ? { grants: value } : value;
  return { capabilities, roles };
}

/** The policy a host uses as its can(), from base's map plus the host's own roles and capabilities. */
export function accessPolicy(options: AccessOptions = {}): AccessPolicy {
  const map = extendAccess(options.map ?? ACCESS, options);
  const all = Object.keys(map.capabilities);
  const warned = new Set<string>();
  const unknown = (capability: string) => {
    if (options.strict) throw new Error(`access: "${capability}" is not in the role map (host/access.json); add it there and to the block's block.json`);
    if (warned.has(capability)) return;
    warned.add(capability);
    (options.onUnknown ?? ((cap: string) => console.error(JSON.stringify({ event: "access.unknown_capability", capability: cap }))))(capability);
  };
  const expanded = new Map<string, string[]>();
  const grants = (role: string) => {
    let list = expanded.get(role);
    if (!list) {
      const held = map.roles[role]?.grants ?? [];
      list = all.filter((cap) => held.some((g) => grantCovers(g, cap)));
      expanded.set(role, list);
    }
    return list;
  };
  const known = (capability: string) => Object.hasOwn(map.capabilities, capability);
  return {
    map,
    known,
    grants,
    can(user, capability) {
      if (!known(capability)) {
        unknown(capability);
        return false;
      }
      return user.roles.some((r) => grants(r).includes(capability));
    },
    capabilitiesOf: (user) => all.filter((cap) => user.roles.some((r) => grants(r).includes(cap))),
    rolesHolding: (capability) => Object.keys(map.roles).filter((r) => grants(r).includes(capability)),
  };
}
