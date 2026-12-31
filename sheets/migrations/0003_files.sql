-- Sheets: uploaded files for attachment fields. Bytes live in the host's private S3 store (MinIO on the box); this is
-- the immutable reservation per upload (the same shape as chat.attachments; see PROVENANCE.md). scope = the table id
-- the file was uploaded into; a cell
-- stores { url: /api/b/sheets/files/<id>, name }.
CREATE TABLE sheets.files (
  id uuid PRIMARY KEY,
  scope text NOT NULL CHECK (length(scope) BETWEEN 1 AND 200),
  file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 255),
  content_type text NOT NULL CHECK (length(content_type) BETWEEN 3 AND 200),
  byte_size bigint NOT NULL CHECK (byte_size > 0),
  storage_key text NOT NULL UNIQUE CHECK (storage_key ~ '^files/sheets/[0-9a-f-]{36}$'),
  storage_origin text NOT NULL,
  storage_bucket text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready')),
  created_by text NOT NULL,
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (created_by, idempotency_key)
);
CREATE INDEX sheets_files_scope ON sheets.files (scope, created_at);
