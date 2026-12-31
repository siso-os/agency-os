// One run = one fresh Buzz relay for the chat tests: the pinned image (compose.yaml) on a fresh relay database (on
// DATABASE_URL_TEST's server), with its own Valkey (BSD-3-Clause), on a random loopback port. Torn down after the run.
// CHAT_TEST_RELAY_URL + CHAT_TEST_SECRET (+ CHAT_TEST_TENANT) reuse a relay you already run instead: a sidecar, or one
// left up while editing. With neither Docker nor CHAT_TEST_RELAY_URL, or without a test Postgres (DATABASE_URL_TEST or
// CHAT_TEST_PG, as every block's database tests need), this is a no-op: the relay tests skip and say why, the rest of the
// chat suite still runs. CHAT_TEST_DOCKER=0 skips Docker on a machine that has it.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import pg from "pg";
import { deriveKeys } from "../src/nostr.ts";
import type { TestProject } from "vitest/node";
import { RELAY_IMAGE, VALKEY_IMAGE } from "./images.ts";
import { waitForRelay } from "./relay-wait.ts";

// The values reach the chat test files only, through provide/inject (test/env-setup.ts copies them into process.env in
// each chat worker), so they never leak into another block's workers.
declare module "vitest" {
  interface ProvidedContext { chatEnv: Record<string, string> }
}

// No default server: a guessed localhost:5432 is whatever Postgres the machine runs, often another project's.
const PG = process.env.CHAT_TEST_PG?.trim() || process.env.DATABASE_URL_TEST?.trim() || "";
const PG_CONTAINER = process.env.CHAT_TEST_PG_CONTAINER?.trim();
const PG_FROM_DOCKER = process.env.CHAT_TEST_PG_HOST ?? "host.docker.internal";
const PG_PORT_FROM_DOCKER = process.env.CHAT_TEST_PG_PORT ?? ((PG && new URL(PG).port) || "5432");
const run = randomBytes(4).toString("hex");
const relayDb = `chat_buzz_${run}_test`;
const relayRole = `chat_buzz_${run}`;
const prefix = process.env.CHAT_TEST_CONTAINER_PREFIX ?? "blocks-chat-test";
const TENANT = "chat-test";
const names = { net: `${prefix}-${run}`, redis: `${prefix}-redis-${run}`, relay: `${prefix}-relay-${run}` };
let started = false;

const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
async function sql(q: string, db = PG) {
  const c = new pg.Client({ connectionString: db });
  await c.connect();
  try { await c.query(q); } finally { await c.end(); }
}
const freePort = () => new Promise<number>((res) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); }); });

function dockerUp(): boolean {
  if (process.env.CHAT_TEST_DOCKER === "0") return false;
  try { docker("info", "--format", "{{.ServerVersion}}"); return true; } catch { return false; }
}

