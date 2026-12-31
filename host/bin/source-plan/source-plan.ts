import { constants, closeSync, fstatSync, lstatSync, openSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { canonical, digest, sha256 } from "../../../bin/upgrade-contracts/canonical.ts";
import { invert, isPath, treeDigest, validate, type FileStamp, type SourcePlan } from "../../../bin/upgrade-contracts/schemas.ts";
import { signContract } from "../../../bin/upgrade-contracts/sign.ts";
import { report, vendorLook } from "./vendor.ts";

export type OwnerRules = { owned: string[]; homed: string[] };
export type Input = {
  run: string; baseTree: string; installedTree: string; targetTree: string; ownerRules: OwnerRules;
  vendorReport?: unknown;
};
type File = FileStamp & { bytes: Buffer };
export type Snapshot = Map<string, File>;
type Hold = (path: string, reason: string) => void;

function stamp(item?: File): FileStamp | null {
  return item ? { rawDigest: item.rawDigest, mode: item.mode } : null;
}

function inventory(tree: Snapshot): Map<string, FileStamp> {
  return new Map(Array.from(tree, ([path, file]) => [path, stamp(file)!]));
}

function scan(root: string, names: Map<string, string>, hold: Hold): Snapshot {
  const tree: Snapshot = new Map();
  // Deliberately walk the filesystem, including untracked and ignored files.
  function visit(path: string) {
    const full = join(root, path);
    const stat = lstatSync(full);
    if (stat.isSymbolicLink()) return hold(path || "root", "symlink");
    if (path) {
      const folded = path.normalize("NFD").toUpperCase().toLowerCase();
      const identity = path + (stat.isDirectory() ? "/" : "");
      const seen = names.get(folded);
      if (seen && seen !== identity) hold(path, "pathCollision");
      names.set(folded, identity);
    }
    if (stat.isDirectory()) {
      for (const name of readdirSync(full).sort()) {
        if (name === ".git") continue;
        const child = path ? path + "/" + name : name;
        if (!isPath(child)) throw Error("unsafe source path");
        visit(child);
      }
    } else if (!path || !stat.isFile()) {
      hold(path || "root", "unsupportedFile");
    } else {
      const fd = openSync(full, constants.O_RDONLY | constants.O_NOFOLLOW);
      try {
        const opened = fstatSync(fd);
        if (opened.dev !== stat.dev || opened.ino !== stat.ino) throw Error("source changed");
        const bytes = readFileSync(fd);
        if (fstatSync(fd).ctimeMs !== stat.ctimeMs) throw Error("source changed");
        const mode = stat.mode & 0o7777;
        if (mode & 0o7000) hold(path, "specialMode");
        if (/^(?:<<<<<<< |>>>>>>> )/m.test(bytes.toString("utf8")) || path === "blocks/CONFLICTS.md") {
          hold(path, "conflictMarker");
        }
        tree.set(path, { bytes, mode, rawDigest: sha256(bytes) });
      } finally { closeSync(fd); }
    }
  }
  visit("");
  return tree;
}

function validateRules(rules: OwnerRules) {
  canonical(rules);
  if (!rules || Object.keys(rules).sort().join() !== "homed,owned" ||
      ![rules.owned, rules.homed].every(xs => Array.isArray(xs) && xs.every(isPath))) {
    throw Error("invalid owner rules");
  }
}

function protectedPath(path: string, prefixes: string[]) {
  return prefixes.some(p => path === p || path.startsWith(p + "/"));
}

function packageChanges(path: string, versions: (File | undefined)[], hold: Hold) {
  try {
    const packages = versions.map(file => {
      if (!file) return {};
      const data = JSON.parse(file.bytes.toString("utf8"));
      if (!data || Array.isArray(data) || typeof data !== "object") throw Error();
      return data;
    });
    for (const key of ["scripts", "dependencies", "devDependencies", "bin", "exports"]) {
      // Conditional exports are matched in insertion order.
      const encode = key === "exports" ? JSON.stringify : canonical;
      const fields = packages.map(p => Object.hasOwn(p, key) ? encode(p[key]) : "");
      if (new Set(fields).size > 1) hold(path, "package." + key);
    }
  } catch {
    hold(path, "invalidPackage");
  }
}

function sqlStamp(file?: File) {
  return file ? { rawDigest: file.rawDigest, trimmedDigest: sha256(file.bytes.toString("utf8").trim()) } : null;
}

/** Return a plan, never apply it. A held plan has no executable changes and cannot be signed. */
export function planSource(input: Input): SourcePlan {
  const { run, ownerRules } = input;
  validateRules(ownerRules);
  const unresolved: SourcePlan["unresolved"] = [];
  const hold: Hold = (path, reason) => { unresolved.push({ path, reason }); };
  const names = new Map<string, string>();
  const base = scan(input.baseTree, names, hold);
  const installed = scan(input.installedTree, names, hold);
  const target = scan(input.targetTree, names, hold);
  const homed = new Set(ownerRules.homed);

  if (input.vendorReport !== undefined || !unresolved.length) {
    try {
      const supplied = input.vendorReport !== undefined;
      const result = report(supplied ? input.vendorReport : vendorLook(base, installed, target));
      const relative = (path: string) => {
        if (!supplied) return path.replace(/^blocks\/tree\//, "");
        if (installed.has(path) || base.has(path) || target.has(path)) return path;
        return path.replace(/^blocks\//, "");
      };
      for (const clash of result.clashes) hold(relative(clash), "vendorConflict");
      for (const file of result.homed) homed.add(relative(file));
      if (result.lockErr || result.lockFiles.length) hold("vendor", "vendorLock");
      if (result.moved.length) hold("vendor", "vendorMoved");
      if (result.settings.length) hold("vendor", "vendorSettings");
    } catch {
      hold("vendor", "vendorFailure");
    }
  }

  const homeHashes = new Set<string>();
  for (const tree of [base, target]) {
    const sums = tree.get("home.sums")?.bytes.toString("utf8") ?? "";
    for (const line of sums.split(/\r?\n/)) {
      if (!line.trim() || line.startsWith("#")) continue;
      const match = /^([0-9a-f]{64})  (\S+)$/.exec(line);
      if (!match || !isPath(match[2])) {
        hold("home.sums", "invalidHomeSums");
        continue;
      }
      homeHashes.add(match[1]!);
      if (match[2] !== "-") homed.add(match[2]);
    }
  }
  const paths = [...new Set([...base.keys(), ...installed.keys(), ...target.keys()])].sort();
  const additions = new Set([...target].filter(([p]) => !base.has(p)).map(([, file]) => file.rawDigest));
  const changes: SourcePlan["allowedChanges"] = [];
  const immutableSql: SourcePlan["immutableSql"] = [];
  for (const path of paths) {
    const b = base.get(path), i = installed.get(path), t = target.get(path);
    const versions = [b, i, t];
    const hashes = new Set(versions.filter(f => f !== undefined).map(f => f.rawDigest));
    const local = b?.rawDigest !== i?.rawDigest || b?.mode !== i?.mode;
    const incoming = b?.rawDigest !== t?.rawDigest || b?.mode !== t?.mode;
    if (/\.sql$/i.test(path)) {
      immutableSql.push({ path, base: sqlStamp(b), installed: sqlStamp(i), target: sqlStamp(t) });
      if (hashes.size > 1 || (b && (!i || !t))) hold(path, "immutableSql");
    }
    if (!local && !incoming) continue;
    if (b && !i) hold(path, "localDeletion");
    if (b && !t && (additions.has(b.rawDigest) || /(^|\/)(ui|workspace)(\/|$)|\.(tsx|jsx|vue|css|html)$/i.test(path))) {
      hold(path, "movedSource");
    }
    if (new Set(versions.filter(f => f !== undefined).map(f => f.mode)).size > 1) hold(path, "modeChange");
    if (basename(path) === "package.json") packageChanges(path, versions, hold);
    if (protectedPath(path, ["own", ...ownerRules.owned]) && (b || t)) hold(path, "owned");
    if (local && i && (homed.has(path) || homeHashes.has(i.rawDigest))) hold(path, "homedEdit");
    if (!incoming || (i?.rawDigest === t?.rawDigest && i?.mode === t?.mode)) continue;
    if (local) hold(path, b ? "threeWayConflict" : "localAdditionConflict");
    else changes.push({ path, before: stamp(i), after: stamp(t) });
  }

  const allowedChanges = unresolved.length ? [] : changes;
  const planned = inventory(installed);
  const installedRoot = treeDigest(planned);
  const preserved = new Map(planned);
  for (const { path, after } of allowedChanges) {
    preserved.delete(path);
    if (after) planned.set(path, after);
    else planned.delete(path);
  }
  const plan: SourcePlan = {
    schema: "SourcePlan.v1", run, baseArtifact: treeDigest(inventory(base)), installedRoot,
    targetArtifact: treeDigest(inventory(target)), ownerRules: digest(ownerRules),
    allowedChanges, unresolved, immutableSql,
    reverseProof: { plannedRoot: treeDigest(planned), restoredRoot: installedRoot, inverse: invert(allowedChanges),
      preserved: Array.from(preserved, ([path, file]) => ({ path, file })) },
  };
  validate(plan);
  return plan;
}

export function sourceReceipt(input: Input, privateKey?: Parameters<typeof signContract>[1]) {
  const plan = planSource(input);
  const binding = { run: plan.run, artifact: plan.targetArtifact };
  const receipt = privateKey && !plan.unresolved.length ? signContract(plan, privateKey, binding) : null;
  return { plan, digest: digest(plan), receipt };
}
