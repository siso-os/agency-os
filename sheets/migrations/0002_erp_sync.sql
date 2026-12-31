-- Sheets 0.2.0: the ERP base. Which of the block's own tables holds which host list (the erp.kinds setting, read
-- through the host modules' exports via BlockHost.datasets), and which column holds which host field,
-- so a refresh updates those columns in place and leaves anything people added beside them.
CREATE TABLE sheets.erp_sync (
  workspace_id text NOT NULL,
  kind         text NOT NULL CHECK (kind ~ '^[a-z][a-z0-9_]{0,31}$'),
  base_id      uuid NOT NULL,
  sheet_id     uuid NOT NULL,
  columns      jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(columns) = 'object'),
  synced_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, kind)
);
