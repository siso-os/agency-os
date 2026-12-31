-- Every currency column records its currency, so a later default never relabels stored money (forward-only).
-- A column made before this may say nothing: it takes the code most of its stored values carry, else VND, the default
-- every such value was written with.
UPDATE sheets.sheet_column c SET config = c.config || jsonb_build_object('currencyCode', COALESCE((
    SELECT r.values -> c.key ->> 'currencyCode' FROM sheets.sheet_row r
     WHERE r.workspace_id = c.workspace_id AND r.sheet_id = c.sheet_id AND r.values -> c.key ->> 'currencyCode' ~ '^[A-Z]{3}$'
     GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1
  ), 'VND'))
 WHERE c.type = 'currency' AND NOT (c.config ? 'currencyCode');

-- The ERP base remembers its currency too, so a money column deleted and brought back by a refresh keeps it. NULL when
-- the base holds no money column to read it from.
ALTER TABLE sheets.erp_sync ADD COLUMN IF NOT EXISTS currency text CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$');
UPDATE sheets.erp_sync e SET currency = (
  SELECT c.config ->> 'currencyCode' FROM sheets.erp_sync x
    JOIN sheets.sheet_column c ON c.workspace_id = x.workspace_id AND c.sheet_id = x.sheet_id
   WHERE x.workspace_id = e.workspace_id AND x.base_id = e.base_id AND c.type = 'currency' AND c.config ->> 'currencyCode' ~ '^[A-Z]{3}$'
   ORDER BY (c.sheet_id = e.sheet_id) DESC, c.position LIMIT 1
)
 WHERE e.currency IS NULL;
