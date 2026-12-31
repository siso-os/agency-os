import { closeSync, constants, existsSync, fsyncSync, openSync, readFileSync, renameSync, unlinkSync,
  writeFileSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import { canonical, digest } from "./canonical.ts";
import { isCount, isDigest, isRun, shape, validate } from "./schemas.ts";

export { validateCrossBinding } from "./schemas.ts";

const entry = shape({
  run: isRun, epoch: isCount, sequence: isCount, prevDigest: isDigest, entryDigest: isDigest,
  schema: (v): v is string => typeof v === "string" && /^(SourcePlan|StorePlan|RecoverySet|Admission|Switch)\.v1$/.test(v),
  decisionDigest: isDigest,
});
type Entry = typeof entry extends (v: unknown) => v is infer T ? T : never;
const genesis = "0".repeat(64);

function readCommitted(path: string): Entry {
  const bytes = readFileSync(path);
  const lines = bytes.toString("utf8").split("\n");
  if (lines.pop() !== "") throw Error("torn journal line");
  let head: Entry | undefined;
  for (const line of lines) {
    const next: unknown = JSON.parse(line);
    if (!entry(next) || canonical(next) !== line) throw Error("invalid journal entry");
    const { entryDigest, ...body } = next;
    if (entryDigest !== digest(body) || next.prevDigest !== (head?.entryDigest ?? genesis) ||
        next.sequence !== (head?.sequence ?? 0) + 1 ||
        (head && (next.run !== head.run || next.epoch <= head.epoch))) throw Error("broken journal chain");
    head = next;
  }
  if (!head || !readFileSync(path + ".head").equals(Buffer.from(head.entryDigest + "\n"))) {
    throw Error("journal head mismatch");
  }
  return head;
}

/** An external checkpoint also detects rollback of the log and its local head together. */
export function validateChain(path: string, checkpoint?: string): Entry {
  const head = readCommitted(path);
  if (existsSync(path + ".pending") || (checkpoint !== undefined && head.entryDigest !== checkpoint)) {
    throw Error("uncommitted or stale journal");
  }
  return head;
}

function syncDirectory(path: string) {
  const fd = openSync(dirname(path), "r");
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

/** One O_APPEND write per decision. A durable pending head serializes writers.
 * After interrupted publication, readers and writers refuse until inspected. */
export function appendDecision(path: string, epoch: number, input: unknown): Entry {
  const doc = validate(input);
  if (!isCount(epoch) || (doc.schema === "Switch.v1" && doc.epoch !== epoch)) throw Error("invalid epoch");
  const pending = path + ".pending";
  const lock = openSync(pending, "wx", 0o600);
  let publishing = false;
  try {
    const prev = existsSync(path) || existsSync(path + ".head") ? readCommitted(path) : undefined;
    if (prev && (doc.run !== prev.run || epoch <= prev.epoch)) throw Error("stale decision");
    const body = { run: doc.run, schema: doc.schema, decisionDigest: digest(doc), epoch,
      sequence: (prev?.sequence ?? 0) + 1, prevDigest: prev?.entryDigest ?? genesis };
    const next = { ...body, entryDigest: digest(body) };
    const line = Buffer.from(canonical(next) + "\n");
    writeFileSync(lock, next.entryDigest + "\n");
    fsyncSync(lock);
    syncDirectory(path);
    publishing = true;
    const fd = openSync(path, constants.O_WRONLY | constants.O_APPEND | constants.O_NOFOLLOW |
      (prev ? 0 : constants.O_CREAT | constants.O_EXCL), 0o600);
    try {
      if (writeSync(fd, line) !== line.length) throw Error("incomplete journal write");
      fsyncSync(fd);
    } finally { closeSync(fd); }
    syncDirectory(path);
    renameSync(pending, path + ".head");
    syncDirectory(path);
    return next;
  } finally {
    closeSync(lock);
    if (!publishing) unlinkSync(pending);
  }
}
