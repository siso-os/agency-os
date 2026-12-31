// Copies the run's relay values from test/global-setup.ts (provide/inject) into this chat worker's
// process.env, so they never leak into another block's workers. Every CHAT_* and MINIO_* value the worker inherited
// from the shell is dropped first: only global-setup may hand the tests a relay (or a relay container and database
// they stop and drop), so a box env loaded in the operator's shell can never point a test at a real relay or store.
// Then, with a relay, it waits for that relay to answer before the file runs (test/relay-wait.ts): the live suite
// restarts it, and under emulation it can take a while to come back.
import { inject } from "vitest";
import { waitForRelay } from "./relay-wait.ts";

for (const key of Object.keys(process.env)) if (/^(CHAT|MINIO)_/.test(key)) delete process.env[key];
Object.assign(process.env, inject("chatEnv"));
// A DOM file (chat/test/web, jsdom) never reaches the relay, and jsdom's AbortSignal is not one node's fetch takes.
// CHAT_RELAY_WAIT_MS (from global-setup's values only) sets the limit; the default is relay-wait.ts's two minutes.
if (process.env.CHAT_RELAY_URL && !("window" in globalThis)) {
  const limit = Number(process.env.CHAT_RELAY_WAIT_MS);
  await waitForRelay(process.env.CHAT_RELAY_URL, { container: process.env.CHAT_TEST_RELAY_CONTAINER, ...(limit > 0 ? { timeoutMs: limit } : {}) });
}
