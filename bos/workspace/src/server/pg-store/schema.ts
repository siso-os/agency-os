// Never edit a released prefix. Hash the exact SQL string, including line endings.
const scope = 'tenant_id text NOT NULL, scope text NOT NULL'
const tables = `
CREATE TABLE agency_os.writer_control (
  singleton integer PRIMARY KEY CHECK (singleton = 1),
  writer_epoch bigint NOT NULL CHECK (writer_epoch > 0), active_release text NOT NULL,
  opened integer NOT NULL CHECK (opened IN (0, 1))
);
CREATE TABLE agency_os.collections (
  ${scope}, kind text NOT NULL, history_generation text NOT NULL,
  revision bigint NOT NULL CHECK (revision > 0), total bigint NOT NULL CHECK (total >= 0),
  PRIMARY KEY (tenant_id, kind, scope)
);
CREATE TABLE agency_os.items (
  ${scope}, kind text NOT NULL, id text COLLATE "C" NOT NULL, sort_key text COLLATE "C" NOT NULL,
  value text NOT NULL, amount_vnd text,
  PRIMARY KEY (tenant_id, kind, scope, id)
);
CREATE TABLE agency_os.audit_heads (
  ${scope}, n bigint NOT NULL, hash text NOT NULL, PRIMARY KEY (tenant_id, scope)
);
CREATE TABLE agency_os.audit_log (
  ${scope}, n bigint NOT NULL CHECK (n > 0), operation_id text NOT NULL, kind text NOT NULL,
  item text NOT NULL, who text NOT NULL, at bigint NOT NULL, was text, now text,
  salt text NOT NULL, seal text NOT NULL, hash text NOT NULL,
  PRIMARY KEY (tenant_id, scope, n), UNIQUE (tenant_id, scope, operation_id)
);
CREATE TABLE agency_os.approvals (
  ${scope}, id text NOT NULL, revision bigint NOT NULL, consumed integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, scope, id)
);
CREATE TABLE agency_os.jobs (
  ${scope}, id text NOT NULL, writer_epoch bigint NOT NULL, lease_token text NOT NULL, expires_at bigint NOT NULL,
  completed integer NOT NULL DEFAULT 0, PRIMARY KEY (tenant_id, scope, id)
);
CREATE TABLE agency_os.effects (
  ${scope}, id text NOT NULL, digest text NOT NULL, result text, PRIMARY KEY (tenant_id, scope, id)
);
CREATE TABLE agency_os.pieces (
  ${scope}, file_id text NOT NULL, n integer NOT NULL CHECK (n >= 0), type text NOT NULL, bytes bytea NOT NULL,
  PRIMARY KEY (tenant_id, scope, file_id, n)
);
CREATE TABLE agency_os.checkpoints (
  ${scope}, name text NOT NULL, value text NOT NULL, PRIMARY KEY (tenant_id, scope, name)
);`

export const migrations = [
  { filename: '0001_store.sql', sql: tables },
  { filename: '0002_paging.sql', sql: 'CREATE INDEX items_page ON agency_os.items (tenant_id, kind, scope, sort_key, id);' },
] as const

// Only the installer can open or close writers. FOR SHARE needs UPDATE on at least one
// column. The singleton key is constrained to 1 and confers no control over admission.
export const grants = `
REVOKE ALL ON SCHEMA agency_os FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA agency_os FROM PUBLIC;
GRANT USAGE ON SCHEMA agency_os TO agency_os_runtime;
GRANT SELECT, UPDATE(singleton) ON agency_os.writer_control TO agency_os_runtime;
GRANT SELECT, INSERT, UPDATE ON agency_os.collections, agency_os.audit_heads, agency_os.approvals,
  agency_os.jobs, agency_os.effects, agency_os.checkpoints TO agency_os_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON agency_os.items, agency_os.pieces TO agency_os_runtime;
GRANT SELECT, INSERT, UPDATE(operation_id, item, who, was, now, salt) ON agency_os.audit_log TO agency_os_runtime;`
