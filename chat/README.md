# Chat (Trò chuyện): rooms for people and their agents, as a SISO block

Rooms where staff and their AI agents talk; orders, stock alerts and approvals are posted in by named bots (the
Discord replacement). Messages live in an intact Buzz relay (block/buzz, Apache-2.0, the official image pinned by
digest, no fork); the block is the bridge between the host's sessions and roles and the relay. Where it came from and
its licences: [credits](../CREDITS.md).

## How it works
- **Relay**: `chat-relay` (compose.yaml) on the box's network, never published; its own database `buzz` on the box's
  Postgres; `chat-redis` (Valkey 8, BSD-3-Clause, Redis-wire-compatible) for presence and fan-out. Relay membership is required; the only owner is the api's service key.
- **Bridge** (`src/`): a person's key is `HMAC-SHA256(CHAT_IDENTITY_SECRET, "<tenant>:user:<host id>")`, so there is
  no second sign-in and the key is the same after a restart. The key never leaves the api: every event is signed
  there. Host roles decide room rosters: the service key admits people (NIP-43 kind 9030) and adds or removes them from
  rooms (9000/9001) to match their roles on every open, and the bridge checks the same rule before every read and
  write (fail closed even if the relay is stale).
- **Data**: messages live in the relay (`buzz`); the block's schema `chat` holds the map: rooms, members, bots, what
  rosters the relay was told, read marks, attachments and the bot post ledger (idempotency).
- **Rooms**: the host's own, as a pack (API.md "Rooms and bots"): `chatBlock({ rooms, bots })`, or a JSON file named by
  `CHAT_PACK`. With neither, one room (`general`) for everyone.
- **Screen** (`web/`): `/b/chat`, the rooms list beside the room (phone: the list, then the room), live by Server-Sent
  Events, in Vietnamese or English (the kit's locale). The host passes its kit parts (`ChatKit`), its sign-in path
  (`signInPath`, default `/login`) and any message links it wants drawn as named links (`links`).
- **Other relay clients**: `/b/chat/relay` (forward-auth) and `/api/b/chat/bridge/sign` let a relay-speaking client
  (the Buzz desktop module, a relay-native agent) join with its signing pointed at the bridge.

| File | What |
|---|---|
| `block.json` | manifest: origin, env, settings, services, migrations |
| `src/server.ts` | the `ServerBlock` (`chatBlock()`, also exported as `createChatBlock()` like every base block), its routes and config |
| `src/service.ts`, `src/relay.ts`, `src/nostr.ts` | rooms, rosters, messages, search and bots; the relay client; keys and signing |
| `src/rooms.ts` | categories, the pack format and its checks, the default room |
| `migrations/` | schema `chat` (0004 maps the earlier category ids, see the file) |
| `web/` | the screen; the host lends its kit through props |
| `compose.yaml`, `block.caddy`, `scripts/env.ts` | the relay sidecars, the Caddy routes, the env lines |
| `test/` | the proof (`test/pack.json`: a made-up company's rooms and bots) |

## Install on a host (same stack: Hono + Postgres 16 + React)
1. Copy the `chat/` block from a tagged release. Mount
   `chatBlock({ rooms, bots })` (or set `CHAT_PACK`) and run `migrateBlock` on start. Give `BlockHost` `can()` for
   `chat.read`, `chat.write` and `chat.manage`, and `files` for attachments (without it uploads answer 503).
2. `node chat/scripts/env.ts >> <box env file>` (six CHAT_* lines, new secrets each run; never commit them). Set
   `CHAT_TENANT` first if more than one host shares a relay.
3. Compose: include `chat/compose.yaml`; the api gets `CHAT_IDENTITY_SECRET`, `CHAT_TENANT` and
   `CHAT_RELAY_URL=http://chat-relay:3000`. Caddy imports `chat/block.caddy` inside the host's site.
4. Web: route `/b/chat` to `web/index.tsx` (`ChatBlockPage`), passing the host's kit; let Tailwind scan the block's
   `web/`. The nav badge reads `useBlockUnread("chat")` from `@siso-blocks/host/web`. A host with no web build serves the
   release's built screen instead (`chat/dist`, `mountScreen` in `@siso-blocks/host`; ../README.md "A block's own
   screen, built"). The screen's words are in `web/i18n.ts`, Vietnamese and English: it speaks the kit's language,
   which a host sets with `<html lang>` (the built screen: `lang` in its facts) and a person can change.
5. Up. The api migrates schema `chat` at start; the first person to open chat creates the rooms on the relay.

## Personal rooms, pictures and a message's marks
- `web/markdown.tsx` draws a message's `**bold**`, `- ` / `1. ` lists and `#` headings as bold, lists and bold lines
  (React elements only, never HTML from a message), so an agent's answer reads clean. Test: `test/web/markdown.test.tsx`.
- Personal rooms. `ChatService.postToPerson({ person, bot, text, idempotency_key, ... })` writes to one person in their
  own room with that bot, made on first use (`migrations/0005_person_rooms.sql`: `chat.rooms.person`, the host's user
  id; roles `'{}'`, so no role lets anyone else in; slug `dm-` + a hash, so no id or name shows). `entitled()` lets in
  that person only, not even the chat manager; the relay roster is that person (once they have opened chat) and the bot;
  `postAsBot` refuses a personal room as if it did not exist, so no other bot joins its roster; `roomList` shows such a
  room as open to its person. A use: the reminder of an end-of-day report, in the seller's own chat. Tests:
  `test/person-rooms.test.ts` (on the relay) and `test/person-rooms-check.test.ts` (no relay).
- A screenshot pasted (Ctrl+V / Cmd+V) or dropped into a room's message box is sent as a file, the same way the paperclip
  sends one (`web/paste.ts`, `web/index.tsx` `uploadFile`), and a message's picture is drawn as a thumbnail that opens
  large (`web/File.tsx`). Words pasted are left alone. Test: `test/web/paste.test.ts`.
- A pack room takes the pack's roles at every setup (`src/service.ts` doSetup), only when they differ and never for a
  personal row, so a role added to or dropped from the pack reaches a room that already exists at the next start. A room
  made at run time is not in the pack and is never touched. Test: `test/pack-roles-sync.test.ts`.
- While the chat server restarts the page says so and asks again by itself. Test: `test/web/restart-retry.test.tsx`.

## Tests
`npx vitest run chat/test/` from the release root, with `DATABASE_URL_TEST`. The relay tests start the pinned relay
with Docker (test/global-setup.ts) or use one you name (`CHAT_TEST_RELAY_URL`, `CHAT_TEST_SECRET`, `CHAT_TEST_TENANT`);
with neither they skip and say why, and the rest still runs.

## Backup
Schema `chat` travels in the host's database dump. The messages are in database `buzz`: dump it beside it
(`pg_dump --format=custom -d buzz`). The restore drill is `test/ops.test.ts`.

## Uninstall
`uninstall.sql` (schema `chat` only), then remove the host lines above; `DROP DATABASE buzz` only to delete the messages.

Routes: API.md.
