// The white-label namespace of a partner's copy of the blocks: a pure, deterministic, bijective rename of the
// upstream package scope (@siso-blocks/<id>) to the partner's own (@<partner>/<prefix><id>, or an explicit override),
// so a partner's copy reads as its own code and every upstream file still comes back byte for byte.
//
//   render(text, profile)    upstream -> partner     the upstream scope, a slash and a block id  ->  the partner's name for it
//   unrender(text, profile)  partner -> upstream     the partner's name for a block              ->  the upstream scope, slash, id
// (generated: <scope>/<prefix><id>, or the profile's override for that id; a subpath after the name goes along untouched)
//   unrender(render(t)) === t for every t that holds no partner name and no @core-blocks name (render throws on the
//   first; @core-blocks is the old alias of the scope: it renders like @siso-blocks and comes back as @siso-blocks).
//
// Text is read as latin1 (one char per byte), so any bytes go through and come back identical; every pattern is ASCII.
// No file system, no process state, no dependencies: plain Node.

export const UPSTREAM_SCOPE = "@siso-blocks";
export const ALIAS_SCOPES = ["@core-blocks"];
export const DEFAULT_PREFIX = "block-";
export const DEFAULT_BRANCH_PREFIX = "blocks/upgrade-";
export const DEFAULT_COMMIT_PREFIX = "blocks: upgrade";

const ID = "[a-z][a-z0-9-]*";
const NAME_END = "(?![A-Za-z0-9_-])";
const NAME_START = "(?<![A-Za-z0-9_.-])";
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");

export class NamespaceError extends Error {}

/**
 * A validated profile from blocks.json's `namespace` ({scope, prefix, overrides, branch_prefix, commit_prefix}).
 * `ids` (optional): the block ids of the release; the names they render to must be pairwise different.
 */
export function makeProfile(ns, ids = []) {
  if (!ns || typeof ns !== "object") throw new NamespaceError("namespace: missing (blocks.json needs {\"scope\": \"@partner\", ...})");
  const scope = ns.scope;
  if (typeof scope !== "string" || !new RegExp(`^@${ID}$`).test(scope)) throw new NamespaceError(`namespace.scope: '${scope}' is not an npm scope like @partner`);
  if (scope === UPSTREAM_SCOPE || ALIAS_SCOPES.includes(scope)) throw new NamespaceError(`namespace.scope: ${scope} is the upstream scope; name your own`);
  const prefix = ns.prefix ?? DEFAULT_PREFIX;
  if (typeof prefix !== "string" || !/^[a-z0-9-]*$/.test(prefix)) throw new NamespaceError(`namespace.prefix: '${prefix}' is not lower-case letters, digits and dashes`);
  const overrides = {};
  for (const [id, name] of Object.entries(ns.overrides ?? {})) {
    if (!new RegExp(`^${ID}$`).test(id)) throw new NamespaceError(`namespace.overrides: '${id}' is not a block id`);
    if (typeof name !== "string" || !new RegExp(`^@${ID}/${ID}$`).test(name)) throw new NamespaceError(`namespace.overrides.${id}: '${name}' is not a package name like @partner/ui-base`);
    if (name.startsWith(`${UPSTREAM_SCOPE}/`) || ALIAS_SCOPES.some((s) => name.startsWith(`${s}/`))) throw new NamespaceError(`namespace.overrides.${id}: ${name} is an upstream name`);
    overrides[id] = name;
  }
  const profile = {
    scope,
    prefix,
    overrides,
    branch_prefix: ns.branch_prefix ?? DEFAULT_BRANCH_PREFIX,
    commit_prefix: ns.commit_prefix ?? DEFAULT_COMMIT_PREFIX,
  };
  // One upstream name per partner name, and the other way: overrides never share a target, and no generated name is one.
  const seen = new Map();
  const claim = (name, id) => {
    if (seen.has(name) && seen.get(name) !== id) throw new NamespaceError(`namespace: ${name} would be both '${seen.get(name)}' and '${id}'`);
    seen.set(name, id);
  };
  for (const [id, name] of Object.entries(overrides)) claim(name, id);
  for (const id of ids) claim(partnerName(profile, id), id);
  for (const [id, name] of Object.entries(overrides)) {
    const m = generic(profile).exec(name);
    if (m && m[0] === name && m[1] !== id) throw new NamespaceError(`namespace.overrides.${id}: ${name} reads as the generated name of block '${m[1]}'; pick another`);
  }
  return profile;
}

