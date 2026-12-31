-- Uninstall the chat block from a host database: its own schema only. The host's tables, rows and migration ledger
-- are not touched (test/ops.test.ts proves it). The relay's messages live in the separate "buzz" database: drop it
-- with `DROP DATABASE buzz; DROP ROLE buzz;` only if you also mean to delete every message.
DROP SCHEMA IF EXISTS chat CASCADE;
