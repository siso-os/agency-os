import { createHash } from "node:crypto";
import type { Pack, PackOverlay } from "../pack.ts";

export type Port = { id: string; capability: string };
export type PackRegistration = {
  schema: "PackRegistration.v1";
  id: string;
  version: string;
  audience: "core" | "domain" | "private";
  digest: string;
  hostApiRange: string;
  priorReaderVersion: string;
  compatibility: { oldClient: true; fallback: "read-only" | "disable"; retirementTest: string };
  manifest: Omit<Pack, "source">;
  overlay?: PackOverlay;
  requires: string[];
  routes: string[]; // Additional paths. The manifest's page routes are reserved automatically.
  queries: Port[];
  commands: Port[];
  jobs: (Port & { owner: string })[];
  effects: Port[];
  uiSlots: { id: string; page: string }[];
  migrations: string[];
};

export type Composition = {
  hostApiVersion: string;
  enabled: readonly string[];
  // Supplied independently by the parent build. A pack cannot grant itself more scope.
  roleScopes: Readonly<Record<string, readonly string[]>>;
};

// Sort keys before hashing. Inspect descriptors before reading values so a build never
// calls manifest getters or toJSON. Only dense arrays and plain JSON records cross here.
function data(value: unknown): unknown {
  if (value === null || typeof value === "boolean" || typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!value || typeof value !== "object") throw new Error("expected declarative JSON");
  const array = Array.isArray(value);
  if (Object.getPrototypeOf(value) !== (array ? Array.prototype : Object.prototype))
    throw new Error("expected plain JSON");
  const keys = Reflect.ownKeys(value);
  if (array && keys.length !== value.length + 1) throw new Error("invalid JSON array");
  const entries = keys.filter(key => !array || key !== "length").map((key, i) => {
    const d = Object.getOwnPropertyDescriptor(value, key)!;
    if (typeof key !== "string" || !d.enumerable || !("value" in d) ||
        (array && key !== String(i)) || ["__proto__", "prototype", "constructor"].includes(key))
      throw new Error("invalid JSON property");
    return [key, data(d.value)] as const;
  });
  return array ? entries.map(([, v]) => v) :
    Object.fromEntries(entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

function seal(declaration: Omit<PackRegistration, "digest">): PackRegistration {
  const digest = createHash("sha256").update(JSON.stringify(declaration)).digest("hex");
  return { ...declaration, digest };
}

export function registerPack(input: Omit<PackRegistration, "digest">): PackRegistration {
  const { digest: _, ...declaration } = data(input) as PackRegistration;
  return seal(declaration);
}

export function verifyRegistration(input: PackRegistration): PackRegistration {
  const { digest, ...declaration } = data(input) as PackRegistration;
  const checked = seal(declaration);
  if (digest !== checked.digest) throw new Error("registration digest mismatch");
  return checked;
}