export async function setup(project: TestProject) {
  const env: Record<string, string> = {};
  const give = () => project.provide("chatEnv", env);
  if (process.env.CHAT_TEST_RELAY_URL) {
    env.CHAT_RELAY_URL = process.env.CHAT_TEST_RELAY_URL;
    env.CHAT_IDENTITY_SECRET = process.env.CHAT_TEST_SECRET ?? "";
    env.CHAT_TENANT = process.env.CHAT_TEST_TENANT?.trim() || TENANT;
    give();
    return;
  }
  if (!dockerUp()) {
    console.log(JSON.stringify({ event: "chat.test_relay", state: "none", reason: "no Docker and no CHAT_TEST_RELAY_URL: relay tests skip" }));
    give();
    return;
  }
  if (process.arch !== "x64" && process.env.CHAT_TEST_ALLOW_EMULATION !== "1") {
    console.log(JSON.stringify({ event: "chat.test_relay", state: "none", reason: `relay image is linux/amd64-only and host arch is ${process.arch}: relay tests NOT RUN` }));
    give();
    return;
  }
  if (!PG) {
    console.log(JSON.stringify({ event: "chat.test_relay", state: "none", reason: "no DATABASE_URL_TEST (or CHAT_TEST_PG) for the relay's database: relay tests skip" }));
    give();
    return;
  }
  env.CHAT_TENANT = TENANT;
  const secret = randomBytes(32).toString("hex");
  const pass = randomBytes(12).toString("hex");
  await sql(`CREATE ROLE ${relayRole} LOGIN PASSWORD '${pass}'`);
  await sql(`CREATE DATABASE ${relayDb} OWNER ${relayRole}`);
  const port = await freePort();
  const owner = deriveKeys(secret, TENANT, "service").publicKey;
  docker("network", "create", names.net);
  started = true;
  if (PG_CONTAINER) docker("network", "connect", names.net, PG_CONTAINER);
  docker("run", "-d", "--name", names.redis, "--network", names.net, "--memory=256m", "--cpus=1", VALKEY_IMAGE);
  docker("run", "-d", "--name", names.relay, "--network", names.net, "--platform", "linux/amd64",
    "--memory=512m", "--cpus=1",
    "--add-host=host.docker.internal:host-gateway", "-p", `127.0.0.1:${port}:3000`,
    "-e", `DATABASE_URL=postgres://${relayRole}:${pass}@${PG_CONTAINER || PG_FROM_DOCKER}:${PG_CONTAINER ? "5432" : PG_PORT_FROM_DOCKER}/${relayDb}`,
    "-e", `REDIS_URL=redis://${names.redis}:6379/0`, "-e", "BUZZ_BIND_ADDR=0.0.0.0:3000", "-e", "BUZZ_HEALTH_PORT=8080",
    "-e", "BUZZ_METRICS_PORT=9102", "-e", "BUZZ_AUTO_MIGRATE=true", "-e", `BUZZ_RELAY_PRIVATE_KEY=${randomBytes(32).toString("hex")}`,
    "-e", `BUZZ_GIT_HOOK_HMAC_SECRET=${randomBytes(32).toString("hex")}`, "-e", "BUZZ_GIT_REPO_PATH=/tmp/git",
    "-e", "BUZZ_GIT_CONFORMANCE_PROBE=false", "-e", "BUZZ_REQUIRE_AUTH_TOKEN=true", "-e", "BUZZ_REQUIRE_RELAY_MEMBERSHIP=true",
    "-e", `RELAY_OWNER_PUBKEY=${owner}`, "-e", `RELAY_URL=ws://127.0.0.1:${port}`, "-e", "RUST_LOG=warn",
    // the 10k-message seed posts as one key; production keeps compose.yaml's limits
    "-e", "BUZZ_RATE_LIMIT_HUMAN_MESSAGES_PER_MIN=100000", "-e", "BUZZ_RATE_LIMIT_HUMAN_API_CALLS_PER_MIN=100000",
    RELAY_IMAGE);
  const url = `http://127.0.0.1:${port}`;
  const up = await waitForRelay(url, { container: names.relay });
  console.log(JSON.stringify({ event: "chat.test_relay", state: "up", ms: up.ms, tries: up.tries }));
  env.CHAT_RELAY_URL = url;
  env.CHAT_IDENTITY_SECRET = secret;
  env.CHAT_TEST_RELAY_CONTAINER = names.relay;
  env.CHAT_TEST_RELAY_DB = PG.replace(/\/[^/]*$/, `/${relayDb}`);
  env.CHAT_TEST_RELAY_ROLE = relayRole;
  give();
}

export async function teardown() {
  if (started) {
    // -v: the Valkey image declares a /data volume; without it every run outside CI leaves one anonymous volume behind.
    for (const n of [names.relay, names.redis]) try { docker("rm", "-f", "-v", n); } catch { /* gone */ }
    if (PG_CONTAINER) try { docker("network", "disconnect", names.net, PG_CONTAINER); } catch { /* gone */ }
    try { docker("network", "rm", names.net); } catch { /* gone */ }
    await sql(`DROP DATABASE IF EXISTS ${relayDb} WITH (FORCE)`).catch(() => {});
    await sql(`DROP ROLE IF EXISTS ${relayRole}`).catch(() => {});
  }
}
