// Vietnamese on a screen, found in its source: every literal string, template text and JSX text in a block's web
// folder (parsed with oxc through rolldown, as chat/test/words.test.ts and ui/test/no-vietnamese-literals.test.ts do;
// comments are not nodes). A screen whose words all live in its catalog shows no Vietnamese to a host that asks for
// English. Test helper only.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseAst } from "rolldown/parseAst";

export const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/iu;

/**
 * Each Vietnamese literal in one file, as "file:line: text". `keyCall`: a catalog keyed by its Vietnamese (sheets'
 * sheetWords("…")): a literal that is that call's first argument is a key, collected in `keys`, not a finding.
 */
export function vietnameseIn(file: string, base: string, keyCall?: string, keys: Set<string> = new Set()): string[] {
  const code = readFileSync(file, "utf8");
  const found: string[] = [];
  const line = (offset: number) => code.slice(0, offset).split("\n").length;
  const visit = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(visit);
    const n = node as { type?: string; start?: number; value?: unknown; callee?: { name?: string }; arguments?: Array<{ type?: string; value?: unknown }> };
    if (keyCall && n.type === "CallExpression" && n.callee?.name === keyCall && n.arguments?.[0]?.type === "Literal" && typeof n.arguments[0].value === "string") {
      keys.add(n.arguments[0].value);
      for (const a of n.arguments.slice(1)) visit(a);
      return;
    }
    const raw = n.type === "Literal" && typeof n.value === "string" ? n.value
      : n.type === "JSXText" && typeof n.value === "string" ? n.value
      : n.type === "TemplateElement" ? ((n.value as { cooked?: string | null; raw: string }).cooked ?? (n.value as { raw: string }).raw)
      : null;
    if (raw !== null && VIETNAMESE.test(raw.normalize("NFC"))) found.push(`${relative(base, file)}:${line(n.start ?? 0)}: ${raw.trim().slice(0, 60)}`);
    for (const [k, v] of Object.entries(n)) if (k !== "parent") visit(v);
  };
  visit(parseAst(code, { lang: file.endsWith("x") ? "tsx" : "ts" }));
  return found;
}

/** Every Vietnamese literal in a web folder's .ts/.tsx files, but its catalogs (`except`), and the keyCall keys. */
export function vietnameseOutside(dir: string, except: string[], keyCall?: string): { files: number; found: string[]; keys: Set<string> } {
  const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !except.includes(f)).map((f) => join(dir, f));
  const keys = new Set<string>();
  return { files: files.length, found: files.flatMap((f) => vietnameseIn(f, dir, keyCall, keys)), keys };
}
