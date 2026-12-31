-- The paperclip block's own table, in schema "paperclip" (migrateBlock): every question someone asked an agent from a
-- chat room (chat-ask.ts), counted against the person who asked, whichever agent answered. No token and no question
-- text: who asked, which agent, where, and what the run used (from the task's cost summary in Paperclip).
CREATE TABLE paperclip.asks (
  issue_id            text PRIMARY KEY,
  identifier          text,
  login               text NOT NULL,
  agent_id            text NOT NULL,
  agent               text NOT NULL,
  room                text NOT NULL,
  message_id          text NOT NULL,
  asked_at            timestamptz NOT NULL DEFAULT now(),
  answered_at         timestamptz,
  status              text NOT NULL DEFAULT 'asked' CHECK (status IN ('asked', 'answered', 'failed', 'late')),
  input_tokens        bigint NOT NULL DEFAULT 0,
  cached_input_tokens bigint NOT NULL DEFAULT 0,
  output_tokens       bigint NOT NULL DEFAULT 0,
  -- List price in US cents (fractions kept): what the run was worth, never money spent on a plan seat.
  worth_cents         numeric(14, 4) NOT NULL DEFAULT 0
);
CREATE INDEX asks_asked_at ON paperclip.asks (asked_at);
