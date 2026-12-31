// The contract between a SISO block (packages/siso-blocks/<id>: Docs, SSO, Chat, Sheets ...) and the host app it plugs into.
// A block imports ONLY this package from its host, so the same block runs in any partner's OS on the same stack
// (Hono + Postgres 16 + React). See ../README.md.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type pg from "pg";
import { migrationPool, withBlockDatabase } from "./block-roles.ts";
export { blockDatabaseHealth, blockPool, restoreBlockOwner, withBlockDatabase } from "./block-roles.ts";
import type { BlockFiles } from "./files.ts";
export { createS3Storage, presign, s3ConfigFromEnv, type BlockFiles, type FileLimits, type FileStorage, type S3Config } from "./files.ts";
export { attachmentBook, AttachmentError, type AttachmentBook, type AttachmentDescriptor, type AttachmentRow } from "./attachments.ts";
export { mountScreen, screenDir, screenPage, screenParts, SCREEN_SLOT, type MountScreenOptions, type ScreenHost, type ScreenParts, type ScreenPlace } from "./screen.ts";
export { cleanPlaces, kitNav, type BlockPlace, type KitNav } from "./shell.ts";
import type { BlockPlace } from "./shell.ts";
export { ACCESS, accessPolicy, blockOf, extendAccess, grantCovers, type AccessMap, type AccessOptions, type AccessPolicy, type AccessRole } from "./access.ts";
export {
  CODE_TTL_S, createOidcProvider, OidcError, randomToken, REQUEST_TTL_S, sameSecret, sha256, signJwt, TOKEN_TTL_S,
  type Claims, type OidcClient, type OidcProvider, type OidcProviderOptions, type OidcSchema, type TokenInput,
} from "./oidc.ts";
export { transaction, type Database, type Pool } from "./db.ts";
export { CURRENCY, decimalMoney, displayMoney, minorDigits, parseAmount, parseMinor, toGbpMinor, validateMoney, type Money } from "./money.ts";
export { clientKitFile } from "./kit-files.ts";
export {
  caretAllows, checkPack, loadPacks, mergePack, mountPack, packAccess, packMain, packPages, packRolePrefix, packValue, pageCapability, pageHref, readPack,
  PACK_CONTRACT, PACK_FIELD_TYPES, PACK_TONES, PACK_VIEWS, PackError,
  type CheckPackOptions, type LoadPacksOptions, type MountPackOptions, type Pack, type PackAgent, type PackDemo, type PackDraw, type PackField,
  type PackFieldType, type PackFrameParts, type PackGlance, type PackObject, type PackOverlay, type PackPage, type PackRecord, type PackRole,
  type PackStage, type PackTone, type PackValue, type PackView, type ReadPackOptions,
} from "./pack.ts";
import type { AccessPolicy } from "./access.ts";

/** The signed-in person, as the host knows them. ids are strings so any host's key type fits. */
export type BlockUser = { id: string; username: string; name: string; roles: string[] };

/** What the host gives a block. The host has already checked the session before a block route runs. */
export type BlockHost = {
  pool: pg.Pool;
  /** Optional: private file storage (any S3 API store, MinIO on the box) and the host's size/type limits. */
  files?: BlockFiles;
  /** The current user for this request (from the host's session), or null. */
  user(c: unknown): BlockUser | null;
  /**
   * Capability check, e.g. can(u, "sheets.write"). The host maps its roles to block capabilities. Base now
   * ships that map (../access.json): a host that loads it uses accessPolicy().can here and passes the policy as `access`.
   */
  can(user: BlockUser, capability: string): boolean;
  /**
   * Optional (added with the role map): the role map this host's can() uses, loaded from base with accessPolicy(). A block that
   * shows who may do what (people) or decides by role (sso's tools) reads it; without it, a block keeps its old rule.
   */
  access?: AccessPolicy;
  /** Optional: the host's audit log. */
  audit?(user: BlockUser | null, action: string, detail: Record<string, unknown>): Promise<void>;
  /**
   * Optional: read the host's own records (e.g. kind "product" = products by SKU) without the block ever querying
   * host tables. `ids` resolves exact keys; `q` searches. Returns what exists; an unknown kind returns [].
   */
  lookup?: BlockLookup;
  /**
   * Optional: every person the host knows, with whether they may still sign in. A block that hands identity to a
   * sidecar (Docs: AFFiNE sessions) uses it to lock out people the host deactivated, without a request from them.
   *
   * The one people list. The host is the only list of people; a block's own table of people (docs.members,
   * chat.members, sheets' sheet_person, Paperclip's members, sso's cache) is a copy fed from user(c) or users(), and
   * never decides on its own who gets in. A person the host locks is refused by every block route at their next request
   * (the host's session guard), and by every sidecar a block hands identity to within PEOPLE_FRESH_S seconds.
   */
  users?(): Promise<Array<BlockUser & { active: boolean }>>;
  /**
   * Optional (added with the role map): lock (false) or unlock (true) a person by id, ending their sessions when locked. The people
   * block's Lock button calls it; a host without it keeps its people elsewhere, and the button is not drawn.
   */
  setActive?(id: string, active: boolean): Promise<boolean>;
  /**
   * Optional (added with one shell): the places this person may open on this host, in the host's order (Home is not one:
   * a page draws Home first). A block that draws its own page in the UI kit's shell (people, atlas, spend) draws these
   * as its nav with kitNav, so every page of the host carries the same rows; without it, a block keeps its own rows.
   */
  places?(user: BlockUser): BlockPlace[];
  /**
   * Optional: read-only copies of the host's own lists, by kind (e.g. "stock", "price_list", "suppliers"), read
   * through the host modules' own exports. A block copies them into its own tables
   * (Sheets: the ERP base) and never queries host tables. An unknown kind is left out of the answer.
   * The host decides what is safe to show: e.g. never cost price or margin when the host keeps those owner-only.
   */
  datasets?(kinds: string[]): Promise<BlockDataset[]>;
};

