// A client's page carries the client's name and mark. Nothing of ours is in what a browser gets: page, style or script.
// And every block that ships says in its own folder that it is MIT.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { clientKitFile } from "../src/kit-files.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const OURS = /s[i]so|lion/i;
const kit = [join(ROOT, "ui-kit"), join(ROOT, "../ui/kit")].find((dir) => existsSync(join(dir, "siso.css")));

describe("the kit's files as a client gets them", () => {
  it.skipIf(!kit)("hold every icon and rule, and no name or mark of ours", () => {
    for (const name of ["siso.css", "siso.js"]) {
      const raw = readFileSync(join(kit!, name), "utf8"), given = clientKitFile(raw, "house");
      expect(raw, "the planted case: the file as it is does carry it").toMatch(OURS);
      expect(given).not.toMatch(OURS);
      const icons = (s: string) => [...s.matchAll(/id=\\?"(i-[a-z0-9-]+)/g)].map((m) => m[1]).filter((id) => id !== "i-lion");
      expect(icons(given)).toEqual(icons(raw));
    }
    expect(clientKitFile(readFileSync(join(kit!, "siso.js"), "utf8"))).toContain("Hugeicons");
    expect(clientKitFile(readFileSync(join(kit!, "siso.css"), "utf8"))).toContain(".k .k-mark {");
    expect(() => new Function(clientKitFile(readFileSync(join(kit!, "siso.js"), "utf8")))).not.toThrow();
  });
  it("draws our mark only for a host that names it", () => {
    const sprite = '<symbol id=\\"i-house\\">h</symbol><symbol id=\\"i-lion\\"><path/></symbol>';
    expect(clientKitFile(sprite, "lion")).toContain("i-lion");
    expect(clientKitFile(sprite)).toBe('<symbol id=\\"i-house\\">h</symbol>');
  });
});

it("every block says MIT, in its LICENSE and its package.json", () => {
  const blocks = readdirSync(ROOT, { withFileTypes: true }).filter((one) => one.isDirectory() && one.name !== "node_modules" && existsSync(join(ROOT, one.name, "package.json"))).map((one) => one.name);
  expect(blocks).toContain("host");
  const without = blocks.filter((id) => {
    const at = join(ROOT, id, "LICENSE"), text = existsSync(at) ? readFileSync(at, "utf8") : "";
    return !text.startsWith("MIT License\n") || !text.includes("Permission is hereby granted, free of charge") || JSON.parse(readFileSync(join(ROOT, id, "package.json"), "utf8")).license !== "MIT";
  });
  expect(without).toEqual([]);
});
