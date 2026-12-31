// The rooms and bots a host sets. roles null = every person with chat.read; otherwise one of the host's roles.
// Four fixed categories group the room list: general, store (one room per store or sales channel), team (one room per
// team) and automated (where bots post). A host passes its own rooms and bots to chatBlock(), or names a pack file in
// CHAT_PACK (readPack below); with neither there is one room for everyone and no named bots.
import { readFileSync } from "node:fs";

export const ROOM_CATEGORIES = ["general", "store", "team", "automated"] as const;
export type RoomCategory = (typeof ROOM_CATEGORIES)[number];

export type RoomSpec = { slug: string; name: string; about: string; roles: string[] | null; sort: number; category?: RoomCategory };

/**
 * A named bot and the rooms it posts into (GET /bots shows the map, the screen labels it). A bot may post into a room
 * not listed here (postAsBot checks the room exists, not this map).
 */
export type BotSpec = { name: string; display_name: string; about: string; rooms: string[] };

/** A host's rooms and bots as one file: { "rooms": RoomSpec[], "bots"?: BotSpec[] }. */
export type ChatPack = { rooms: RoomSpec[]; bots: BotSpec[] };

/** With no rooms set: one room for everyone. */
export const DEFAULT_ROOMS: RoomSpec[] = [
  { slug: "general", name: "general", about: "General talk", roles: null, sort: 10, category: "general" },
];

const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/;
const BOT = /^[a-z0-9][a-z0-9-]{1,31}$/;

/** Checks a pack (from a file or a host's own code); throws with the first thing wrong, naming where it is. */
export function checkPack(input: unknown, where = "chat pack"): ChatPack {
  function fail(what: string): never {
    throw new Error(`${where}: ${what}`);
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("not an object");
  const raw = input as { rooms?: unknown; bots?: unknown };
  if (!Array.isArray(raw.rooms) || raw.rooms.length === 0) fail("rooms must be a non-empty list");
  const slugs = new Set<string>();
  const rooms = (raw.rooms as unknown[]).map((r, i): RoomSpec => {
    const x = (r ?? {}) as Record<string, unknown>;
    if (typeof x.slug !== "string" || !SLUG.test(x.slug)) fail(`rooms[${i}].slug must be a-z, 0-9 and dashes (1-40)`);
    if (slugs.has(x.slug as string)) fail(`rooms[${i}].slug "${x.slug}" is repeated`);
    slugs.add(x.slug as string);
    if (x.roles !== null && !(Array.isArray(x.roles) && x.roles.length && x.roles.every((y) => typeof y === "string" && y.length <= 40))) fail(`rooms[${i}].roles must be null or a list of role names`);
    if (x.category !== undefined && !(ROOM_CATEGORIES as readonly unknown[]).includes(x.category)) fail(`rooms[${i}].category must be one of ${ROOM_CATEGORIES.join(", ")}`);
    if (typeof x.sort !== "number" || !Number.isInteger(x.sort)) fail(`rooms[${i}].sort must be a whole number`);
    return {
      slug: x.slug as string,
      name: typeof x.name === "string" && x.name ? x.name : (x.slug as string),
      about: typeof x.about === "string" ? x.about.slice(0, 300) : "",
      roles: x.roles as string[] | null,
      sort: x.sort as number,
      ...(x.category ? { category: x.category as RoomCategory } : {}),
    };
  });
  if (raw.bots !== undefined && !Array.isArray(raw.bots)) fail("bots must be a list");
  const bots = ((raw.bots ?? []) as unknown[]).map((b, i): BotSpec => {
    const x = (b ?? {}) as Record<string, unknown>;
    if (typeof x.name !== "string" || !BOT.test(x.name)) fail(`bots[${i}].name must be a-z, 0-9 and dashes (2-32)`);
    if (!Array.isArray(x.rooms) || !x.rooms.every((y) => typeof y === "string")) fail(`bots[${i}].rooms must be a list of room slugs`);
    return { name: x.name as string, display_name: typeof x.display_name === "string" && x.display_name ? x.display_name : (x.name as string), about: typeof x.about === "string" ? x.about : "", rooms: x.rooms as string[] };
  });
  return { rooms, bots };
}

/** Reads and checks a pack file (CHAT_PACK). */
export function readPack(path: string): ChatPack {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new Error(`CHAT_PACK ${path}: ${(e as Error).message}`);
  }
  return checkPack(parsed, `CHAT_PACK ${path}`);
}
