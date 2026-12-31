-- Plan limits: each seat's own plan as Claude's usage endpoint last reported it to that seat (forward-only).
-- One row per seat: the 5-hour window, the week and the week's Fable share, each a % used (null when the plan
-- reported none) and when it resets, plus when it was read and on which machine. The seat-limits script reads them on
-- the seat's machine; the spend feed imports its file (store.importLimits), and a row is only ever replaced by a
-- newer read, so an old file arriving late never makes a seat look less used than it is. Nothing else writes here.

CREATE TABLE seat_limit (
  seat text PRIMARY KEY CHECK (seat ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$'),
  machine text NOT NULL CHECK (length(machine) BETWEEN 1 AND 120),
  plan text NOT NULL DEFAULT '' CHECK (length(plan) <= 60),
  five_hour_pct numeric(5,1) CHECK (five_hour_pct BETWEEN 0 AND 1000),
  five_hour_resets_at timestamptz,
  seven_day_pct numeric(5,1) CHECK (seven_day_pct BETWEEN 0 AND 1000),
  seven_day_resets_at timestamptz,
  fable_pct numeric(5,1) CHECK (fable_pct BETWEEN 0 AND 1000),
  fable_resets_at timestamptz,
  read_at timestamptz NOT NULL,
  error text NOT NULL DEFAULT '' CHECK (length(error) <= 200),
  error_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
