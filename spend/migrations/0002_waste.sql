-- Waste hours: where plan tokens were wasted, per UTC hour, usage key and who caused it (forward-only).
-- One row per (source, machine, hour, client, key, kind, who). `kind` says what `who` is: an owner thread, what
-- started a run that has no owner thread, or a partner house's one total (key and who blank, no waste split).
-- Money is millionths of a US dollar at list price (the ledger's own precision), so sums are exact to the cent.
-- An import replaces a machine's hours that its file covers whole (store.importWaste); nothing else writes here.

CREATE TABLE waste_hour (
  id bigserial PRIMARY KEY,
  client text NOT NULL DEFAULT '',
  source text NOT NULL,
  machine text NOT NULL CHECK (length(machine) BETWEEN 1 AND 120),
  hour timestamptz NOT NULL CHECK (extract(epoch FROM hour)::bigint % 3600 = 0),
  key text NOT NULL DEFAULT '' CHECK (length(key) <= 200),
  kind text NOT NULL CHECK (kind IN ('thread', 'run', 'house')),
  who text NOT NULL DEFAULT '' CHECK (length(who) <= 300),
  calls integer NOT NULL DEFAULT 0 CHECK (calls >= 0),
  value_micro bigint NOT NULL CHECK (value_micro >= 0),
  big_micro bigint NOT NULL DEFAULT 0 CHECK (big_micro >= 0),
  cold_micro bigint NOT NULL DEFAULT 0 CHECK (cold_micro >= 0),
  fetch_micro bigint NOT NULL DEFAULT 0 CHECK (fetch_micro >= 0),
  opsub_micro bigint NOT NULL DEFAULT 0 CHECK (opsub_micro >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, machine, hour, client, key, kind, who),
  CHECK (kind <> 'house' OR (key = '' AND who = '' AND big_micro + cold_micro + fetch_micro + opsub_micro = 0))
);
CREATE INDEX waste_hour_hour ON waste_hour (hour);