/** One column of a host list: values are plain text, numbers (minor-free units of the host's currency for "currency"), booleans or YYYY-MM-DD dates. */
export type BlockDatasetField = { key: string; label: string; type: "text" | "number" | "currency" | "boolean" | "date" };
export type BlockDataset = {
  kind: string;
  /** The list's name for people ("Stock"). */
  name: string;
  /** The field that names a row and stays the same between reads (SKU, supplier code): what a refresh matches on. */
  key: string;
  fields: BlockDatasetField[];
  rows: Array<Record<string, string | number | boolean | null>>;
  /** Optional: only a person whose user(c).roles hold this name (or who manages the block) is handed the list's copy.
   *  The host decides per request who holds it; the copy limits the list's table to it on every refresh. */
  door?: string;
};

export type BlockLookupQuery = { q?: string; ids?: string[]; limit?: number };
export type BlockRecordRef = { id: string; label: string; detail?: string };
export type BlockLookup = (kind: string, query: BlockLookupQuery) => Promise<BlockRecordRef[]>;

/**
 * The longest a block's copy of a person may lag the host: a person locked on the host is refused by every sidecar a
 * block signs people in to (AFFiNE, Paperclip, the chat stream) within this many seconds. Docs' lockout sweep (every
 * 60 s, plus its run) is the slowest copy; the sso gate's cache is 10 s; an open chat stream ends within 45 s and its
 * reconnect meets the host's guard. Every block route refuses a locked person at once.
 */
export const PEOPLE_FRESH_S = 90;

/** A block's server side. Routes mount under /api/b/<id>/ in the host, behind the host's session guard. */
export type ServerBlock = {
  id: string;
  /** Absolute path of the block's own migrations folder (NNNN_name.sql), or null. */
  migrationsDir: string | null;
  // biome-ignore lint: host app type differs per host (Hono<Env>)
  mount(app: any, host: BlockHost): void;
};

/**
 * Applies a block's migrations in its OWN Postgres schema with its OWN ledger table, so a block never shares the host's
 * migration number sequence (it must install on any host). Forward-only, one transaction per file, advisory-locked.
 */
export async function migrateBlock(owner: pg.Pool, block: ServerBlock): Promise<{ applied: string[] }> {
  withBlockDatabase(block);
  const pool = await migrationPool(owner, block.id);
  const applied: string[] = [];
  if (!block.migrationsDir) return { applied };
  const files = readdirSync(block.migrationsDir).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtext($1))", [`block:${block.id}`]);
    if (pool === owner) await client.query(`CREATE SCHEMA IF NOT EXISTS "${block.id}"`);
    await client.query(
      `CREATE TABLE IF NOT EXISTS "${block.id}".block_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`,
    );
    const done = new Set((await client.query<{ version: string }>(`SELECT version FROM "${block.id}".block_migrations`)).rows.map((r) => r.version));
    for (const f of files) {
      if (done.has(f)) continue;
      await client.query("BEGIN");
      try {
        await client.query(`SET LOCAL search_path TO "${block.id}"${pool === owner ? ", public" : ""}`);
        await client.query(readFileSync(join(block.migrationsDir, f), "utf8"));
        await client.query(`INSERT INTO "${block.id}".block_migrations(version) VALUES ($1)`, [f]);
        await client.query("COMMIT");
        applied.push(f);
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(hashtext($1))", [`block:${block.id}`]).catch(() => {});
    client.release();
  }
  return { applied };
}
