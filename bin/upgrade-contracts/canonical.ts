import { createHash } from "node:crypto";

/** UTF-8 JSON, keys sorted by UTF-16 code unit (including numeric-looking keys).
 * Only data properties are allowed. JSON.stringify alone silently drops some values. */
export function canonical(value: unknown): string {
  const active = new Set<object>();
  function encode(v: unknown): string {
    if (v === null || typeof v === "boolean" || typeof v === "string") return JSON.stringify(v);
    if (typeof v === "number" && Number.isFinite(v)) return JSON.stringify(v);
    if (typeof v !== "object" || active.has(v)) throw Error("invalid JSON value");
    active.add(v);
    const array = Array.isArray(v);
    const proto = Object.getPrototypeOf(v);
    if (!array && proto !== Object.prototype && proto !== null) throw Error("non-JSON object");
    const keys = Object.keys(v);
    if (Reflect.ownKeys(v).length !== keys.length + Number(array)) throw Error("hidden JSON property");
    if (array && keys.length !== v.length) throw Error("sparse array");
    if (!array) keys.sort();
    const parts = keys.map((key, index) => {
      if (array && key !== String(index)) throw Error("invalid array key");
      const field = Object.getOwnPropertyDescriptor(v, key);
      if (!field || !("value" in field)) throw Error("accessor in JSON");
      return (array ? "" : JSON.stringify(key) + ":") + encode(field.value);
    });
    active.delete(v);
    return array ? "[" + parts.join(",") + "]" : "{" + parts.join(",") + "}";
  }
  return encode(value);
}

export function sha256(bytes: string | Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function digest(value: unknown): string {
  return sha256(canonical(value));
}
