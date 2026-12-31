// host/bin/namespace.mjs, which vendor.mjs renders every file through: a seeded property-based fuzz of the bijection.
// For hundreds of generated partner profiles (names, prefixes, overrides) and generated files (imports, JSON keys,
// comments, paths, mixed-case near misses, CRLF, NULs, any bytes), unrender(render(t)) is t, byte for byte, and no
// upstream package name is left in what render made. Deterministic: one fixed seed, no clock, no network, no extra
// packages (the generator is a 20-line PRNG here). A failure prints the seed, the case number and the file, so it replays.
// The upstream scope is spelled in two halves so this test, a block's own file, is itself unchanged by a partner's render.
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs, no types
import * as ns from "../bin/namespace.mjs";

const UP = "@sis" + "o-blocks";
const CORE = "@co" + "re-blocks";
const SEED = 0x5eed1234;
const PROFILES = 240;
const FILES_PER_PROFILE = 6;

// mulberry32: a small seeded PRNG, the same numbers on every machine.
function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(next() * n);
  const pick = <T,>(xs: readonly T[]): T => xs[int(xs.length)]!;
  return { next, int, pick, chance: (p: number) => next() < p };
}
type Rng = ReturnType<typeof rng>;

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const ALNUM = LOWER + "0123456789";
const word = (r: Rng, first: string, rest: string, min: number, max: number) => {
  let s = first[r.int(first.length)]!;
  for (let n = min + r.int(max - min + 1) - 1; n > 0; n--) s += rest[r.int(rest.length)]!;
  return s;
};
// an id, scope or name: [a-z][a-z0-9-]*, with dashes inside, never a double dash at the end
const ident = (r: Rng, max = 9) => word(r, LOWER, ALNUM + "--", 1, max).replace(/-+$/, "x");

const REAL_IDS = ["host", "ui", "ui-kit", "docs", "chat", "sheets", "spend", "paperclip", "people", "atlas", "sso"];

function makeCase(r: Rng) {
  const ids = [...new Set([...REAL_IDS.filter(() => r.chance(0.6)), ...Array.from({ length: 1 + r.int(5) }, () => ident(r))])];
  const scope = "@" + ident(r, 12);
  const prefix = r.pick(["block-", "", "b-", "x1-", word(r, LOWER, ALNUM + "-", 1, 6)]);
  const overrides: Record<string, string> = {};
  for (const id of ids) if (r.chance(0.25)) overrides[id] = `${r.chance(0.5) ? scope : "@" + ident(r, 8)}/${ident(r, 10)}`;
  return { ns: { scope, prefix, overrides }, ids };
}

// pieces of generated files: [text, kind]. "name" pieces are upstream names (they must be renamed), "plain" must be left
// alone, and "near" are look-alikes the pattern must NOT take (they stay as written, and may still say the upstream's name).
const SUBPATHS = ["", "", "/styles.css", "/src/index.ts", "/a/b/c", "/package.json", ".js"];
function piece(r: Rng, ids: string[], clean: boolean): string {
  const id = r.pick([...ids, ...REAL_IDS, ident(r)]);
  const scope = r.chance(0.2) ? CORE : UP;
  const name = `${scope}/${id}${r.pick(SUBPATHS)}`;
  const q = r.pick(['"', "'", "`", ""]);
  const forms = [
    () => `import x from ${q || '"'}${name}${q || '"'};`,
    () => `export * from "${name}"`,
    () => `"${scope}/${id}": "^${r.int(3)}.${r.int(20)}.${r.int(20)}"`,
    () => `// see ${name} for the details`,
    () => `/* ${name} */`,
    () => `# ${name}`,
    () => `<script src="${name}"></script>`,
    () => `path: ${name}/dist/${ident(r)}.js`,
    () => `${name}`,
    () => `require(${q || "'"}${name}${q || "'"})`,
    () => `{"name": "${scope}/${id}", "dependencies": {"${UP}/${r.pick(REAL_IDS)}": "*"}}`,
  ];
  const plain = [
    () => word(r, LOWER + " ", ALNUM + " .,;:(){}[]=<>-_/\\'\"`", 0, 40),
    () => "   \t",
    () => "\r\n",
    () => "\n",
    () => "đồng ₫ — Hà Nội ✓ 日本語",
    () => `const ${ident(r)} = ${r.int(1000)};`,
    () => `email@${ident(r)}.com`,
    () => `@${ident(r)}/${ident(r)}`, // someone else's scoped package: untouched
  ];
  // look-alikes: not the upstream name as a whole word, so they must come back as they are
  const near = [
    () => `x${UP}/${id}`,
    () => `${UP}-extra/${id}`,
    () => `${UP}.dev/${id}`,
    () => `${UP}/`,
    () => `${UP}/${id.toUpperCase()}`,
    () => `${UP}/-${id}`,
    () => `${UP.toUpperCase()}/${id}`,
    () => `${UP.replace("@", "@ ")}/${id}`,
    () => `a.${UP}/${id}`,
    () => `a-${CORE}/${id}`,
    () => `${CORE.slice(1)}/${id}`,
  ];
  const roll = r.next();
  if (roll < 0.45) return r.pick(forms)();
  if (roll < 0.9 || clean) return r.pick(plain)();
  return r.pick(near)();
}

