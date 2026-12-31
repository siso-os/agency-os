-- How far each machine's token ledger had read when its waste hours came in (forward-only). One row per committed
-- token-ledger-hours import: the file's `from` and `to`, the instants the ledger read between. waste_hour keeps whole
-- hours only, so without this the month's range ended at the top of the next hour (18:00 held, "19:00" shown at 18:14)
-- while the ledger had read only to 18:08. The page's range now ends where the ledger's reading ends (store.month).

CREATE TABLE waste_read (
  source text NOT NULL,
  machine text NOT NULL CHECK (length(machine) BETWEEN 1 AND 120),
  read_from timestamptz NOT NULL,
  read_to timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source, machine, read_from, read_to),
  CHECK (read_to >= read_from)
);
CREATE INDEX waste_read_to ON waste_read (read_to);
