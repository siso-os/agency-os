import { createPrivateKey, createPublicKey, KeyObject, sign, verify } from "node:crypto";
import { canonical, digest } from "./canonical.ts";
import { isDigest, validate, validateReady } from "./schemas.ts";

export type Binding = { run: string; artifact: string; now?: number };
type Key = KeyObject | string | Buffer;

function payload(input: unknown, { run, artifact, now }: Binding) {
  const doc = validate(input);
  validateReady(doc, now);
  if (run !== doc.run || !isDigest(artifact) ||
      (doc.schema === "SourcePlan.v1" && artifact !== doc.targetArtifact) ||
      (doc.schema === "Admission.v1" && artifact !== doc.artifact) ||
      (doc.schema === "Switch.v1" && artifact !== doc.desiredRelease)) {
    throw Error("unexpected run or artifact");
  }
  return { schema: doc.schema, run, digest: digest(doc), artifact,
    expires: doc.schema === "Admission.v1" ? doc.expires : null };
}

function bytes(body: ReturnType<typeof payload>) {
  return Buffer.from("upgrade-receipt.v1\n" + canonical(body), "utf8");
}

export function signContract(input: unknown, key: Key, expected: Binding) {
  const body = payload(input, expected);
  const privateKey = key instanceof KeyObject ? key : createPrivateKey(key);
  if (privateKey.asymmetricKeyType !== "ed25519" || privateKey.type !== "private") throw Error("expected Ed25519 key");
  return { ...body, signature: sign(null, bytes(body), privateKey).toString("base64") };
}

export function verifySignature(input: unknown, receipt: unknown, key: Key, expected: Binding): void {
  const body = payload(input, expected);
  canonical(receipt);
  if (!receipt || typeof receipt !== "object" || !("signature" in receipt) || typeof receipt.signature !== "string") {
    throw Error("invalid receipt");
  }
  const { signature, ...provided } = receipt;
  const raw = Buffer.from(signature, "base64");
  const publicKey = key instanceof KeyObject ? key : createPublicKey(key);
  if (publicKey.type !== "public" || publicKey.asymmetricKeyType !== "ed25519" ||
      canonical(body) !== canonical(provided) || raw.length !== 64 || raw.toString("base64") !== signature ||
      !verify(null, bytes(body), publicKey, raw)) throw Error("receipt rejected");
}
