import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { canonical, digest, sha256 } from "./canonical.ts";
import { artifact, fixture, run } from "./fixtures/bundle.ts";
import { appendDecision, validateChain, validateCrossBinding } from "./journal.ts";
import { validate, type Bundle } from "./schemas.ts";
import { signContract, verifySignature } from "./sign.ts";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const expected = { artifact, run };

function scratch(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "contract-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("canonical bytes sort every object including integer keys and keep array order", () => {
  assert.equal(canonical({ z: 0, a: [{ 2: false, 12: null }, "ø"] }), '{"a":[{"12":null,"2":false},"ø"],"z":0}');
  assert.equal(digest({ b: 2, a: 1 }), sha256('{"a":1,"b":2}'));
  assert.notEqual(digest([1, 2]), digest([2, 1]));
});

test("non-JSON, sparse, hidden, cyclic and accessor data are refused", () => {
  const cyclic: unknown[] = [];
  cyclic.push(cyclic);
  for (const invalid of [NaN, Infinity, -Infinity, undefined, 1n, () => 1, Symbol(), cyclic,
    new Date(), new Array(2), { [Symbol()]: true }, { get data() { return 1; } }]) {
    assert.throws(() => canonical({ nested: [invalid] }));
  }
});

for (const doc of fixture()) {
  test(doc.schema + " requires each field, exact version and closed shape", () => {
    assert.equal(validate(doc), doc);
    for (const field of Object.keys(doc)) {
      const partial = { ...doc } as Record<string, unknown>;
      delete partial[field];
      assert.throws(() => validate(partial));
      assert.throws(() => validate({ ...doc, [field]: null }));
    }
    assert.throws(() => validate({ ...doc, schema: doc.schema.replace("v1", "v2") }));
    assert.throws(() => validate({ ...doc, unexpected: true }));
  });
}

test("bundle validation is read-only and accepts only a complete ordered chain", () => {
  const docs = fixture();
  const before = canonical(docs);
  validateCrossBinding(docs);
  assert.equal(canonical(docs), before);
  assert.throws(() => validateCrossBinding(docs.slice(0, 4)));
  assert.throws(() => validateCrossBinding(docs.reverse()));
});

const swaps: Record<string, (docs: Bundle) => void> = {
  "input digest": ([a]) => { a.baseArtifact = digest("other"); },
  "run mismatch": ([, b]) => { b.run = "different"; },
  "source reference": ([, b]) => { b.sourcePlanDigest = digest("other"); },
  "store reference": ([, , c]) => { c.restoredProof.storePlanDigest = digest("other"); },
  "observer reference": ([, , , d]) => { d.observerProof.recoverySetDigest = digest("other"); },
  "admission reference": ([, , , , e]) => { e.lastDurableTransition.admissionDigest = digest("other"); },
  "recovery reference": ([, , , , e]) => { e.recoverySet = digest("other"); },
  "schema after": ([, , , , e]) => { e.schemaDigest = digest("other"); },
  "switch target": ([, , , , e]) => { e.desiredRelease = digest("other"); },
  "old tree observed after flip": ([a, , , , e]) => { e.observedRelease = a.baseArtifact; },
  "effects released during probe": ([, , , , e]) => { e.effectsHeld = false; },
  "open intent without possible writes": ([, , , , e]) => { e.phase = e.lastDurableTransition.phase = "OPEN_INTENT"; },
};
for (const [name, swap] of Object.entries(swaps)) {
  test("rejects " + name + " before a hook", () => {
    const bundle = fixture();
    swap(bundle);
    let called = false;
    assert.throws(() => { validateCrossBinding(bundle); called = true; });
    assert.equal(called, false);
  });
}

test("a receipt for one target, run or payload cannot authorize another", () => {
  for (const doc of fixture()) {
    const receipt = signContract(doc, privateKey, expected);
    verifySignature(doc, receipt, publicKey, expected);
    assert.throws(() => verifySignature(doc, receipt, publicKey, { ...expected, artifact: digest("other") }));
    assert.throws(() => verifySignature(doc, receipt, publicKey, { ...expected, run: "next" }));
    assert.throws(() => verifySignature(doc, { ...receipt, digest: digest("altered") }, publicKey, expected));
    assert.throws(() => verifySignature(doc, receipt, generateKeyPairSync("ed25519").publicKey, expected));
  }
  const admission = fixture()[3];
  const signed = signContract(admission, privateKey, expected);
  const other = { ...admission, artifact: digest("other") };
  assert.throws(() => verifySignature(other, signed, publicKey, { run, artifact: other.artifact }));
  assert.throws(() => verifySignature({ ...admission, policy: digest(2) }, signed, publicKey, expected));
  assert.throws(() => signContract(admission, generateKeyPairSync("ed448").privateKey, expected));
});

