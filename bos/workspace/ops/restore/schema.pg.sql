-- origin: siso build. Agency OS workspace tables on PostgreSQL 16+.
-- Apply this file, then schema('postgres') of packages/foundation.js, in the target schema.
-- Mirrors packages/siso-blocks/bos/workspace/src/server/{sql,steps,chain}.ts and packages/do-once/once-sqlite.ts.

CREATE TABLE IF NOT EXISTS items (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);

CREATE TABLE IF NOT EXISTS log (
  n BIGINT PRIMARY KEY,
  id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  item TEXT NOT NULL,
  who TEXT NOT NULL,
  at BIGINT NOT NULL,
  was TEXT,
  now TEXT,
  salt TEXT,
  seal TEXT,
  hash TEXT
);
CREATE INDEX IF NOT EXISTS log_item ON log (kind, item, n);
CREATE INDEX IF NOT EXISTS log_at ON log (at, n);

CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  who TEXT NOT NULL,
  at BIGINT NOT NULL,
  bytes BYTEA NOT NULL
);

CREATE TABLE IF NOT EXISTS pieces (
  id TEXT NOT NULL,
  n INTEGER NOT NULL,
  bytes BYTEA NOT NULL,
  PRIMARY KEY (id, n)
);

CREATE TABLE IF NOT EXISTS secrets (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS about (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS job (
  id TEXT PRIMARY KEY,
  lease BIGINT NOT NULL DEFAULT 0,
  holder TEXT,
  value TEXT
);

CREATE TABLE IF NOT EXISTS ran (
  n BIGSERIAL PRIMARY KEY,
  job TEXT NOT NULL,
  at BIGINT NOT NULL,
  since BIGINT NOT NULL,
  took BIGINT NOT NULL,
  ok INTEGER NOT NULL,
  did INTEGER NOT NULL,
  many INTEGER NOT NULL,
  why TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ran_job ON ran (job, n);

CREATE TABLE IF NOT EXISTS out (
  id TEXT PRIMARY KEY,
  once TEXT NOT NULL UNIQUE,
  way TEXT NOT NULL,
  dest TEXT NOT NULL,
  kind TEXT NOT NULL,
  about TEXT NOT NULL,
  body TEXT NOT NULL,
  by TEXT NOT NULL,
  alone INTEGER NOT NULL,
  at BIGINT NOT NULL,
  until BIGINT NOT NULL,
  state TEXT NOT NULL,
  next BIGINT,
  lease BIGINT NOT NULL DEFAULT 0,
  holder TEXT,
  called BIGINT,
  doubt BIGINT,
  tries INTEGER NOT NULL DEFAULT 0,
  ended BIGINT,
  ref TEXT,
  why TEXT
);
CREATE INDEX IF NOT EXISTS out_next ON out (state, next);

CREATE TABLE IF NOT EXISTS out_to (
  way TEXT NOT NULL,
  dest TEXT NOT NULL,
  key TEXT NOT NULL UNIQUE,
  stop BIGINT,
  at BIGINT NOT NULL,
  PRIMARY KEY (way, dest)
);

CREATE TABLE IF NOT EXISTS out_rules (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS once (
  key TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 255),
  fingerprint TEXT NOT NULL,
  claim TEXT NOT NULL,
  held_until BIGINT NOT NULL,
  answer TEXT
);

-- Hash-chain immutability triggers (PostgreSQL equivalents of chain.ts FIXED).
CREATE OR REPLACE FUNCTION bos_log_tied() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.hash IS NULL THEN
    RAISE EXCEPTION 'This business was opened by a newer version. Update this one to go on.';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION bos_log_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.hash IS NOT NULL AND (
    NEW.hash IS DISTINCT FROM OLD.hash OR
    NEW.seal IS DISTINCT FROM OLD.seal OR
    NEW.n <> OLD.n OR
    NEW.kind <> OLD.kind OR
    NEW.at <> OLD.at OR
    NEW.salt IS NOT DISTINCT FROM OLD.salt
  ) THEN
    RAISE EXCEPTION 'What happened is not edited.';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION bos_log_stays() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'What happened is not taken out.';
END $$;

DROP TRIGGER IF EXISTS log_tied ON log;
CREATE TRIGGER log_tied BEFORE INSERT ON log FOR EACH ROW EXECUTE FUNCTION bos_log_tied();

DROP TRIGGER IF EXISTS log_fixed ON log;
CREATE TRIGGER log_fixed BEFORE UPDATE ON log FOR EACH ROW EXECUTE FUNCTION bos_log_fixed();

DROP TRIGGER IF EXISTS log_stays ON log;
CREATE TRIGGER log_stays BEFORE DELETE ON log FOR EACH ROW EXECUTE FUNCTION bos_log_stays();
