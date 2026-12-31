import { canonical, digest } from "./canonical.ts";

type Rule<T> = (value: unknown) => value is T;
type Value<R> = R extends Rule<infer T> ? T : never;
type Fields = Record<string, Rule<unknown>>;

/** Each wire type is inferred from its exact runtime schema. */
export function shape<T extends Fields>(fields: T): Rule<{ [K in keyof T]: Value<T[K]> }> {
  const keys = Object.keys(fields);
  return (v): v is { [K in keyof T]: Value<T[K]> } =>
    !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === keys.length &&
    keys.every(k => Object.hasOwn(v, k) && fields[k]!((v as Record<string, unknown>)[k]));
}

function oneOf<const T extends readonly string[]>(...values: T): Rule<T[number]> {
  return (v): v is T[number] => typeof v === "string" && values.includes(v);
}
function list<T>(item: Rule<T>): Rule<T[]> {
  return (v): v is T[] => Array.isArray(v) && v.every(item);
}
function nullable<T>(item: Rule<T>): Rule<T | null> {
  return (v): v is T | null => v === null || item(v);
}
function matches(pattern: RegExp): Rule<string> {
  return (v): v is string => typeof v === "string" && pattern.test(v);
}

export const isDigest = matches(/^[a-f0-9]{64}$/);
export const isRun = matches(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/);
export const isCount: Rule<number> = (v): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const bool: Rule<boolean> = (v): v is boolean => typeof v === "boolean";
export const isPath: Rule<string> = (v): v is string => typeof v === "string" && !/[\\\x00-\x1f]/.test(v) &&
  v.split("/").every(part => part !== "" && part !== "." && part !== ".." && part.toLowerCase() !== ".git");

const stamp = shape({
  rawDigest: isDigest,
  mode: (v): v is number => isCount(v) && v <= 0o7777,
});
const change = shape({ path: isPath, before: nullable(stamp), after: nullable(stamp) });
const kept = shape({ path: isPath, file: stamp });
const sql = nullable(shape({ rawDigest: isDigest, trimmedDigest: isDigest }));
const source = shape({
  schema: oneOf("SourcePlan.v1"), run: isRun,
  baseArtifact: isDigest, installedRoot: isDigest, targetArtifact: isDigest, ownerRules: isDigest,
  allowedChanges: list(change),
  unresolved: list(shape({ path: isPath, reason: isRun })),
  immutableSql: list(shape({ path: isPath, base: sql, installed: sql, target: sql })),
  reverseProof: shape({ plannedRoot: isDigest, restoredRoot: isDigest, inverse: list(change), preserved: list(kept) }),
});

const store = shape({
  schema: oneOf("StorePlan.v1"), run: isRun, sourcePlanDigest: isDigest, stores: list(isRun),
  schemaBefore: isDigest, schemaAfter: isDigest, appliedDigests: list(isDigest), orderedSteps: list(isDigest),
  compatiblePrefixes: list(isCount), invariants: list(isDigest),
});

const recovery = shape({
  schema: oneOf("RecoverySet.v1"), run: isRun, protectedSnapshot: isDigest,
  pgSystem: matches(/^[1-9][0-9]{0,19}$/), timeline: isCount, restorePoint: isRun,
  walThrough: matches(/^[0-9A-F]{1,8}\/[0-9A-F]{1,8}$/), sidecarCheckpoints: list(isDigest),
  objectVersions: isDigest, deviceWatermarks: isDigest,
  restoredProof: shape({ storePlanDigest: isDigest, digest: isDigest }),
});

const admission = shape({
  schema: oneOf("Admission.v1"), run: isRun, artifact: isDigest, hostProfile: isDigest, policy: isDigest,
  observerProof: shape({ recoverySetDigest: isDigest, digest: isDigest }),
  checks: list(shape({ name: isRun, passed: bool })), expires: isCount, // UTC Unix milliseconds
});

// Mirrors the supervisor's durable phases, including reversal and the terminal halt.
const phase = oneOf("RECOVER", "VERIFY", "STAGE", "RESTORE_PROVED", "FENCE", "CHECKPOINT", "EXPAND",
  "FLIP_CLOSED", "PROBE_READ_ONLY", "COMMITTED_CLOSED", "OPEN_INTENT", "ACTIVE", "JOBS_ENABLED",
  "RECONCILING", "EFFECTS_RECONCILED", "REVERSING", "REVERSED", "HALTED_NEEDS_HUMAN");
const switchRecord = shape({
  schema: oneOf("Switch.v1"), run: isRun, phase, epoch: isCount, desiredRelease: isDigest,
  observedRelease: isDigest, schemaDigest: isDigest, recoverySet: isDigest,
  possibleWrites: bool, effectsHeld: bool,
  lastDurableTransition: shape({ phase, admissionDigest: isDigest }),
});

export type FileStamp = Value<typeof stamp>;
export type Change = Value<typeof change>;
export type SourcePlan = Value<typeof source>;
export type StorePlan = Value<typeof store>;
export type RecoverySet = Value<typeof recovery>;
export type Admission = Value<typeof admission>;
export type Switch = Value<typeof switchRecord>;
export type Contract = SourcePlan | StorePlan | RecoverySet | Admission | Switch;
export type Bundle = [SourcePlan, StorePlan, RecoverySet, Admission, Switch];

