import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";

export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export type Objects = ReadonlyMap<string, string>;

// Keys in this manifest are hashes of relative object keys. No paths cross the report boundary.
export async function objects(root: string): Promise<Objects> {
  const manifest = new Map<string, string>();
  async function visit(path: string, key: string) {
    const stat = await lstat(path);
    if (stat.isDirectory()) {
      for (const child of await readdir(path)) await visit(join(path, child), key ? key + "/" + child : child);
    } else {
      if (!stat.isFile() || !key) throw Error("UNSUPPORTED_OBJECT");
      const digest = createHash("sha256");
      for await (const bytes of createReadStream(path)) digest.update(bytes);
      manifest.set(hash(key), digest.digest("hex"));
    }
  }
  try {
    await visit(root, "");
    return manifest;
  } catch {
    throw Error("OBJECT_READ_REFUSED");
  }
}
export function compareObjects(before: Objects, after: Objects) {
  const issues = [];
  for (const keyHash of new Set([...before.keys(), ...after.keys()])) {
    if (before.get(keyHash) !== after.get(keyHash)) {
      const category = !after.has(keyHash) ? "object-missing" : !before.has(keyHash) ? "object-added" : "object-changed";
      issues.push({ category, keyHash });
    }
  }
  return issues;
}