function makeFile(r: Rng, ids: string[], clean: boolean): string {
  const n = r.int(30);
  let s = "";
  // a clean file keeps its pieces apart (a name glued to a letter is a look-alike, which the other tests cover)
  for (let i = 0; i < n; i++) s += piece(r, ids, clean) + r.pick(clean ? [" ", "\n", "\r\n", ";", ","] : ["", " ", "\n", "\r\n", ";", ","]);
  return s;
}

function makeBytes(r: Rng): Buffer {
  const len = r.int(300);
  const b = Buffer.alloc(len);
  for (let i = 0; i < len; i++) b[i] = r.int(256);
  if (r.chance(0.5)) {
    // sprinkle real names in, so the bytes around them are arbitrary
    const name = Buffer.from(`${UP}/${r.pick(REAL_IDS)}`, "latin1");
    if (len > name.length) name.copy(b, r.int(len - name.length));
  }
  return b;
}

// What the way back gives for a file: the same text, with the old alias scope spelled as the upstream scope, because the
// alias renders like the upstream and comes back as it (namespace.mjs's header). Computed here from the rule, not by
// calling the code under test: a name is the scope, a slash, an id, with nothing name-like just before it.
const ALIAS_NAME = new RegExp(`(?<![A-Za-z0-9_.-])${CORE}/(?=[a-z][a-z0-9-]*(?![A-Za-z0-9_-]))`, "g");
const expectedBack = (t: string) => t.replace(ALIAS_NAME, `${UP}/`);
const UPSTREAM_LEFT = new RegExp(`(?<![A-Za-z0-9_.-])(?:${UP}|${CORE})/[a-z][a-z0-9-]*`);

