import { readFileSync } from "node:fs";
import { canonical, digest } from "./canonical.ts";
import { validateChain } from "./journal.ts";
import { validate, validateCrossBinding, validateReady } from "./schemas.ts";
import { signContract, verifySignature } from "./sign.ts";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));

function main(args: string[]) {
  const rest = args.filter(arg => arg !== "--dry-run");
  if (rest.length === 1 && args.includes("--dry-run")) rest.unshift("validate");
  const [cmd, file, key, run, artifact, receipt] = rest;
  if (!file) throw Error("missing input");
  if (cmd === "validate" && rest.length === 2) {
    const data: unknown = read(file);
    if (Array.isArray(data)) validateCrossBinding(data);
    else validateReady(validate(data));
    return { digest: digest(data) };
  }
  if (cmd === "verify-chain" && (rest.length === 2 || rest.length === 3)) {
    const head = validateChain(file, key);
    return { sequence: head.sequence, entryDigest: head.entryDigest };
  }
  if (key && run && artifact) {
    if (cmd === "sign" && rest.length === 5) return signContract(read(file), readFileSync(key), { run, artifact });
    if (cmd === "verify-signature" && receipt && rest.length === 6) {
      verifySignature(read(file), read(receipt), readFileSync(key), { run, artifact });
      return { verified: true };
    }
  }
  throw Error("invalid arguments");
}

try {
  console.log(canonical(main(process.argv.slice(2))));
} catch {
  console.error("Upgrade contract check failed");
  process.exitCode = 1;
}
