# Chat block API (`/api/b/chat/*`)

Every route needs the host's session cookie (the host's guard runs first: no session, an expired one or a deactivated
user is 401). Then the capability: `chat.read`, `chat.write` or `chat.manage`, which the host maps from its roles (the
tests: the CEO has all three, every staff role read and write, a bot account none, so 403). A room the person's roles
do not open answers exactly like a room that does not exist (404). Errors are `{"detail": "<Vietnamese>"}`. Agents
use the same routes with the same session rules as a person.

| Method and path | Capability | Body / query | Answer |
|---|---|---|---|
| `GET /rooms` | read | | `{rooms:[{slug,name,about,unread,mentions,open_to,category}]}` (`open_to` null = everyone; `category` general \| store \| team \| automated; `unread` never counts bot notices; `mentions` = unread messages that @name you) |
| `POST /rooms` | manage | `{slug, about?, roles?: string[] \| null, category?}` | 201 the room; 409 exists; 422 bad slug or category |
| `GET /rooms/:slug/messages` | read | `?limit=1..200&before=<next>` | `{messages:[Message] newest first, next: cursor \| null}` |
| `POST /rooms/:slug/messages` | write | `{text, reply_to?: <message id>}` | 201 `Message`; 413 over 20,000 characters; 422 empty |
| `DELETE /rooms/:slug/messages/:id` | write | | own message, or anyone's with manage; else 403 |
| `POST /rooms/:slug/messages/:id/reactions` | write | `{emoji}` (1-8 characters) | 201 `{id}` |
| `DELETE /rooms/:slug/messages/:id/reactions/:emoji` | write | | `{removed: n}` (your own) |
| `POST /rooms/:slug/read` | read | | marks the room read (unread counts) |
| `GET /rooms/:slug/messages/:id/thread` | read | | `{root: Message, replies: [Message] oldest first}` (at most 200 replies); 404 unknown message |
| `GET /mentions` | read | | `{messages:[Message]}`: messages that @name you, across your rooms, newest first (at most 50) |
| `GET /search` | read | `?q=<2-200 chars>&room=<slug>?` | `{messages:[Message] (at most 50, newest first), searched, window: 1000}`: every word of q, case and diacritics ignored, in the newest 1,000 messages of your rooms (or that room) |
| `GET /bots` | read | | `{bots:[{name, display_name, about, rooms, active}]}`: the host's named bots and the rooms (of yours) each posts into |
| `GET /stream` | read | `Last-Event-ID` header or `?since=<unix s>` | Server-Sent Events: `hello`, `live`, `message` (Message), `reaction` `{room,message_id,id,emoji,mine}`, `deleted` `{room,ids}`, `relay` `{state:"down"}`. Ends after `CHAT_STREAM_SECONDS` (45); EventSource reconnects through the session guard and resumes from `Last-Event-ID` (up to 10 min back). |
| `POST /post` | manage | `{room, bot, display_name?, text, idempotency_key?, notice?: boolean}` | 201 `{id, room, bot, duplicate}`; 404 `Không có phòng #x` for a missing room; the same key posts once; `notice: true` = one quiet line (whitespace folded, at most 500 characters), never unread |
| `GET /bridge/identity` | read | | `{pubkey, name, username, can_manage, relay:{path}, rooms:[{slug, relay_id}]}` (never a secret) |
| `GET /bridge/people` | read | | `{people:[{pubkey, name, username, kind: person \| bot, last_seen}]}` |
| `POST /bridge/sign` | write | an event template `{kind, tags, content}` | the signed event, for relay-speaking clients: kinds 22242 (relay AUTH) and 27235 (HTTP auth) for your own key; 9, 7, 5, 40003, 20002 only with an `h` tag of a room you are in; everything else 403 |
| `GET /auth` | read | | 204 + `X-Chat-Pubkey`: Caddy's `forward_auth` target (block.caddy) |
| `GET /health` | (session) | | `{status: ok}` or 503 `relay_down` |

