-- Sheets 0.4: an ERP copy made before its lists had doors fails closed. A table with no access row is open to every
-- role (store.ts visibleSql), so a copy made before the per-list doors handed every staff role every price tier and
-- every supplier contact until the CEO's refresh wrote the doors, and a refresh that failed left it open. Every ERP
-- list with no access row now gets one row for the CEO alone; the CEO's next refresh (Làm mới từ ERP) writes each
-- list's own door in its place. A refresh that fails rolls back to this row, so the list stays closed.
INSERT INTO sheets.sheet_role_access (workspace_id, sheet_id, role)
SELECT e.workspace_id, e.sheet_id, 'CEO'
FROM sheets.erp_sync e
WHERE EXISTS (SELECT 1 FROM sheets.sheet s WHERE s.workspace_id = e.workspace_id AND s.id = e.sheet_id)
  AND NOT EXISTS (SELECT 1 FROM sheets.sheet_role_access a WHERE a.workspace_id = e.workspace_id AND a.sheet_id = e.sheet_id)
ON CONFLICT DO NOTHING;

-- The doors (`erp:<kind>`) are worked out per request from the CEO's screen matrix: they are never a person's stored
-- role, so the access dialog never offers them. Drop any a person row picked up before this.
UPDATE sheets.sheet_person
SET roles = ARRAY(SELECT r FROM unnest(roles) AS r WHERE r NOT LIKE 'erp:%')
WHERE EXISTS (SELECT 1 FROM unnest(roles) AS r WHERE r LIKE 'erp:%');
