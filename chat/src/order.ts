// The order of messages. A relay counts time in whole seconds, so what is posted within one second has none of its own there.
import { tag, type EventTemplate, type NostrEvent } from "./nostr.ts";

/** How far a room's messages may run ahead of the clock, in seconds, so that each has a second to itself. */
export const AHEAD = 30;
/** Which message of its second it is, once a room is that far ahead and seconds have to be shared. */
export const PLACE_TAG = "place";
const placeOf = (e: NostrEvent) => Number(tag(e, PLACE_TAG)) || 0;

/** Gives every message of a room a time after the one before it: the next second, and at the very front the next place in the same second. */
export class Stamps {
  private readonly last = new Map<string, { at: number; place: number }>();
  stamp(room: string, t: EventTemplate, now = Math.floor(Date.now() / 1000)): EventTemplate {
    const was = this.last.get(room) ?? { at: 0, place: 0 }, at = Math.max(now, Math.min(was.at + 1, now + AHEAD)), place = at === was.at ? was.place + 1 : 0;
    this.last.set(room, { at, place });
    return { ...t, ...(place ? { tags: [...t.tags, [PLACE_TAG, String(place)]] } : {}), created_at: at };
  }
}

/** Newest first. What says nothing of its place stays as the relay gave it. */
export const newestFirst = (events: readonly NostrEvent[]): NostrEvent[] => [...events].sort((a, b) => b.created_at - a.created_at || placeOf(b) - placeOf(a));
export const oldestFirst = (events: readonly NostrEvent[]): NostrEvent[] => [...events].sort((a, b) => a.created_at - b.created_at || placeOf(a) - placeOf(b) || (a.id < b.id ? -1 : 1));
