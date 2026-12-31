// Every word the chat screen shows is in its catalog (web/i18n.ts, Vietnamese and English), so a host that asks for
// English gets no Vietnamese. Literal strings, template text and JSX text in web/ are parsed (oxc, through rolldown, as
// ui/test/no-vietnamese-literals.test.ts does for the kit); comments are not nodes.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseAst } from "rolldown/parseAst";
import { describe, expect, it } from "vitest";

const WEB = fileURLToPath(new URL("../web/", import.meta.url));
const vietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/iu;

function violations(file: string): string[] {
  const code = readFileSync(file, "utf8");
  const found: string[] = [];
  const line = (offset: number) => code.slice(0, offset).split("\n").length;
  const visit = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(visit);
    const n = node as { type?: string; start?: number; value?: unknown };
    const raw = n.type === "Literal" && typeof n.value === "string" ? n.value
      : n.type === "JSXText" && typeof n.value === "string" ? n.value
      : n.type === "TemplateElement" ? ((n.value as { cooked?: string | null; raw: string }).cooked ?? (n.value as { raw: string }).raw)
      : null;
    // A regular expression's source is not a word on the screen (fold() maps đ to d).
    if (raw !== null && vietnamese.test(raw.normalize("NFC"))) found.push(`${relative(WEB, file)}:${line(n.start ?? 0)}: ${raw.trim().slice(0, 60)}`);
    for (const [k, v] of Object.entries(n)) if (k !== "parent") visit(v);
  };
  visit(parseAst(code, { lang: file.endsWith("x") ? "tsx" : "ts" }));
  return found;
}

describe("chat screen words", () => {
  it("has no Vietnamese outside its catalog (web/i18n.ts)", () => {
    const files = readdirSync(WEB).filter((f) => /\.tsx?$/.test(f) && f !== "i18n.ts").map((f) => join(WEB, f));
    expect(files.length).toBeGreaterThan(3);
    expect(files.flatMap(violations)).toEqual([]);
  });
});
