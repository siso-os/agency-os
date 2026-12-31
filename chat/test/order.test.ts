// A burst reads back in the order it was sent, however long it is, and a room is never far ahead of the clock.
import { describe, expect, it } from "vitest";
import type { NostrEvent } from "../src/nostr.ts";
import { AHEAD, newestFirst, oldestFirst, Stamps } from "../src/order.ts";

const NOW = 1_800_000_000, post = (n: number) => ({ kind: 9, tags: [["h", "room"]], content: String(n) });
/** As a relay hands them out: by the second, and inside one by an id that says nothing. */
const read = (sent: Array<{ created_at?: number; tags: string[][]; content: string }>) =>
  sent.map((e, n) => ({ ...e, kind: 9, id: String((n * 7919) % 1009).padStart(4, "0"), pubkey: "", sig: "", created_at: e.created_at! }) satisfies NostrEvent)
    .sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1));

describe("the order of a burst", () => {
  it("holds past the seconds a room may run ahead", () => {
    const stamps = new Stamps(), sent = Array.from({ length: 120 }, (_, n) => stamps.stamp("room", post(n), NOW + Math.floor(n / 50)));
    expect(newestFirst(read(sent)).map((e) => Number(e.content))).toEqual(Array.from({ length: 120 }, (_, n) => 119 - n));
    expect(oldestFirst(read(sent)).map((e) => Number(e.content))).toEqual(Array.from({ length: 120 }, (_, n) => n));
    expect(Math.max(...sent.map((e) => e.created_at!))).toBeLessThanOrEqual(NOW + 2 + AHEAD);
  });
  it("counts each room by itself, and says no place where the second is its own", () => {
    const stamps = new Stamps(), one = stamps.stamp("a", post(1), NOW), two = stamps.stamp("b", post(2), NOW), later = stamps.stamp("a", post(3), NOW + 600);
    expect([one.created_at, two.created_at, later.created_at]).toEqual([NOW, NOW, NOW + 600]);
    expect([one, two, later].map((e) => e.tags)).toEqual([[["h", "room"]], [["h", "room"]], [["h", "room"]]]);
  });
});