/** The partner's package name for block `id`. */
export function partnerName(profile, id) {
  return profile.overrides[id] ?? `${profile.scope}/${profile.prefix}${id}`;
}

const generic = (profile) => new RegExp(`${NAME_START}${esc(`${profile.scope}/${profile.prefix}`)}(${ID})`, "g");

function partnerPattern(profile) {
  const names = Object.values(profile.overrides).sort((a, b) => b.length - a.length);
  const alts = [...names.map((n) => `(${esc(n)})${NAME_END}`), `${esc(`${profile.scope}/${profile.prefix}`)}(${ID})`];
  return new RegExp(`${NAME_START}(?:${alts.join("|")})`, "g");
}

// The id ends at NAME_END, as a partner's override does in partnerPattern: `<upstream>/uiMore` or `/ui-kitX` is no block's
// name, so it is left as written. Without this, an id followed by a capital or an underscore rendered to an override name
// the way back would not read (found by the seeded fuzz, test/namespace-fuzz.test.ts): the bijection broke.
const upstreamPattern = () => new RegExp(`${NAME_START}(?:${[UPSTREAM_SCOPE, ...ALIAS_SCOPES].map(esc).join("|")})/(${ID})${NAME_END}`, "g");

/** True when `text` already holds a partner package name (rendering it would make the way back ambiguous). */
export function holdsPartnerName(text, profile) {
  return partnerPattern(profile).test(text);
}

/** Upstream text -> partner text. Throws when the text already names a partner package. */
export function render(text, profile) {
  if (holdsPartnerName(text, profile)) throw new NamespaceError(`the text already holds a ${profile.scope} package name, so it could not be unrendered`);
  return text.replace(upstreamPattern(), (_m, id) => partnerName(profile, id));
}

/** Partner text -> upstream text (always @siso-blocks). Names that are not the partner's own stay. */
export function unrender(text, profile) {
  const byName = new Map(Object.entries(profile.overrides).map(([id, name]) => [name, id]));
  return text.replace(partnerPattern(profile), (m, ...groups) => {
    const n = Object.keys(profile.overrides).length;
    for (let i = 0; i < n; i++) if (groups[i] !== undefined) return `${UPSTREAM_SCOPE}/${byName.get(groups[i])}`;
    return `${UPSTREAM_SCOPE}/${groups[n]}`;
  });
}

const isText = (buf) => !buf.includes(0);

/** A file's bytes, rendered (binary files, with a NUL byte, are returned as they are). */
export function renderBuffer(buf, profile) {
  return isText(buf) ? Buffer.from(render(buf.toString("latin1"), profile), "latin1") : buf;
}

export function unrenderBuffer(buf, profile) {
  return isText(buf) ? Buffer.from(unrender(buf.toString("latin1"), profile), "latin1") : buf;
}

/** True when `text` comes back byte for byte through render and unrender. */
export function roundTrips(text, profile) {
  try {
    return unrender(render(text, profile), profile) === text;
  } catch {
    return false;
  }
}

// The reverse brand guard: a rendered partner copy never says the upstream's name, in any case, in a file's text or path.
const BRAND_WORD = /[@A-Za-z0-9_./-]*siso[A-Za-z0-9_./-]*/gi;

/**
 * The only old names a rendered copy keeps. Each one is read from, or served to, a host that already runs, so renaming
 * it would break that host. `under` limits where it may appear. Add nothing here that a rename can fix.
 */
