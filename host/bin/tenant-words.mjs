// The tenant dictionary one guard and the vendor tool share: the words a SISO block never says, because they name one
// partner. The house's own list is tenants.json at the root of the package. It never ships: a list of partners is itself
// something no partner may read. Where it stands it always applies; TENANT_GUARD_REGISTRY=<file> (or several, with the
// system's own separator between them) only ADDS words, so no environment can switch one of the house's own off.
//   {"anywhere": ["acme-corp"], "words": ["acme"]}   (a bare array is the "words")
// "anywhere" matches as a substring, "words" only as whole words (a letter or digit either side is another word), both
// case-insensitive. Plain Node.
import { existsSync, readFileSync } from "node:fs";
import { delimiter } from "node:path";
import { fileURLToPath } from "node:url";

// A dash needs no escape outside a class, and a \- is a syntax error in the words' unicode-mode pattern.
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const OWN = fileURLToPath(new URL("../../tenants.json", import.meta.url));

const anywhereRe = (list) => (list.length ? new RegExp(list.map(esc).join("|"), "i") : null);
const wordsRe = (list) => (list.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${list.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "iu") : null);

function readWords(registry) {
  let reg;
  try {
    reg = JSON.parse(readFileSync(registry, "utf8"));
  } catch (e) {
    throw new Error(`TENANT_GUARD_REGISTRY ${registry}: ${e.code === "ENOENT" ? "no such file" : "not JSON"}`);
  }
  const own = Array.isArray(reg) ? { words: reg } : reg;
  const list = (v, what) => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || !v.every((s) => typeof s === "string" && s.trim())) throw new Error(`TENANT_GUARD_REGISTRY ${registry}: "${what}" must be a list of words`);
    return v.map((s) => s.trim());
  };
  const anywhere = list(own.anywhere, "anywhere");
  const words = list(own.words, "words");
  if (!anywhere.length && !words.length) throw new Error(`TENANT_GUARD_REGISTRY ${registry}: no words in it`);
  return { anywhere, words };
}

/** The dictionary: { anywhere, words } as RegExps (null when it has none): the house's own list where it stands, the files
 *  named in `registry`, and `extra`. */
export function loadDictionary(registry = process.env.TENANT_GUARD_REGISTRY, extra = {}, own = OWN) {
  const lists = [...(existsSync(own) ? [own] : []), ...(registry ? registry.split(delimiter).filter(Boolean) : [])].map(readWords);
  return { anywhere: anywhereRe([...lists.flatMap((l) => l.anywhere), ...(extra.anywhere ?? [])]), words: wordsRe([...lists.flatMap((l) => l.words), ...(extra.words ?? [])]) };
}

// "ac" + "me" and `${"ac"}${"me"}` say acme to whoever reads them.
const JOINS = /(["'`])\s*\+\s*["'`]|\$\{(["'])([^"'{}]*)\2\}/g;

/** The first tenant word in `text` ("" when none), also where it is written in pieces. */
export function tenantWord(text, dict) {
  const first = (t) => dict.anywhere?.exec(t)?.[0] ?? dict.words?.exec(t)?.[0] ?? "";
  return first(text) || (/["'`]\s*\+|\$\{["']/.test(text) ? first(text.replace(JOINS, (_, _q, _r, said) => said ?? "")) : "");
}
