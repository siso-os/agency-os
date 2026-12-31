-- Align docs OIDC tables with the shared provider in @siso-blocks/host (matching sso's shape).
-- Forward-only and safe while older docs code is still running: existing rows are kept with app='docs',
-- new inserts from older code still succeed (app defaults to 'docs'), and inserts from the shared provider
-- omit code_challenge_method (it defaults to 'S256', keeping the existing CHECK constraint satisfied).
ALTER TABLE oidc_requests
  ADD COLUMN IF NOT EXISTS app text NOT NULL DEFAULT 'docs',
  ALTER COLUMN code_challenge DROP NOT NULL,
  ALTER COLUMN code_challenge_method SET DEFAULT 'S256';

ALTER TABLE oidc_tokens
  ADD COLUMN IF NOT EXISTS app text NOT NULL DEFAULT 'docs';
