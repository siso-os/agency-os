-- A tool that keeps its own accounts (Umami, src/umami.ts) gets its session from the start step, one per gate session:
-- the team role it was made with and a hash of the tool's own token (never the token). The gate lets a request through
-- to that tool only while the person's host roles still give that role, and only with that token or none, so a role
-- change or a lock in the OS, another person's token or an older one carries no rights past the gate. `lang` is the
-- language the tool was opened in (the host page's), kept for the next start that does not say. Gone with its gate
-- session.
CREATE TABLE tool_sessions (
  gate_hash text PRIMARY KEY REFERENCES gate_sessions(token_hash) ON DELETE CASCADE,
  app text NOT NULL,
  user_id text NOT NULL,
  role text NOT NULL,
  tool_token_hash text NOT NULL,
  lang text NOT NULL,
  made_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tool_sessions_person ON tool_sessions (app, user_id, made_at);
