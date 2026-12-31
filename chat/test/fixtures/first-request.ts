// Run only by test/relay-setup.test.ts, in a child vitest with chat's own per-file setup (test/env-setup.ts) and a
// fake relay: like every chat file that talks to the relay, its first request must find the relay up.
import { expect, it } from "vitest";

it("the relay answers this file's first request", async () => {
  const r = await fetch(process.env.CHAT_RELAY_URL!, { headers: { accept: "application/nostr+json" } });
  expect(r.status, "the relay's answer to this file's first request").toBe(200);
});
