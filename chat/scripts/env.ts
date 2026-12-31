// Prints the chat block's env lines for a box env file (new secrets every run; never commit the output):
//   node chat/scripts/env.ts >> <box.env>          (CHAT_TENANT defaults to "default")
// With CHAT_IDENTITY_SECRET already set, prints only the owner pubkey it implies (after a secret or tenant change).
import { randomBytes } from "node:crypto";
import { deriveKeys } from "../src/nostr.ts";

const tenant = process.env.CHAT_TENANT?.trim() || "default";
const given = process.env.CHAT_IDENTITY_SECRET;
const secret = given ?? randomBytes(32).toString("hex");
const owner = deriveKeys(secret, tenant, "service").publicKey;
if (given) {
  console.log(`CHAT_RELAY_OWNER_PUBKEY=${owner}`);
} else {
  console.log([
    `CHAT_TENANT=${tenant}`,
    `CHAT_IDENTITY_SECRET=${secret}`,
    `CHAT_RELAY_OWNER_PUBKEY=${owner}`,
    `CHAT_RELAY_PRIVATE_KEY=${randomBytes(32).toString("hex")}`,
    `CHAT_GIT_HMAC_SECRET=${randomBytes(32).toString("hex")}`,
    `CHAT_BUZZ_DB_PASSWORD=${randomBytes(18).toString("base64url")}`,
  ].join("\n"));
}