describe("namespace.mjs, seeded property-based fuzz of the render/unrender bijection", () => {
  const r = rng(SEED);
  const cases: { n: number; profile: any; ids: string[] }[] = [];
  let tries = 0;
  while (cases.length < PROFILES && tries++ < PROFILES * 20) {
    const c = makeCase(r);
    try {
      cases.push({ n: cases.length, profile: ns.makeProfile(c.ns, c.ids), ids: c.ids });
    } catch (e) {
      if (!(e instanceof ns.NamespaceError)) throw e; // a generated profile the tool refuses (a name clash): skipped
    }
  }

  it(`generated ${PROFILES} valid partner profiles from seed ${SEED.toString(16)}`, () => {
    expect(cases.length).toBe(PROFILES);
    expect(new Set(cases.map((c) => c.profile.scope)).size).toBeGreaterThan(150);
    expect(cases.some((c) => Object.keys(c.profile.overrides).length > 0)).toBe(true);
    expect(cases.some((c) => c.profile.prefix === "")).toBe(true);
  });

  it("unrender(render(t)) === t for every generated file, and render is deterministic", () => {
    let files = 0;
    let withNames = 0;
    for (const c of cases) {
      const fr = rng(SEED ^ (c.n * 2654435761));
      for (let i = 0; i < FILES_PER_PROFILE; i++) {
        const text = makeFile(fr, c.ids, false);
        const where = `seed ${SEED.toString(16)} profile ${c.n} file ${i}: ${JSON.stringify(text)}`;
        let out: string;
        try {
          out = ns.render(text, c.profile);
        } catch (e) {
          // the only refusal is a file that already holds a partner name; then the bijection is not claimed
          expect(ns.holdsPartnerName(text, c.profile), where).toBe(true);
          continue;
        }
        files++;
        if (out !== text) withNames++;
        expect(ns.render(text, c.profile), where).toBe(out);
        expect(ns.unrender(out, c.profile), where).toBe(expectedBack(text));
        if (!ALIAS_NAME.test(text)) expect(ns.roundTrips(text, c.profile), where).toBe(true);
        ALIAS_NAME.lastIndex = 0;
      }
    }
    expect(files).toBeGreaterThanOrEqual(1000);
    expect(withNames).toBeGreaterThan(files / 2); // the files really do hold names to rename
  });

  it("leaves no upstream package name in what render made, in a clean file (zero brand leaks)", () => {
    let checked = 0;
    for (const c of cases) {
      const fr = rng((SEED + 7) ^ (c.n * 40503));
      for (let i = 0; i < FILES_PER_PROFILE; i++) {
        const text = makeFile(fr, c.ids, true);
        let out: string;
        try {
          out = ns.render(text, c.profile);
        } catch {
          continue;
        }
        const where = `seed ${SEED.toString(16)} profile ${c.n} clean file ${i}: ${JSON.stringify(out)}`;
        expect(UPSTREAM_LEFT.test(out), where).toBe(false);
        expect(ns.fileBrandHits(`blocks/host/src/f${i}.ts`, out, { strict: true }), where).toEqual([]);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(1000);
  });

  it("look-alikes are never taken for a package name, and they come back exactly as written", () => {
    for (const c of cases.slice(0, 80)) {
      const id = c.ids[0]!;
      for (const t of [`x${UP}/${id}`, `${UP}-extra/${id}`, `${UP}.dev/${id}`, `${UP}/`, `${UP}/${id.toUpperCase()}`, `${UP.toUpperCase()}/${id}`, `a.${UP}/${id}`]) {
        expect(ns.render(t, c.profile), t).toBe(t);
        expect(ns.unrender(t, c.profile), t).toBe(t);
      }
    }
  });

  it("regression found by this fuzz: an id followed by a capital or an underscore is no block name, so the way back is exact", () => {
    const p = ns.makeProfile({ scope: "@zz-fuzz", prefix: "block-", overrides: { ui: "@zz-fuzz/ui-base" } }, ["ui", "ui-kit"]);
    for (const t of [`${UP}/uiMore`, `${UP}/ui_x`, `${UP}/ui-kitX`, `${CORE}/uiMore`]) {
      expect(ns.render(t, p), t).toBe(t);
      expect(ns.unrender(ns.render(t, p), p), t).toBe(t);
    }
    expect(ns.render(`${UP}/ui;${UP}/ui-kit"`, p)).toBe(`@zz-fuzz/ui-base;@zz-fuzz/block-ui-kit"`);
  });

  it("a file that already holds a partner name is refused, never silently rendered", () => {
    for (const c of cases.slice(0, 120)) {
      const id = c.ids[c.n % c.ids.length]!;
      const mine = ns.partnerName(c.profile, id);
      const t = `import a from "${mine}";\nimport b from "${UP}/${id}";\n`;
      expect(ns.holdsPartnerName(t, c.profile), t).toBe(true);
      expect(() => ns.render(t, c.profile), t).toThrow(/already holds/);
      expect(ns.roundTrips(t, c.profile), t).toBe(false);
    }
  });

  it("bytes in, the same bytes out, through renderBuffer and unrenderBuffer (binary files are never touched)", () => {
    let checked = 0;
    for (const c of cases) {
      const fr = rng((SEED + 13) ^ (c.n * 69069));
      for (let i = 0; i < 4; i++) {
        const buf = makeBytes(fr);
        let out: Buffer;
        try {
          out = ns.renderBuffer(buf, c.profile);
        } catch {
          continue; // random bytes that spell a partner name: refused, as for text
        }
        const where = `seed ${SEED.toString(16)} profile ${c.n} bytes ${i}: ${buf.toString("hex")}`;
        if (buf.includes(0)) expect(out.equals(buf), where).toBe(true);
        const back = ns.unrenderBuffer(out, c.profile);
        const want = buf.includes(0) ? buf : Buffer.from(expectedBack(buf.toString("latin1")), "latin1");
        expect(back.equals(want), where).toBe(true);
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(900);
  });
});
