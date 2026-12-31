// Scale, on the real relay: 10,000 messages in one room scroll back completely through the history API, newest first,
// no gaps, no repeats (seeded at real time: the relay refuses back-dated events), at a page size the screen uses.
import { availableParallelism } from "node:os";
import { setTimeout } from "node:timers/promises";
import { Worker } from "node:worker_threads";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signEvent, type Keys } from "../src/nostr.ts";
import { json, makeHost, relay, type Host } from "./helpers.ts";

const NOSTR_URL = new URL("../src/nostr.ts", import.meta.url).href;
const RELAY_URL = new URL("../src/relay.ts", import.meta.url).href;

// Each worker signs kind-9 events and submits them through the real Relay.publish (NIP-98 + POST /events)
// with bounded AIMD concurrency/backpressure and idempotent retries on the same signed event id.
const SEED_WORKER = `
import { parentPort, workerData } from "node:worker_threads";
import { setTimeout } from "node:timers/promises";
import { signEvent } from ${JSON.stringify(NOSTR_URL)};
import { Relay } from ${JSON.stringify(RELAY_URL)};

const { relayUrl, timeoutMs, room, keys, start, end, maxInFlight } = workerData;
const client = new Relay(relayUrl, timeoutMs);
const keyPair = { secretKey: new Uint8Array(keys.secretKey), publicKey: keys.publicKey };
const minInFlight = 2;
let limit = Math.min(4, maxInFlight);
let okStreak = 0;
let retries = 0;
let published = 0;
let nextIndex = start;
let inFlight = 0;
let fatal = null;

async function publishOne(index) {
  const signed = signEvent({ kind: 9, tags: [["h", room]], content: \`Alert #\${index}\` }, keyPair);
  for (let attempt = 1; ; attempt++) {
    try {
      await client.publish(keyPair, signed);
      published++;
      okStreak++;
      if (limit < maxInFlight && okStreak >= limit * 2) {
        limit++;
        okStreak = 0;
      }
      return;
    } catch (error) {
      okStreak = 0;
      limit = Math.max(minInFlight, Math.floor(limit / 2));
      if (attempt >= 6) throw error;
      retries++;
      await setTimeout(100 * attempt + Math.floor(Math.random() * 40));
    }
  }
}

await new Promise((resolve, reject) => {
  const pump = () => {
    if (fatal) return;
    if (nextIndex >= end && inFlight === 0) {
      resolve();
      return;
    }
    while (!fatal && inFlight < limit && nextIndex < end) {
      const idx = nextIndex++;
      inFlight++;
      publishOne(idx).then(
        () => {
          inFlight--;
          pump();
        },
        (error) => {
          inFlight--;
          if (!fatal) {
            fatal = error;
            reject(error);
          }
        },
      );
    }
  };
  pump();
});

parentPort.postMessage({ published, retries });
`;

type SeedStats = { published: number; retries: number };

async function seedRange(
  relayUrl: string,
  timeoutMs: number,
  room: string,
  keys: Keys,
  start: number,
  end: number,
  maxInFlight: number,
): Promise<SeedStats> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(SEED_WORKER, {
      eval: true,
      workerData: { relayUrl, timeoutMs, room, keys, start, end, maxInFlight },
    });
    let settled = false;
    const finish = (err: unknown, stats?: SeedStats) => {
      if (settled) return;
      settled = true;
      void worker.terminate().catch(() => undefined);
      if (err !== null && err !== undefined) reject(err);
      else resolve(stats!);
    };
    worker.once("message", (stats: SeedStats) => finish(null, stats));
    worker.once("error", (err) => finish(err));
    worker.once("exit", (code) => {
      if (!settled) finish(new Error(`chat scale seed worker exited with code ${code}`));
    });
  });
}

describe.skipIf(!relay)("10,000 messages (on the relay)", () => {
  let h: Host;
  beforeAll(async () => { h = await makeHost(); });
  afterAll(async () => { await h?.close(); });

  it("10,000 messages: every one reachable by scrolling, in order, once", async () => {
    await h.as.CEO.get("/api/b/chat/rooms"); // admits CEO and creates the rooms
    const s = h.block.service()!;
    const keys = s.keysFor({ id: h.users.CEO.id });
    const room = (await h.db.pool.query("SELECT relay_id::text AS id FROM chat.rooms WHERE slug='alerts'")).rows[0].id;
    const N = 10_000;
    const t0 = Date.now();
    // Preflight message #0 directly on the host's Relay instance before fanning out the rest.
    const layFirst = async (event: ReturnType<typeof signEvent>, left = 4): Promise<unknown> => {
      try { return await s.relay.publish(keys, event); }
      catch (error) { if (!left) throw error; await setTimeout(250 * (5 - left)); return layFirst(event, left - 1); }
    };
    await layFirst(signEvent({ kind: 9, tags: [["h", room]], content: "Alert #0" }, keys));

    // Laying them down is not what is tested: parallelize Schnorr signing + real NIP-98 POST /events
    // across bounded worker threads with AIMD backpressure, keeping total in-flight requests <= 36.
    const workerCount = Math.min(Math.max(2, availableParallelism()), 6);
    const maxPerWorker = Math.max(4, Math.floor(36 / workerCount));
    const remaining = N - 1;
    const chunk = Math.ceil(remaining / workerCount);
    const jobs: Array<Promise<SeedStats>> = [];
    for (let w = 0; w < workerCount; w++) {
      const start = 1 + w * chunk;
      const end = Math.min(N, start + chunk);
      if (start < end) jobs.push(seedRange(s.relay.http, s.relay.timeoutMs, room, keys, start, end, maxPerWorker));
    }
    const results = await Promise.all(jobs);
    const published = 1 + results.reduce((sum, r) => sum + r.published, 0);
    const retries = results.reduce((sum, r) => sum + r.retries, 0);
    expect(published).toBe(N);

    const seeded = Date.now() - t0;
    const seen: number[] = [];
    const stamps: number[] = [];
    let before: string | null = null;
    let pages = 0;
    const t1 = Date.now();
    do {
      const q: Record<string, string | number> = { limit: 200 };
      if (before) q.before = before;
      const page = await json(await h.as.CEO.get("/api/b/chat/rooms/alerts/messages", q));
      expect(page.status).toBe(200);
      for (const m of page.body.messages) { seen.push(Number(m.text.slice("Alert #".length))); stamps.push(m.ts); }
      before = page.body.next;
      pages++;
    } while (before && pages < 100);
    const scrolled = Date.now() - t1;
    expect(before).toBeNull();
    expect(seen.length).toBe(N);
    expect(new Set(seen).size).toBe(N);
    // newest first: timestamps never go up (many share a second; the cursor breaks ties by id without gaps)
    expect(stamps.every((t, i) => i === 0 || t <= stamps[i - 1]!)).toBe(true);
    expect(Math.min(...seen)).toBe(0);
    expect(Math.max(...seen)).toBe(N - 1);
    console.log(JSON.stringify({ event: "chat.scale", messages: N, seed_ms: seeded, scroll_ms: scrolled, pages, ms_per_page: Math.round(scrolled / pages), workers: jobs.length, retries }));
    expect(scrolled / pages).toBeLessThan(2000);
  // Laying ten thousand down one by one takes a busy machine minutes. How long the scrolling takes is tested above.
  }, 420_000);
});