test("expiry is exclusive, bound to the receipt and checked at use", () => {
  const docs = fixture();
  const admission = docs[3];
  const signed = signContract(admission, privateKey, expected);
  const expired = { ...expected, now: admission.expires };
  verifySignature(admission, signed, publicKey, { ...expected, now: expired.now - 1 });
  assert.throws(() => verifySignature(admission, signed, publicKey, expired));
  assert.throws(() => verifySignature(admission, { ...signed, expires: expired.now + 1 }, publicKey, expected));
  assert.throws(() => signContract(admission, privateKey, expired));
  assert.throws(() => validateCrossBinding(docs, expired.now));
  admission.checks[0]!.passed = false;
  assert.throws(() => signContract(admission, privateKey, expected));
});

test("journal persists ordered decisions and refuses replay, run mixup or a pending writer", t => {
  const file = join(scratch(t), "decisions");
  const docs = fixture();
  const first = appendDecision(file, 1, docs[0]);
  const second = appendDecision(file, 2, docs[1]);
  assert.equal(second.prevDigest, first.entryDigest);
  assert.equal(second.sequence, 2);
  assert.deepEqual(validateChain(file, second.entryDigest), second);
  assert.throws(() => validateChain(file, first.entryDigest));
  for (const n of [0, 1, 2, 2.1]) assert.throws(() => appendDecision(file, n, docs[2]));
  assert.throws(() => appendDecision(file, 3, { ...docs[2], run: "other" }));
  assert.throws(() => appendDecision(file, 4, docs[4]));
  assert.deepEqual(validateChain(file), second);
  writeFileSync(file + ".pending", "incomplete");
  assert.throws(() => appendDecision(file, 3, docs[2]));
  assert.throws(() => validateChain(file));
});

test("journal rejects tamper, missing middle or final line, torn tail and replay", t => {
  const file = join(scratch(t), "decisions");
  const docs = fixture();
  docs.forEach((d, i) => appendDecision(file, i + 1, d));
  const original = readFileSync(file, "utf8");
  const lines = original.trimEnd().split("\n");
  for (const bad of [original.replace(run, "other"), lines.filter((_, i) => i !== 2).join("\n") + "\n",
    lines.slice(0, -1).join("\n") + "\n", original.slice(0, -1), original + lines[4] + "\n", ""]) {
    writeFileSync(file, bad);
    assert.throws(() => validateChain(file));
    assert.throws(() => appendDecision(file, 6, docs[0]));
    assert.equal(readFileSync(file, "utf8"), bad);
  }
});

test("CLI dry-run, bundle, signature and chain modes refuse faults without leaking input", t => {
  const dir = scratch(t);
  const put = (name: string, bytes: string) => {
    writeFileSync(join(dir, name), bytes, { mode: 0o600 });
    return join(dir, name);
  };
  const call = (ok: boolean, ...args: string[]) => {
    const out = spawnSync(process.execPath, [join(import.meta.dirname, "cli.ts"), ...args], { encoding: "utf8" });
    assert.equal(out.status, ok ? 0 : 1, out.stderr);
    assert.doesNotMatch(out.stderr + out.stdout, /private-input|PRIVATE KEY|trial-payload/);
    if (!ok) assert.equal(out.stdout, "");
    return out.stdout;
  };
  const docs = fixture();
  const file = put("document", canonical(docs[3]));
  const key = put("private-input", privateKey.export({ type: "pkcs8", format: "pem" }).toString());
  const pub = put("public", publicKey.export({ type: "spki", format: "pem" }).toString());
  call(true, "--dry-run", file);
  call(true, "validate", put("bundle", canonical(docs)), "--dry-run");
  const receipt = put("receipt", call(true, "sign", file, key, run, artifact));
  call(true, "verify-signature", file, pub, run, artifact, receipt);
  call(false, "verify-signature", file, pub, run, digest(2), receipt);
  const journal = join(dir, "log");
  const head = appendDecision(journal, 1, docs[0]);
  call(true, "verify-chain", journal, head.entryDigest);
  call(false, "verify-chain", journal, digest(0));
  call(false, "validate", put("invalid", '{"trial-payload":'));
  call(false, "validate", put("expired", canonical({ ...docs[3], expires: 1 })));
});