export function treeDigest(files: ReadonlyMap<string, FileStamp>): string {
  return digest(Object.fromEntries(files));
}

export function invert(changes: Change[]): Change[] {
  return changes.slice().reverse().map(({ path, before, after }) => ({ path, before: after, after: before }));
}

function validateReverse(plan: SourcePlan) {
  const proof = plan.reverseProof;
  const files = new Map(proof.preserved.map(({ path, file }) => [path, file]));
  const seen = new Set(files.keys());
  if (files.size !== proof.preserved.length || canonical(proof.inverse) !== canonical(invert(plan.allowedChanges))) {
    throw Error("invalid inverse");
  }
  for (const { path, before, after } of plan.allowedChanges) {
    if (seen.has(path) || canonical(before) === canonical(after)) throw Error("ambiguous change");
    seen.add(path);
    if (after) files.set(path, after);
  }
  if (treeDigest(files) !== proof.plannedRoot) throw Error("invalid planned root");
  for (const { path, after } of proof.inverse) {
    if (after) files.set(path, after);
    else files.delete(path);
  }
  if (treeDigest(files) !== proof.restoredRoot || proof.restoredRoot !== plan.installedRoot) {
    throw Error("invalid restored root");
  }
  const recorded = new Map<string, string | undefined>();
  for (const row of plan.immutableSql) {
    const { path, base, installed, target } = row;
    if (!/\.sql$/i.test(path) || recorded.has(path) ||
        installed?.rawDigest !== files.get(path)?.rawDigest || !(base || installed || target)) {
      throw Error("invalid SQL inventory");
    }
    recorded.set(path, target?.rawDigest);
    const versions = [base, installed, target].filter(item => item !== null);
    if (!plan.unresolved.length && ((base && (!installed || !target)) ||
        new Set(versions.map(item => canonical(item))).size !== 1)) throw Error("immutable SQL drift");
  }
  for (const path of seen) {
    if (/\.sql$/i.test(path) && !recorded.has(path)) throw Error("missing SQL inventory");
  }
  for (const { path, before, after } of plan.allowedChanges) {
    if (before && after && before.mode !== after.mode) throw Error("mode change requires review");
    if (recorded.has(path) && (before || !after || recorded.get(path) !== after.rawDigest)) {
      throw Error("unsafe SQL change");
    }
  }
}

export function validate(value: unknown): Contract {
  canonical(value);
  if (source(value)) {
    validateReverse(value);
    return value;
  }
  if (store(value) && value.compatiblePrefixes.every(n => n <= value.orderedSteps.length)) return value;
  if (recovery(value) && value.timeline > 0 && value.timeline <= 0xffffffff) return value;
  if (admission(value) && value.expires <= 8.64e15) return value;
  if (switchRecord(value) && value.lastDurableTransition.phase === value.phase) return value;
  throw Error("invalid upgrade contract");
}

export function validateReady(doc: Contract, now = Date.now()): void {
  if (!isCount(now)) throw Error("invalid time");
  if (doc.schema === "SourcePlan.v1" && doc.unresolved.length) throw Error("source holds");
  if (doc.schema === "Admission.v1" && (doc.expires <= now || !doc.checks.length || doc.checks.some(c => !c.passed))) {
    throw Error("admission refused");
  }
  if (doc.schema === "Switch.v1") {
    const granted = ["OPEN_INTENT", "ACTIVE", "JOBS_ENABLED", "RECONCILING", "EFFECTS_RECONCILED"];
    const switched = ["PROBE_READ_ONLY", "COMMITTED_CLOSED", ...granted];
    if ((switched.includes(doc.phase) && doc.observedRelease !== doc.desiredRelease) ||
        (granted.includes(doc.phase) && !doc.possibleWrites) ||
        (doc.phase !== "EFFECTS_RECONCILED" && !doc.effectsHeld)) throw Error("inconsistent switch");
  }
}

/** Cross-check all five documents before any action. No writes, key access or hooks. */
export function validateCrossBinding(input: unknown, now = Date.now()): asserts input is Bundle {
  if (!Array.isArray(input) || input.length !== 5) throw Error("incomplete bundle");
  const [a, b, c, d, e] = input.map(v => {
    const doc = validate(v);
    validateReady(doc, now);
    return doc;
  });
  if (a?.schema !== "SourcePlan.v1" || b?.schema !== "StorePlan.v1" || c?.schema !== "RecoverySet.v1" ||
      d?.schema !== "Admission.v1" || e?.schema !== "Switch.v1" ||
      [b, c, d, e].some(doc => doc.run !== a.run) ||
      b.sourcePlanDigest !== digest(a) || c.restoredProof.storePlanDigest !== digest(b) ||
      d.observerProof.recoverySetDigest !== digest(c) || e.lastDurableTransition.admissionDigest !== digest(d) ||
      d.artifact !== a.targetArtifact || e.desiredRelease !== a.targetArtifact ||
      e.recoverySet !== digest(c) || e.schemaDigest !== b.schemaAfter ||
      (e.observedRelease !== a.baseArtifact && e.observedRelease !== a.targetArtifact)) {
    throw Error("upgrade binding mismatch");
  }
}
