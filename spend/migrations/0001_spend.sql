-- The spend block's ledger, in its own schema (migrateBlock runs this with search_path spend). Forward-only.
-- Three objects: a commitment (a plan or subscription, with its renewal date), a charge (money out) and a usage day
-- (tokens and their list-price value per key and model); then the FX rates it used and an audit of every write.
-- Money is whole minor units of its own currency (bigint), as in the kernel's contract. Every row names its client
-- (blank = none) and where it came from: (source, source_id) is unique per object, so an import is idempotent.

CREATE TABLE commitment (
  id bigserial PRIMARY KEY,
  client text NOT NULL DEFAULT '',
  source text NOT NULL,
  source_id text NOT NULL,
  note text NOT NULL DEFAULT '',
  vendor text NOT NULL CHECK (length(vendor) BETWEEN 1 AND 120),
  item text NOT NULL CHECK (length(item) BETWEEN 1 AND 200),
  kind text NOT NULL DEFAULT 'plan' CHECK (kind IN ('plan', 'api', 'software', 'compute', 'other')),
  period text NOT NULL CHECK (period IN ('month', 'year')),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  started_on date NOT NULL,
  -- any one renewal date: the schedule is its day of the month (period month) or its day of the year (period year)
  anchor_on date NOT NULL,
  state text NOT NULL CHECK (state IN ('trial', 'active', 'cancelling', 'ended')),
  ended_on date,
  -- the usage key (a token-ledger login) whose plan tokens this seat pays for, so its drawer can say what they were worth
  usage_key text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_id),
  CHECK (state <> 'ended' OR ended_on IS NOT NULL),
  CHECK (state <> 'cancelling' OR ended_on IS NOT NULL),
  CHECK (ended_on IS NULL OR ended_on >= started_on)
);

CREATE TABLE charge (
  id bigserial PRIMARY KEY,
  client text NOT NULL DEFAULT '',
  source text NOT NULL,
  source_id text NOT NULL,
  note text NOT NULL DEFAULT '',
  charged_on date NOT NULL,
  vendor text NOT NULL CHECK (length(vendor) BETWEEN 1 AND 120),
  item text NOT NULL CHECK (length(item) BETWEEN 1 AND 200),
  kind text NOT NULL CHECK (kind IN ('plan', 'api', 'software', 'compute', 'other')),
  amount_minor bigint NOT NULL,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  -- the amount in pence, and the rate that made it; all null until a rate is known ("no rate yet")
  gbp_minor bigint,
  fx_rate numeric CHECK (fx_rate > 0),
  fx_date date,
  fx_source text,
  commitment_id bigint REFERENCES commitment(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_id),
  CHECK ((gbp_minor IS NULL) = (fx_rate IS NULL))
);
CREATE INDEX charge_charged_on ON charge (charged_on);
CREATE INDEX charge_commitment ON charge (commitment_id);

CREATE TABLE usage_day (
  id bigserial PRIMARY KEY,
  client text NOT NULL DEFAULT '',
  source text NOT NULL,
  source_id text NOT NULL,
  note text NOT NULL DEFAULT '',
  day date NOT NULL,
  key text NOT NULL CHECK (length(key) BETWEEN 1 AND 200),
  provider text NOT NULL CHECK (length(provider) BETWEEN 1 AND 80),
  model text NOT NULL CHECK (length(model) BETWEEN 1 AND 200),
  tokens_in bigint NOT NULL DEFAULT 0 CHECK (tokens_in >= 0),
  tokens_out bigint NOT NULL DEFAULT 0 CHECK (tokens_out >= 0),
  tokens_cache_read bigint NOT NULL DEFAULT 0 CHECK (tokens_cache_read >= 0),
  tokens_cache_write bigint NOT NULL DEFAULT 0 CHECK (tokens_cache_write >= 0),
  requests integer NOT NULL DEFAULT 0 CHECK (requests >= 0),
  value_minor bigint NOT NULL CHECK (value_minor >= 0),
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  -- true: real API money (a gateway's cost); false: plan-seat tokens, worth this at list price, never spent
  billed boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_id)
);
CREATE INDEX usage_day_day ON usage_day (day);

CREATE TABLE fx_rate (
  day date NOT NULL,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  gbp_per_unit numeric NOT NULL CHECK (gbp_per_unit > 0),
  -- the day the source published this rate (a weekend asks for Friday's)
  published_on date NOT NULL,
  source text NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, currency)
);

CREATE TABLE audit (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor_id text,
  actor text NOT NULL,
  action text NOT NULL,
  object text NOT NULL,
  object_id text,
  before jsonb,
  after jsonb
);
CREATE INDEX audit_at ON audit (at);
