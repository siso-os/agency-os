-- The chat block's own tables, in schema "chat" (migrateBlock). Messages are NOT here: they live in the Buzz relay's
-- own database ("buzz"), which the relay migrates itself. These tables are the bridge's map between the host's people
-- and roles and the relay's keys and rooms.

-- A room: our slug and display name, the relay's channel id once created, and who may be in it.
-- roles NULL = everyone with chat.read; otherwise any one of these host roles.
CREATE TABLE chat.rooms (
  slug        text PRIMARY KEY CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  name        text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  about       text NOT NULL DEFAULT '',
  roles       text[],
  relay_id    uuid UNIQUE,
  sort        integer NOT NULL DEFAULT 100,
  created_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);

-- Everyone who has opened chat: their host id, derived pubkey, name and roles as last seen, and whether the relay
-- admitted them. The people list is read from here (the host contract has no directory).
CREATE TABLE chat.members (
  user_id         text PRIMARY KEY,
  pubkey          text NOT NULL UNIQUE CHECK (pubkey ~ '^[0-9a-f]{64}$'),
  username        text NOT NULL,
  name            text NOT NULL,
  roles           text[] NOT NULL DEFAULT '{}',
  relay_member_at timestamptz,
  first_seen      timestamptz NOT NULL DEFAULT now(),
  last_seen       timestamptz NOT NULL DEFAULT now()
);

-- Named bots that post into rooms (the job runner, the outbox, agents): one derived key each.
CREATE TABLE chat.bots (
  name            text PRIMARY KEY CHECK (name ~ '^[a-z0-9][a-z0-9-]{1,31}$'),
  display_name    text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 80),
  pubkey          text NOT NULL UNIQUE CHECK (pubkey ~ '^[0-9a-f]{64}$'),
  relay_member_at timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- What we have told the relay about room rosters (so a request does not resend 9000/9001 every time).
CREATE TABLE chat.room_members (
  room_slug text NOT NULL REFERENCES chat.rooms(slug),
  pubkey    text NOT NULL,
  added_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_slug, pubkey)
);

-- Per person, per room: read up to here (unread counts).
CREATE TABLE chat.reads (
  user_id    text NOT NULL,
  room_slug  text NOT NULL REFERENCES chat.rooms(slug),
  read_until timestamptz NOT NULL,
  PRIMARY KEY (user_id, room_slug)
);

-- Bot posts: one row per post, so a retried outbox send with the same key posts once.
CREATE TABLE chat.bot_posts (
  idempotency_key text PRIMARY KEY CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  bot_name        text NOT NULL REFERENCES chat.bots(name),
  room_slug       text NOT NULL REFERENCES chat.rooms(slug),
  event_id        text NOT NULL,
  posted_by       text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
