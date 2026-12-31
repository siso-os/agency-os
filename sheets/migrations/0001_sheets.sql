-- The sheets block's tables, in its own schema `sheets` (migrateBlock sets search_path). A workspace and a person are
-- the host's strings; role limits name the host's roles; idempotency receipts, an audit log, the people the block has
-- seen and the change journal (undo, live updates) are the block's own. Where it came from: PROVENANCE.md.

CREATE TABLE sheet_base (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id text NOT NULL CHECK (length(workspace_id) BETWEEN 1 AND 64),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  color text NOT NULL DEFAULT 'pink' CHECK (color ~ '^[a-z]{3,16}$'),
  initials text NOT NULL DEFAULT '' CHECK (length(btrim(initials)) <= 3),
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, id)
);

CREATE TABLE sheet_base_person (
  workspace_id text NOT NULL,
  profile_id text NOT NULL,
  base_id uuid NOT NULL,
  starred boolean NOT NULL DEFAULT false,
  last_opened_at timestamptz,
  PRIMARY KEY (workspace_id, profile_id, base_id),
  FOREIGN KEY (workspace_id, base_id) REFERENCES sheet_base(workspace_id, id) ON DELETE CASCADE
);

CREATE TABLE sheet (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id text NOT NULL,
  base_id uuid NOT NULL,
  table_key text NOT NULL CHECK (table_key ~ '^[A-Za-z][A-Za-z0-9]{0,63}$'),
  name_singular text NOT NULL CHECK (name_singular ~ '^[A-Za-z][A-Za-z0-9]{0,63}$'),
  name_plural text NOT NULL CHECK (name_plural ~ '^[A-Za-z][A-Za-z0-9]{0,63}$'),
  label_singular text NOT NULL CHECK (length(btrim(label_singular)) BETWEEN 1 AND 120),
  label_plural text NOT NULL CHECK (length(btrim(label_plural)) BETWEEN 1 AND 120),
  icon text NOT NULL DEFAULT 'IconTable' CHECK (length(btrim(icon)) BETWEEN 1 AND 64),
  owner_scope text NOT NULL DEFAULT 'workspace' CHECK (owner_scope IN ('workspace', 'profile')),
  owner_profile_id text,
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  description text CHECK (description IS NULL OR length(description) <= 2000),
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, table_key),
  UNIQUE (workspace_id, id),
  FOREIGN KEY (workspace_id, base_id) REFERENCES sheet_base(workspace_id, id) ON DELETE CASCADE,
  CHECK ((owner_scope = 'workspace' AND owner_profile_id IS NULL) OR (owner_scope = 'profile' AND owner_profile_id IS NOT NULL))
);
CREATE INDEX sheet_base_idx ON sheet(workspace_id, base_id, position, id);

