-- Files in rooms. Bytes live in the host's private S3 store (MinIO on the box); this table is the immutable
-- reservation per upload (scope = room slug, uploader = host user id, no thumbnails). Read only when status = 'ready'.
CREATE TABLE chat.attachments (
  id uuid PRIMARY KEY,
  scope text NOT NULL REFERENCES chat.rooms(slug),
  file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 255),
  content_type text NOT NULL CHECK (length(content_type) BETWEEN 3 AND 200),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  storage_key text NOT NULL UNIQUE CHECK (storage_key ~ '^files/chat/[0-9a-f-]{36}$'),
  storage_origin text NOT NULL,
  storage_bucket text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready')),
  created_by text NOT NULL,
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (created_by, idempotency_key)
);
CREATE INDEX chat_attachments_scope ON chat.attachments (scope, created_at);
