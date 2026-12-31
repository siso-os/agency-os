// Nostr keys and events for the chat block, server side only. Keys are HMAC-SHA256(secret, "<tenant>:<subject>"): the
// secret is CHAT_IDENTITY_SECRET, the tenant is the host's tenant id, and the private key never leaves this process (the
// server signs every event; no browser holds a key).
import { createHash, createHmac, randomUUID } from "node:crypto";
import { schnorr } from "@noble/curves/secp256k1.js";

export type NostrEvent = {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
};
export type EventTemplate = { kind: number; tags: string[][]; content: string; created_at?: number };
export type Keys = { secretKey: Uint8Array; publicKey: string };

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");

/** One person's (or bot's) key: stable across restarts for the same secret + tenant + subject, different per subject. */
export function deriveKeys(secret: string, tenant: string, subject: string): Keys {
  if (!secret || secret.length < 32) throw new Error("CHAT_IDENTITY_SECRET must be at least 32 characters");
  const secretKey = new Uint8Array(createHmac("sha256", secret).update(`${tenant}:${subject}`).digest());
  return { secretKey, publicKey: hex(schnorr.getPublicKey(secretKey)) };
}

/**
 * Thrown at boot when CHAT_RELAY_OWNER_PUBKEY does not match the service pubkey derived from
 * CHAT_IDENTITY_SECRET + CHAT_TENANT. Without this check, every relay admin event (room creation, member/bot
 * admission, roster sync) fails with 403 relay_membership_required. Never holds or prints any secret material.
 */
export class RelayOwnerMismatchError extends Error {
  readonly tenant: string;
  readonly expectedPubkey: string;
  readonly configuredPubkey: string;
  constructor(tenant: string, expectedPubkey: string, configuredPubkey: string, message: string) {
    super(message);
    this.name = "RelayOwnerMismatchError";
    this.tenant = tenant;
    this.expectedPubkey = expectedPubkey;
    this.configuredPubkey = configuredPubkey;
  }
}

/**
 * Validates that CHAT_RELAY_OWNER_PUBKEY matches the service pubkey derived for the active CHAT_TENANT when both
 * CHAT_IDENTITY_SECRET and CHAT_RELAY_OWNER_PUBKEY are set. No-op when relayOwnerPubkey is unset or blank.
 * Never includes CHAT_IDENTITY_SECRET or any derived private key in the thrown error.
 */
export function assertRelayOwnerMatchesServiceKey(input: {
  secret: string;
  tenant: string;
  relayOwnerPubkey?: string | null;
}): void {
  const configured = input.relayOwnerPubkey?.trim().toLowerCase() ?? "";
  if (!configured) return;
  const tenant = input.tenant.trim() || "default";
  const expected = deriveKeys(input.secret, tenant, "service").publicKey;
  if (configured === expected) return;
  const defaultPubkey = tenant !== "default" ? deriveKeys(input.secret, "default", "service").publicKey : null;
  const hint = defaultPubkey && configured === defaultPubkey
    ? `CHAT_RELAY_OWNER_PUBKEY was derived for CHAT_TENANT="default", not CHAT_TENANT="${tenant}" — re-derive with CHAT_TENANT=${tenant} node blocks/chat/scripts/env.ts.`
    : `Verify CHAT_TENANT="${tenant}" matches the tenant used to derive CHAT_RELAY_OWNER_PUBKEY (re-derive with CHAT_TENANT=${tenant} node blocks/chat/scripts/env.ts).`;
  throw new RelayOwnerMismatchError(
    tenant,
    expected,
    configured,
    `CHAT_RELAY_OWNER_PUBKEY mismatch for CHAT_TENANT="${tenant}" (expected service pubkey ${expected.slice(0, 12)}…, configured ${configured.slice(0, 12)}…): every relay admin call would fail with relay_membership_required. ${hint}`,
  );
}

export function eventId(e: Omit<NostrEvent, "id" | "sig">): string {
  return createHash("sha256").update(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])).digest("hex");
}

export function signEvent(t: EventTemplate, keys: Keys): NostrEvent {
  const base = { pubkey: keys.publicKey, created_at: t.created_at ?? Math.floor(Date.now() / 1000), kind: t.kind, tags: t.tags, content: t.content };
  const id = eventId(base);
  return { ...base, id, sig: hex(schnorr.sign(Buffer.from(id, "hex"), keys.secretKey)) };
}

export function verifyEvent(e: NostrEvent): boolean {
  try {
    if (eventId(e) !== e.id) return false;
    return schnorr.verify(Buffer.from(e.sig, "hex"), Buffer.from(e.id, "hex"), Buffer.from(e.pubkey, "hex"));
  } catch {
    return false;
  }
}

/** NIP-98: the Authorization header for one HTTP call to the relay. */
export function nip98Header(url: string, method: string, body: string | null, keys: Keys): string {
  const tags = [["u", url], ["method", method], ["nonce", randomUUID()]];
  if (body !== null) tags.push(["payload", createHash("sha256").update(body).digest("hex")]);
  const ev = signEvent({ kind: 27235, tags, content: "" }, keys);
  return `Nostr ${Buffer.from(JSON.stringify(ev)).toString("base64")}`;
}

export const tag = (e: Pick<NostrEvent, "tags">, name: string): string | undefined => e.tags.find((t) => t[0] === name)?.[1];