CREATE TABLE sheet_column (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id text NOT NULL,
  sheet_id uuid NOT NULL,
  key text NOT NULL CHECK (key ~ '^[A-Za-z][A-Za-z0-9]{0,63}$' AND key NOT IN ('id', 'version')),
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 120),
  type text NOT NULL CHECK (type IN (
    'text', 'longText', 'number', 'currency', 'percent', 'duration', 'rating', 'date', 'dateTime',
    'boolean', 'select', 'multiSelect', 'links', 'email', 'phone', 'barcode', 'attachment', 'user',
    'recordLink', 'lookup', 'rollup', 'count', 'formula', 'createdTime', 'lastModifiedTime',
    'createdBy', 'lastModifiedBy', 'autonumber', 'button', 'erpRecord'
  )),
  position integer NOT NULL CHECK (position >= 0),
  is_label boolean NOT NULL DEFAULT false,
  is_system boolean NOT NULL DEFAULT false,
  editable boolean NOT NULL DEFAULT true,
  options jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(options) = 'array'),
  description text CHECK (description IS NULL OR length(description) <= 2000),
  config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, sheet_id, key),
  UNIQUE (workspace_id, sheet_id, position),
  FOREIGN KEY (workspace_id, sheet_id) REFERENCES sheet(workspace_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX sheet_column_label_idx ON sheet_column(workspace_id, sheet_id) WHERE is_label;

CREATE TABLE sheet_row (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id text NOT NULL,
  sheet_id uuid NOT NULL,
  values jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(values) = 'object'),
  version integer NOT NULL DEFAULT 1 CHECK (version BETWEEN 1 AND 2147483647),
  autonumber integer CHECK (autonumber IS NULL OR autonumber > 0),
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, sheet_id) REFERENCES sheet(workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX sheet_row_page_idx ON sheet_row(workspace_id, sheet_id, created_at, id);
CREATE UNIQUE INDEX sheet_row_autonumber_idx ON sheet_row(workspace_id, sheet_id, autonumber) WHERE autonumber IS NOT NULL;

-- Several named, shared views per table (sort, hidden fields, filters, group by).
CREATE TABLE sheet_view (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id text NOT NULL,
  sheet_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  position integer NOT NULL DEFAULT 0 CHECK (position >= 0),
  state jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(state) = 'object'),
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, id),
  FOREIGN KEY (workspace_id, sheet_id) REFERENCES sheet(workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX sheet_view_sheet_idx ON sheet_view(workspace_id, sheet_id, position, created_at, id);

-- One person's own fallback view of one table (0121): never changes the table for anyone else.
CREATE TABLE sheet_view_states (
  workspace_id text NOT NULL,
  profile_id text NOT NULL,
  table_id uuid NOT NULL,
  state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, profile_id, table_id),
  FOREIGN KEY (workspace_id, table_id) REFERENCES sheet(workspace_id, id) ON DELETE CASCADE
);

-- A table may be limited to some of the host's roles; with no rows every role with sheets.read sees it.
CREATE TABLE sheet_role_access (
  workspace_id text NOT NULL,
  sheet_id uuid NOT NULL,
  role text NOT NULL CHECK (length(btrim(role)) BETWEEN 1 AND 120),
  PRIMARY KEY (workspace_id, sheet_id, role),
  FOREIGN KEY (workspace_id, sheet_id) REFERENCES sheet(workspace_id, id) ON DELETE CASCADE
);

-- The people this block has seen (the host owns them; the block keeps a name and roles for User fields and access).
CREATE TABLE sheet_person (
  workspace_id text NOT NULL,
  id text NOT NULL CHECK (id ~ '^[A-Za-z0-9_.:@-]{1,64}$'),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
  roles text[] NOT NULL DEFAULT '{}',
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
);

-- A repeated request (same Idempotency-Key) answers what it answered before.
CREATE TABLE idempotency_receipts (
  workspace_id text NOT NULL,
  actor_profile_id text NOT NULL,
  command text NOT NULL,
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 200),
  request_hash text NOT NULL,
  response_status integer,
  response_body jsonb,
  resource_id text,
  completed_at timestamptz,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, actor_profile_id, command, idempotency_key)
);
CREATE INDEX idempotency_receipts_expiry ON idempotency_receipts(expires_at);

CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id text NOT NULL,
  actor_profile_id text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  request_id text,
  after_redacted jsonb NOT NULL DEFAULT '{}'::jsonb,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_at ON audit_log(workspace_id, at DESC);

-- Every row change, in the transaction that made it: what undo puts back, and the stream two people watch.
CREATE TABLE sheet_change (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id text NOT NULL,
  sheet_id uuid NOT NULL,
  person_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('create', 'update', 'delete')),
  record_id uuid NOT NULL,
  before jsonb,
  after jsonb,
  version_after integer,
  batch uuid NOT NULL,
  undo_of bigint REFERENCES sheet_change(id) ON DELETE SET NULL,
  undone_at timestamptz,
  at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id, sheet_id) REFERENCES sheet(workspace_id, id) ON DELETE CASCADE
);
CREATE INDEX sheet_change_person_idx ON sheet_change(workspace_id, sheet_id, person_id, id DESC);
CREATE INDEX sheet_change_batch_idx ON sheet_change(workspace_id, sheet_id, batch);