export const BRAND_ALLOW = [
  { re: /\bsiso(?:UserId|Username|Role|Account|Mark)\b/g, under: "paperclip/", why: "agent metadata already stored in Paperclip" },
  { re: /\bsiso-proof\b/g, under: "paperclip/", why: "the provider on proof cost events already stored" },
  { re: /\bSISO_BLOCKS_BOX(?:_SECRETS|_PROJECT)?\b/g, under: "paperclip/proof/", why: "the old proof env names a box may still set" },
  { re: /\bx-siso-lang\b/g, under: "sheets/", why: "the older language header a host may still send" },
  { re: /\bsiso-kit\\?\.ts\b/g, under: "bos/", why: "the file name of Bedrock's public Agent Kit, which it puts into a repo itself" },
  { re: /\bsiso-ui\b|\bsiso\.(?:contract-lock|feature-receipt|outcome-receipt)\/\d|\.siso\/receipts\b|\bSISO_(?:LIVE(?:_OFF|_HOSTS)?|DEV_HOSTS)\b/g, under: "bos/bin/verify/", why: "the names Bedrock's public screen checks give their own files and settings; laid as released, never edited here" },
  { re: /\bsiso-connected-check\b|\bsiso\.(?:grade-agent|grade-100|census|connected-parts|proof-signer)\/\d|\.siso(?:-kit)?\b|\bSISO(?= GRADE-100)/g, under: "bos/bin/verify/code-grader/", why: "the names Bedrock's public connected check gives its own command, records and folders; laid as released, never edited here" },
  { re: /\bSISO_(?:CHROME|ORLOK|NATIVE_KIT)_BIN\b|\bsiso-(?=\$\{driverKind\}-)/g, under: "bos/bin/verify/", why: "the settings that name a browser to Bedrock's public screen checks, and the scratch folder it opens one in; laid as released, never edited here" },
  { re: /\bsiso uihub os new\b/g, under: "showroom/", why: "the command that starts one, on the kit's own page" },
  { re: /\bsiso\\?\.(?:css|js)\b/g, under: "", why: "the UI kit's own file names, which running pages link" },
];

// Files that must know the upstream's name (the tools that bring its releases and their tests) or that record where code came from.
const BRAND_EXEMPT = [
  "bos/bin/update.mjs", "bos/bin/take-part.mjs", "bos/bin/three.mjs", "bos/bin/known-kit.mjs", "bos/bin/laid.mjs", "bos/docs/bank.json",
  "bos/workspace/ops/machine/host.py", "bos/workspace/ops/machine/install.py", // the machine tools keep the file names Bedrock gives them
  "bos/test/update.test.ts", "bos/test/update-os.test.ts", "bos/test/update-unknown-kit.test.ts", "bos/test/take-part.test.ts",
  "host/bin/vendor.mjs", "host/bin/namespace.mjs", "host/bin/tenant-words.mjs", "home.sums", "install.sh",
  "host/test/namespace.test.ts", "host/test/vendor.test.ts", "host/test/vendor-v2.test.ts", "host/test/brand-tree.test.ts",
  "**/PROVENANCE.md", "**/origin/**", "**/provenance/**",
];
const ORIGIN_LINE = /^\s*(?:\/\/|\/\*|#|<!--|-)?\s*(?:origin|source|provenance)\s*:/i;
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*|#|<!--)/;
const SQL_COMMENT_LINE = /^\s*--/;

// `*` stays in one folder, `**` crosses folders, and a leading `**/` also matches a file with no folder in front of it.
const globPart = (x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
const globBody = (g) => g.split("**").map((p) => p.split("*").map(globPart).join("[^/]*")).join(".*");
const globRe = (g) => new RegExp(g.startsWith("**/") ? `^(?:.*/)?${globBody(g.slice(3))}$` : `^${globBody(g)}$`);

/** The upstream names in `text`, a line of the file `file`: [{ line, token }]. */
export function brandHits(text, file = "") {
  const allow = BRAND_ALLOW.filter((a) => file.startsWith(a.under));
  const hits = [];
  text.split("\n").forEach((line, i) => {
    const rest = allow.reduce((l, a) => l.replace(a.re, " "), line);
    for (const m of rest.matchAll(BRAND_WORD)) hits.push({ line: i + 1, token: m[0] });
  });
  return hits;
}

/**
 * Every upstream name one rendered file carries: [{ line, token }], line 0 for its path. `text` is null for a binary file.
 * Paths are always read. Text is read except in BRAND_EXEMPT files, on "origin:" lines and, unless `strict`, in prose
 * (*.md and comment-only lines). `allow` is the partner's own globs (namespace.brand_allow): those files may say anything.
 */
export function fileBrandHits(file, text, { strict = false, allow = [] } = {}) {
  if (allow.map(globRe).some((re) => re.test(file))) return [];
  const hits = brandHits(file, file).map((h) => ({ line: 0, token: h.token }));
  if (text === null) return hits;
  if ([...BRAND_EXEMPT, ...(strict ? [] : ["**/*.md"])].map(globRe).some((re) => re.test(file))) return hits;
  const comment = file.endsWith(".sql") ? SQL_COMMENT_LINE : COMMENT_LINE;
  text.split("\n").forEach((line, i) => {
    if (ORIGIN_LINE.test(line) || (!strict && comment.test(line))) return;
    for (const h of brandHits(line, file)) hits.push({ line: i + 1, token: h.token });
  });
  return hits;
}
