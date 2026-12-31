-- One run for one ask: when the bridge claimed an ask for its run (POST /api/b/paperclip/asks/claim, server.ts). The
-- claim sets it once; a second claim of the same ask, or a claim for a task the host never made, is refused.
ALTER TABLE paperclip.asks ADD COLUMN IF NOT EXISTS claimed_at timestamptz;
