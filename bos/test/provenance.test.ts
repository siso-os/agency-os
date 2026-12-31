// Every component file in the parts (bos/src) and the kit (ui/src) names where it came from on line 1:
// `// uihub: <id>` for a UI Hub pick or one registered there, `// origin: <source>` for anything else.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MARK = /^\/\/ (uihub: [a-z0-9][\w:.-]*( \(.*\))?|origin: \S.*)$/;

function tsx(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "node_modules" || name === "test" ? [] : tsx(full);
    return name.endsWith(".tsx") && !name.includes(".test.") ? [full] : [];
  });
}

const unmarked = (files: { file: string; text: string }[]) =>
  files.filter(({ text }) => !MARK.test(text.split("\n", 1)[0]!.trim())).map(({ file }) => file);

describe("component provenance", () => {
  it("knows a mark from a near miss", () => {
    expect(unmarked([
      { file: "a", text: "// uihub: lib:bos-frame\nexport {}" },
      { file: "b", text: "// origin: built here for the quote page\n" },
      { file: "c", text: "import x from 'y';\n// uihub: lib:late" },
      { file: "d", text: "// uihub:\n" },
      { file: "e", text: "/* uihub: lib:block */\n" },
    ])).toEqual(["c", "d", "e"]);
  });

  it("every component file in the bank and the kit names its source on line 1", () => {
    const files = ["bos/src", "ui/src"].flatMap((dir) => tsx(path.join(root, dir)))
      .map((file) => ({ file: path.relative(root, file), text: readFileSync(file, "utf8") }));
    expect(files.length).toBeGreaterThan(40);
    expect(unmarked(files)).toEqual([]);
  });
});