`Message` = `{id, room, author:{pubkey, name, kind: person|bot|system}, text, created_at, ts, reply_to, reactions:[{emoji, count, mine}], mentions: [pubkey], notice: boolean, reply_count}` (`reply_count` is counted on history pages and threads, 0 on live and sent messages). Writing `@username` in `text` mentions that person when they may read the room (and `@bot-name` a bot); the bridge refuses to sign a `notice` or `bot` tag for a person.

## Rooms and bots

A host sets its rooms and bots once, as a pack: `chatBlock({ rooms, bots })` in code, or a JSON file named by
`CHAT_PACK` (`{"rooms": [...], "bots": [...]}`). The block checks it at start and refuses a bad one with where and
what (chat stays off, the host boots). With neither, one room for everyone: `general`. A manager can add rooms later
(`POST /rooms`); a room in the pack is created on the relay when the first person opens chat.

| Room field | |
|---|---|
| `slug` | `a-z`, `0-9`, dashes, 1-40; the address (`?room=<slug>`) and the id bots post to |
| `name`, `about` | what the list shows (`name` defaults to the slug) |
| `roles` | `null` = everyone with `chat.read`; else the host role names that may read and write it |
| `sort` | whole number, the order in the list |
| `category` | `general` (default), `store` (one per store or sales channel), `team` (one per team), `automated` (where bots post); the screen's labels follow its language |

| Bot field | |
|---|---|
| `name` | `a-z`, `0-9`, dashes, 2-32 |
| `display_name`, `about` | how its posts read |
| `rooms` | the rooms it posts into (what `GET /bots` and the screen show; postAsBot checks the room exists, not this list) |

Example (`test/pack.json`, a made-up company; the tests run on it):

```json
{
  "rooms": [
    { "slug": "general", "name": "general", "about": "Company-wide news and talk", "roles": null, "sort": 10, "category": "general" },
    { "slug": "stock", "name": "stock", "about": "Stock, deliveries, suppliers", "roles": ["CEO", "SUPPORT", "SALES", "PRODUCT"], "sort": 30, "category": "general" },
    { "slug": "store-web", "name": "website", "about": "Website: online orders, questions, offers", "roles": ["CEO", "SALES", "MARKETING"], "sort": 150, "category": "store" },
    { "slug": "team-product", "name": "team-product", "about": "Product team: SKUs, suppliers, buying", "roles": ["CEO", "PRODUCT"], "sort": 230, "category": "team" },
    { "slug": "alerts", "name": "alerts", "about": "Automatic alerts: low stock, failed syncs, broken jobs", "roles": null, "sort": 320, "category": "automated" }
  ],
  "bots": [
    { "name": "stock-bot", "display_name": "Stock bot", "about": "Running low, deliveries in, stock mismatches", "rooms": ["stock", "alerts", "team-product"] }
  ]
}
```

## In process (a job runner, an outbox)

```ts
import { chatBlock } from "@siso-blocks/chat";
const chat = chatBlock({ rooms, bots }); // the instance the host mounted
await chat.service()!.postAsBot(
  { room: "alerts", bot: "stock-bot", display_name: "Stock bot", text: "SKU A123 còn 2", idempotency_key: "stock:A123:2026-11-07" },
  "job-runner",
);
```

Same rules as `POST /post`: a missing room throws `ChatError(404)`, the same idempotency key posts once (use the outbox
row's key so a retried send never posts twice), bot names are `a-z0-9-` (2-32).

## Examples

```bash
curl -b cookies -H 'content-type: application/json' -d '{"text":"Đơn DH-42 đã giao ✅"}' $BASE/api/b/chat/rooms/general/messages
curl -b cookies -H 'content-type: application/json' \
  -d '{"room":"alerts","bot":"stock-bot","display_name":"Stock bot","text":"SKU A123 còn 2","idempotency_key":"stock-a123"}' $BASE/api/b/chat/post
```
