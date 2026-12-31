// The spend block's Postgres side: commitment writes, imports (preview = the same writes rolled back), the poster
// that turns commitments and billed usage into charges, the FX filler, the month and the export. Every write is
// audited with its before and after. All SQL names the block's own schema, "spend".
import { randomUUID } from "node:crypto";
import type pg from "pg";
import { addDays, dueDates, monthBounds } from "./dates.ts";
import { decimalMoney, minorDigits } from "@siso-blocks/host";
import { safeText, writeCsv } from "./csv.ts";
import { ecbFixed, type FxFetch } from "./fx.ts";
import {
  COMPARED, MAX_IMPORT_ROWS, adapt, normalise, normaliseCommitment, rowLabel,
  type ChargeRow, type CommitmentRow, type ImportName, type ObjectName, type ObjectRow, type UsageRow,
} from "./importers.ts";
import type { SpendSettings } from "./settings.ts";
import { buildMonth, type ChargeRecord, type CommitmentRecord, type MonthView, type Rate, type SourceState, type UsageSum } from "./view.ts";
import { buildUsage, type UsageModelSum, type UsageQuery, type UsageView } from "./usage.ts";
import { WASTE_IMPORT, WASTE_SOURCE, buildWaste, hourKey, normaliseWasteFile, rowText, type WasteRow, type WasteSpan, type WasteSum } from "./waste.ts";
import { LIMITS_IMPORT, LIMIT_WINDOWS, buildLimits, limitText, normaliseLimitsFile, type LimitsView, type SeatLimitRow } from "./limits.ts";

export type Actor = { id: string | null; name: string };
/** The block itself, as the audit names it when it posts or fills a rate. */
export const SYSTEM: Actor = { id: null, name: "spend" };

export class SpendError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail?: unknown;
  constructor(status: number, code: string, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

const TABLE: Record<ObjectName, string> = { commitment: "spend.commitment", charge: "spend.charge", usage_day: "spend.usage_day" };
/** How long a write waits on the FX source before it answers; the hourly run fills whatever is left. */
const WRITE_FX_BUDGET_MS = 3000;
/** How long a "no rate" answer stands before the source is asked again. */
const NO_RATE_TTL_MS = 24 * 60 * 60 * 1000;

const COMMITMENT_COLS = `id::text AS id, client, source, source_id, note, vendor, item, kind, period, amount_minor::text AS amount_minor, currency,
  started_on::text AS started_on, anchor_on::text AS anchor_on, state, ended_on::text AS ended_on, usage_key,
  created_at::text AS created_at, updated_at::text AS updated_at`;
const CHARGE_COLS = `id::text AS id, client, source, source_id, note, charged_on::text AS charged_on, vendor, item, kind,
  amount_minor::text AS amount_minor, currency, gbp_minor::text AS gbp_minor, fx_rate::text AS fx_rate, fx_date::text AS fx_date,
  fx_source, commitment_id::text AS commitment_id`;
const USAGE_COLS = `id::text AS id, client, source, source_id, note, day::text AS day, key, provider, model,
  tokens_in::text AS tokens_in, tokens_out::text AS tokens_out, tokens_cache_read::text AS tokens_cache_read,
  tokens_cache_write::text AS tokens_cache_write, requests, value_minor::text AS value_minor, currency, billed`;
const COLS: Record<ObjectName, string> = { commitment: COMMITMENT_COLS, charge: CHARGE_COLS, usage_day: USAGE_COLS };

export type ImportStatus = "new" | "same" | "changed" | "error";
export type ImportLine = { row: number; status: ImportStatus; label: string; source_id?: string; changes?: Array<{ field: string; from: unknown; to: unknown }>; errors?: string[]; note?: string };
export type ImportResult = {
  import: ImportName;
  object: ObjectName;
  commit: boolean;
  committed: boolean;
  counts: Record<ImportStatus, number>;
  read: number;
  skipped: number;
  notes: string[];
  rows: ImportLine[];
};

/** What an import of token-ledger's hour rows did, per hour: a machine's hours its file covers whole are replaced. */
export type WasteImportResult = {
  import: typeof WASTE_IMPORT;
  commit: boolean;
  committed: boolean;
  machine: string;
  from: string;
  to: string;
  rows: number;
  value_micro: string;
  hours: { added: number; replaced: number; same: number; kept: number };
  notes: string[];
};

/** What an import of a seat-limits file did, per seat: a newer read replaces the seat's row, an older one is kept out. */
export type LimitsImportResult = {
  import: typeof LIMITS_IMPORT;
  commit: boolean;
  committed: boolean;
  machine: string;
  seats: number;
  counts: { added: number; updated: number; same: number; older: number };
  notes: string[];
};

/** The stored seat rows, as limits.ts reads them: instants as ISO text with milliseconds, % as numbers. */
const ISO = (col: string) => `to_char(${col} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const LIMIT_SQL = `SELECT seat, machine, plan, read_at, error, error_at,
    ${LIMIT_WINDOWS.map((w) => `${w}_pct, ${w}_resets_at`).join(", ")}
  FROM (SELECT seat, machine, plan, ${ISO("read_at")} AS read_at, error, ${ISO("error_at")} AS error_at,
               ${LIMIT_WINDOWS.map((w) => `${w}_pct::float8 AS ${w}_pct, ${ISO(`${w}_resets_at`)} AS ${w}_resets_at`).join(", ")}
          FROM spend.seat_limit) s ORDER BY seat`;
type LimitDbRow = { seat: string; machine: string; plan: string; read_at: string; error: string; error_at: string | null } & Record<string, unknown>;
const limitRow = (r: LimitDbRow): SeatLimitRow => ({
  seat: r.seat, machine: r.machine, plan: r.plan, read_at: r.read_at, error: r.error, error_at: r.error_at,
  ...(Object.fromEntries(LIMIT_WINDOWS.map((w) => [w, { pct: (r[`${w}_pct`] as number | null) ?? null, resets_at: (r[`${w}_resets_at`] as string | null) ?? null }])) as Pick<SeatLimitRow, "five_hour" | "seven_day" | "fable">),
});

type Q = Pick<pg.PoolClient, "query">;

async function audit(db: Q, actor: Actor, action: string, object: string, objectId: string | null, before: unknown, after: unknown): Promise<void> {
  await db.query(
    "INSERT INTO spend.audit (actor_id, actor, action, object, object_id, before, after) VALUES ($1,$2,$3,$4,$5,$6,$7)",
    [actor.id, actor.name, action, object, objectId, before === null ? null : JSON.stringify(before), after === null ? null : JSON.stringify(after)],
  );
}

async function inTransaction<T>(pool: pg.Pool, fn: (db: pg.PoolClient) => Promise<T>, opts: { rollback?: boolean } = {}): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const out = await fn(db);
    await db.query(opts.rollback ? "ROLLBACK" : "COMMIT");
    return out;
  } catch (error) {
    await db.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    db.release();
  }
}

/** The GBP columns a charge gets when it is written: a pound is a pound (rate 1); anything else waits for fillFx. */
function gbpAtWrite(row: Pick<ChargeRow, "currency" | "amount_minor" | "charged_on">): [string | null, string | null, string | null, string | null] {
  return row.currency === "GBP" ? [row.amount_minor, "1", row.charged_on, "same currency"] : [null, null, null, null];
}

const same = (a: unknown, b: unknown) => (a === null || a === undefined ? null : String(a)) === (b === null || b === undefined ? null : String(b));

export class SpendStore {
  readonly pool: pg.Pool;
  readonly settings: SpendSettings;
  readonly fx: FxFetch | null;
  readonly now: () => Date;
  /** The FX source's last failure, for the page; cleared by the next success. */
  fxError: { at: string; message: string } | null = null;
  /** Answers with no rate, kept for a day so a run never asks again: "<currency>" (never quoted) or "<day>|<currency>". */
  readonly noRate = new Map<string, number>();
  /** The currencies the source never quotes, for the page ("the ECB does not quote VND"). */
  unquoted(): string[] {
    const now = this.now().getTime();
    return [...this.noRate].filter(([k, until]) => !k.includes("|") && until > now).map(([k]) => k).sort();
  }

  constructor(pool: pg.Pool, settings: SpendSettings, fx: FxFetch | null, now: () => Date = () => new Date()) {
    this.pool = pool;
    this.settings = settings;
    this.fx = fx;
    this.now = now;
  }

  today(): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: this.settings.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(this.now());
  }

  private ctx(defaultSource?: string) {
    return { settings: this.settings, today: this.today(), ...(defaultSource ? { defaultSource } : {}) };
  }

  // ---------- commitments ----------

  async commitments(): Promise<CommitmentRecord[]> {
    return (await this.pool.query<CommitmentRecord>(`SELECT ${COMMITMENT_COLS} FROM spend.commitment ORDER BY vendor, item, id`)).rows;
  }

  async commitment(id: string): Promise<CommitmentRecord> {
    if (!/^\d{1,18}$/.test(id)) throw new SpendError(404, "NOT_FOUND", "No such commitment");
    const row = (await this.pool.query<CommitmentRecord>(`SELECT ${COMMITMENT_COLS} FROM spend.commitment WHERE id = $1`, [id])).rows[0];
    if (!row) throw new SpendError(404, "NOT_FOUND", "No such commitment");
    return row;
  }

  /** A cost entered by hand: a plan seat or a subscription with its renewal date. */
  async createCommitment(actor: Actor, body: Record<string, unknown>): Promise<CommitmentRecord> {
    const n = normaliseCommitment({ ...body, source: body.source ?? "hand", source_id: body.source_id ?? randomUUID() }, this.ctx("hand"));
    if (!n.ok) throw new SpendError(422, "INVALID_REQUEST", n.errors.join("; "), { errors: n.errors });
    const row = await inTransaction(this.pool, async (db) => {
      const r = await insertRow(db, "commitment", n.value);
      await audit(db, actor, "create", "commitment", r.id, null, r);
      return r as CommitmentRecord;
    });
    await this.settle({ budgetMs: WRITE_FX_BUDGET_MS });
    return this.commitment(row.id);
  }

  /** A change to a commitment: any of its fields; the rest stay as they are. */
  async updateCommitment(actor: Actor, id: string, body: Record<string, unknown>): Promise<CommitmentRecord> {
    const before = await this.commitment(id);
    if (before.source === "commitment" || before.source === "usage") throw new SpendError(422, "INVALID_REQUEST", "This row is the block's own");
    const merged: Record<string, unknown> = { ...before, ...body, source: before.source, source_id: before.source_id };
    if ("amount" in body && !("amount_minor" in body)) delete merged.amount_minor;
    if (body.state && body.state !== "ended" && body.state !== "cancelling" && !("ended_on" in body)) merged.ended_on = null;
    const n = normaliseCommitment(merged, this.ctx());
    if (!n.ok) throw new SpendError(422, "INVALID_REQUEST", n.errors.join("; "), { errors: n.errors });
    await inTransaction(this.pool, async (db) => {
      const r = await updateRow(db, "commitment", id, n.value);
      await audit(db, actor, "update", "commitment", id, before, r);
    });
    await this.settle({ budgetMs: WRITE_FX_BUDGET_MS });
    return this.commitment(id);
  }

  /** Ends a commitment on a day (default today): a day still ahead makes it "cancelling" until then. */
  async endCommitment(actor: Actor, id: string, body: Record<string, unknown>): Promise<CommitmentRecord> {
    const before = await this.commitment(id);
    const today = this.today();
    const on = typeof body.ended_on === "string" && body.ended_on ? body.ended_on : today;
    if (before.state === "ended") throw new SpendError(409, "SPEND_ALREADY_ENDED", "This commitment has already ended");
    return this.updateCommitment(actor, id, { ended_on: on, state: on > today ? "cancelling" : "ended" });
  }

  // ---------- imports ----------

  /**
   * One code path for both steps: every row is checked and written inside a transaction. A preview (commit false)
   * then rolls it all back, so it writes nothing and says exactly what a commit would do. A commit with any error row
   * writes nothing either (all or nothing) and is refused with the same preview.
   */
  async importRows(actor: Actor, name: ImportName, rawRows: Array<Record<string, unknown>>, commit: boolean): Promise<ImportResult> {
    const { object, adapted } = adapt(name, rawRows, this.settings.timeZone);
    if (adapted.rows.length > MAX_IMPORT_ROWS) throw new SpendError(422, "INVALID_REQUEST", `A file can hold at most ${MAX_IMPORT_ROWS} rows; this one has ${adapted.rows.length}`);
    const ctx = this.ctx();
    const result: ImportResult = { import: name, object, commit, committed: false, counts: { new: 0, same: 0, changed: 0, error: 0 }, read: adapted.read, skipped: adapted.skipped, notes: adapted.notes, rows: [] };
    const run = async (db: pg.PoolClient) => {
      const checked = adapted.rows.map((raw, i) => ({ i, n: normalise(object, raw, ctx) }));
      const keys = checked.flatMap(({ n }) => (n.ok ? [n.value] : []));
      const existing = new Map<string, Record<string, unknown>>();
      if (keys.length) {
        const found = await db.query(
          `SELECT ${COLS[object]} FROM ${TABLE[object]} WHERE (source, source_id) IN (SELECT * FROM unnest($1::text[], $2::text[])) ORDER BY source, source_id FOR UPDATE`,
          [keys.map((k) => k.source), keys.map((k) => k.source_id)],
        );
        for (const r of found.rows) existing.set(r.source + "\u0000" + r.source_id, r);
      }
      const seen = new Map<string, number>();
      for (const { i, n } of checked) {
        const line: ImportLine = { row: i + 1, status: "error", label: "" };
        result.rows.push(line);
        if (!n.ok) {
          line.errors = n.errors;
          line.label = String(adapted.rows[i]?.vendor ?? adapted.rows[i]?.key ?? "");
          result.counts.error++;
          continue;
        }
        const row = n.value;
        const before = existing.get(row.source + "\u0000" + row.source_id);
        if (object === "commitment" && before) keepStoredEnd(adapted.rows[i] ?? {}, row as CommitmentRow, before);
        // token-ledger's own --rows file names no client: a row read again from one keeps the client the ledger holds
        if (name === "token-ledger" && before && !String(adapted.rows[i]?.client ?? "").trim()) row.client = String(before.client ?? "");
        line.label = rowLabel(object, row);
        line.source_id = row.source_id;
        const id = row.source + "\u0000" + row.source_id;
        if (seen.has(id)) {
          line.errors = [`the same row (source ${row.source}, source_id ${row.source_id}) is already row ${seen.get(id)} of this file`];
          result.counts.error++;
          continue;
        }
        seen.set(id, i + 1);
        if (!before) {
          line.status = "new";
          result.counts.new++;
          const r = await insertRow(db, object, row);
          await audit(db, actor, "import", object, r.id, null, r);
          continue;
        }
        const changes = COMPARED[object]
          .filter((f) => !same(before[f], (row as Record<string, unknown>)[f]))
          .map((f) => ({ field: f, from: before[f] ?? null, to: (row as Record<string, unknown>)[f] ?? null }));
        const lower = object === "usage_day" ? lowerUsage(before, row as UsageRow) : [];
        if (lower.length && !same(before.client, row.client)) {
          // A usage day is never lowered, but its client may change on its own: the ledger's measures stay, the client moves.
          line.status = "changed";
          line.changes = [{ field: "client", from: before.client ?? null, to: row.client }];
          line.note = `kept the ledger's ${lower.join(", ")} for ${String(before.day)} (this file holds less of that day) and took its client`;
          result.counts.changed++;
          const r = await updateRow(db, object, String(before.id), { ...(before as unknown as UsageRow), client: row.client });
          await audit(db, actor, "import", object, String(before.id), before, r);
          continue;
        }
        if (!changes.length || lower.length) {
          line.status = "same";
          result.counts.same++;
          if (lower.length) line.note = `kept the ledger's ${lower.join(", ")} for ${String(before.day)}: this file holds less of that day than the ledger does (a file that covers part of a day never lowers it; import whole days)`;
          continue;
        }
        line.status = "changed";
        line.changes = changes;
        result.counts.changed++;
        const r = await updateRow(db, object, String(before.id), row);
        await audit(db, actor, "import", object, String(before.id), before, r);
      }
    };
    const write = commit;
    try {
      await inTransaction(this.pool, async (db) => {
        await run(db);
        if (write && result.counts.error) throw new SpendError(422, "SPEND_IMPORT_REFUSED", `${result.counts.error} row${result.counts.error === 1 ? " has" : "s have"} an error; nothing was written`, result);
      }, { rollback: !write });
    } catch (error) {
      // a value the checks let through but Postgres refused: the whole file stays out
      if (error instanceof SpendError) throw error;
      const code = (error as { code?: unknown })?.code;
      if (typeof code === "string" && /^(22|23)/.test(code)) throw new SpendError(422, "SPEND_IMPORT_REFUSED", "A row was refused by the ledger; nothing was written", result);
      throw error;
    }
    if (write) {
      result.committed = true;
      await this.settle({ budgetMs: WRITE_FX_BUDGET_MS });
    }
    return result;
  }

  /**
   * token-ledger's hour rows from one machine ({machine, at, from, to, rows}, summed per hour, key and who by a feed).
   * Every hour that starts at or after `from` is the file's whole: the machine's stored rows for it are replaced, and
   * an hour the file holds no row for had none. The hour holding `from` is only part of an hour, so it is written
   * only while the ledger holds nothing for it (a later, shorter file never lowers it). One audit line per import.
   * The file's `from` and `to` are kept too (waste_read), so the month's range ends where the ledger's reading ended.
   */
  async importWaste(actor: Actor, raw: unknown, commit: boolean): Promise<WasteImportResult> {
    const checked = normaliseWasteFile(raw, this.settings);
    if (!checked.ok) throw new SpendError(422, "SPEND_IMPORT_REFUSED", `The file has ${checked.errors.length === 1 ? "a problem" : "problems"}; nothing was written: ${checked.errors.join("; ")}`, { errors: checked.errors });
    const file = checked.value;
    const HOUR = 3_600_000;
    const fromMs = Date.parse(file.from);
    const partial = fromMs % HOUR === 0 ? null : hourKey(Math.floor(fromMs / HOUR) * HOUR);
    const firstWhole = Math.ceil(fromMs / HOUR) * HOUR;
    const lastHour = Math.floor(Date.parse(file.to) / HOUR) * HOUR;
    const byHour = new Map<string, WasteRow[]>();
    for (const r of file.rows) byHour.set(r.hour, [...(byHour.get(r.hour) ?? []), r]);
    const result: WasteImportResult = {
      import: WASTE_IMPORT, commit, committed: false, machine: file.machine, from: file.from, to: file.to, rows: file.rows.length,
      value_micro: String(file.rows.reduce((t, r) => t + BigInt(r.value_micro), 0n)), hours: { added: 0, replaced: 0, same: 0, kept: 0 }, notes: [],
    };
    const canon = (rows: WasteRow[]) => rows.map(rowText).sort().join("\n");
    await inTransaction(this.pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`spend.waste_hour:${file.machine}`]);
      const stored = await db.query<WasteRow>(
        `SELECT client, machine, to_char(hour AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:00:00.000"Z"') AS hour, key, kind, who, calls,
                value_micro::text AS value_micro, big_micro::text AS big_micro, cold_micro::text AS cold_micro, fetch_micro::text AS fetch_micro, opsub_micro::text AS opsub_micro
           FROM spend.waste_hour WHERE source = $1 AND machine = $2 AND hour >= $3 AND hour <= $4`,
        [WASTE_SOURCE, file.machine, partial ?? hourKey(firstWhole), hourKey(lastHour)],
      );
      const held = new Map<string, WasteRow[]>();
      for (const r of stored.rows) held.set(r.hour, [...(held.get(r.hour) ?? []), r]);
      const drop: string[] = [];
      const add: WasteRow[] = [];
      let before = 0n;
      for (let at = firstWhole; at <= lastHour; at += HOUR) {
        const hour = hourKey(at);
        const next = byHour.get(hour) ?? [];
        const was = held.get(hour) ?? [];
        if (!next.length && !was.length) continue;
        if (canon(next) === canon(was)) { result.hours.same++; continue; }
        if (was.length) { result.hours.replaced++; drop.push(hour); before += was.reduce((t, r) => t + BigInt(r.value_micro), 0n); }
        else result.hours.added++;
        add.push(...next);
      }
      if (partial && byHour.has(partial)) {
        if (held.has(partial)) {
          result.hours.kept++;
          result.notes.push(`kept the ledger's ${partial} hour: the file holds only part of it (from ${file.from})`);
        } else {
          result.hours.added++;
          add.push(...byHour.get(partial)!);
        }
      }
      if (drop.length) await db.query("DELETE FROM spend.waste_hour WHERE source = $1 AND machine = $2 AND hour = ANY($3::timestamptz[])", [WASTE_SOURCE, file.machine, drop]);
      if (add.length) {
        const col = <K extends keyof WasteRow>(k: K) => add.map((r) => r[k]);
        await db.query(
          `INSERT INTO spend.waste_hour (client, source, machine, hour, key, kind, who, calls, value_micro, big_micro, cold_micro, fetch_micro, opsub_micro)
           SELECT client, $1, $2, hour, key, kind, who, calls, value_micro, big_micro, cold_micro, fetch_micro, opsub_micro
             FROM unnest($3::text[], $4::timestamptz[], $5::text[], $6::text[], $7::text[], $8::int[], $9::bigint[], $10::bigint[], $11::bigint[], $12::bigint[], $13::bigint[])
               AS t(client, hour, key, kind, who, calls, value_micro, big_micro, cold_micro, fetch_micro, opsub_micro)`,
          [WASTE_SOURCE, file.machine, col("client"), col("hour"), col("key"), col("kind"), col("who"), col("calls"), col("value_micro"), col("big_micro"), col("cold_micro"), col("fetch_micro"), col("opsub_micro")],
        );
      }
      // how far the ledger had read: the month's range ends here, not at the top of the hour after the last one held
      await db.query("INSERT INTO spend.waste_read (source, machine, read_from, read_to) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING", [WASTE_SOURCE, file.machine, file.from, file.to]);
      if (drop.length || add.length) {
        const after = add.reduce((t, r) => t + BigInt(r.value_micro), 0n);
        await audit(db, actor, "import", "waste_hour", `${file.machine} ${file.from}..${file.to}`,
          drop.length ? { hours: drop.length, value_micro: String(before) } : null,
          { ...result.hours, rows: add.length, value_micro: String(after) });
      }
    }, { rollback: !commit });
    result.committed = commit;
    return result;
  }

  /**
   * One machine's seat-limits file ({machine, written_at, seats}): each seat's row is replaced only by a newer read
   * (or the same read with a newer failure), so a late file never makes a seat look less used than it is. A seat read
   * on two machines keeps whichever read is newest. One audit line per import that wrote anything.
   */
  async importLimits(actor: Actor, raw: unknown, commit: boolean): Promise<LimitsImportResult> {
    const checked = normaliseLimitsFile(raw);
    if (!checked.ok) throw new SpendError(422, "SPEND_IMPORT_REFUSED", `The file has ${checked.errors.length === 1 ? "a problem" : "problems"}; nothing was written: ${checked.errors.join("; ")}`, { errors: checked.errors });
    const file = checked.value;
    const result: LimitsImportResult = { import: LIMITS_IMPORT, commit, committed: false, machine: file.machine, seats: file.seats.length, counts: { added: 0, updated: 0, same: 0, older: 0 }, notes: [...file.notes] };
    await inTransaction(this.pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext('spend.seat_limit'))");
      const held = new Map((await db.query<LimitDbRow>(LIMIT_SQL)).rows.map((r) => [r.seat, limitRow(r)]));
      const write: SeatLimitRow[] = [];
      const before: Record<string, string> = {};
      for (const next of file.seats) {
        const was = held.get(next.seat);
        if (!was) { result.counts.added++; write.push(next); continue; }
        if (limitText(was) === limitText(next)) { result.counts.same++; continue; }
        const newer = Date.parse(next.read_at) > Date.parse(was.read_at)
          || (next.read_at === was.read_at && (next.error_at ?? "") > (was.error_at ?? ""));
        if (!newer) {
          result.counts.older++;
          result.notes.push(`kept ${next.seat}'s read of ${was.read_at}${was.machine === next.machine ? "" : ` from ${was.machine}`}: this file's read (${next.read_at}) is not newer`);
          continue;
        }
        result.counts.updated++;
        before[next.seat] = was.read_at;
        write.push(next);
      }
      for (const r of write) {
        await db.query(
          `INSERT INTO spend.seat_limit (seat, machine, plan, five_hour_pct, five_hour_resets_at, seven_day_pct, seven_day_resets_at, fable_pct, fable_resets_at, read_at, error, error_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           ON CONFLICT (seat) DO UPDATE SET machine = EXCLUDED.machine, plan = EXCLUDED.plan,
             five_hour_pct = EXCLUDED.five_hour_pct, five_hour_resets_at = EXCLUDED.five_hour_resets_at,
             seven_day_pct = EXCLUDED.seven_day_pct, seven_day_resets_at = EXCLUDED.seven_day_resets_at,
             fable_pct = EXCLUDED.fable_pct, fable_resets_at = EXCLUDED.fable_resets_at,
             read_at = EXCLUDED.read_at, error = EXCLUDED.error, error_at = EXCLUDED.error_at, updated_at = now()`,
          [r.seat, r.machine, r.plan, r.five_hour.pct, r.five_hour.resets_at, r.seven_day.pct, r.seven_day.resets_at, r.fable.pct, r.fable.resets_at, r.read_at, r.error, r.error_at],
        );
      }
      if (write.length) {
        await audit(db, actor, "import", "seat_limit", `${file.machine} ${write.map((r) => r.seat).join(", ")}`,
          Object.keys(before).length ? { read_at: before } : null,
          { ...result.counts, read_at: Object.fromEntries(write.map((r) => [r.seat, r.read_at])) });
      }
    }, { rollback: !commit });
    result.committed = commit;
    return result;
  }

  /** Each seat's plan limits as last read, with the stale rule applied at this host's now. */
  async limits(): Promise<LimitsView> {
    return buildLimits((await this.pool.query<LimitDbRow>(LIMIT_SQL)).rows.map(limitRow), this.now());
  }

  // ---------- posting ----------

  /**
   * Post, then fill rates; a failing FX source never fails the write that called this. A write passes a budget, so a
   * slow source holds it back for seconds at most; the hourly run has none and fills the rest.
   */
  async settle(opts: { budgetMs?: number } = {}): Promise<void> {
    await this.post();
    await this.fillFx(opts).catch((error) => {
      this.fxError = { at: this.now().toISOString(), message: String((error as Error)?.message ?? error).slice(0, 200) };
    });
  }

  /**
   * Makes the derived charges exactly what the commitments and billed usage say, idempotently:
   * - one charge per due renewal date of each commitment, keyed commitment:<id>:<date>;
   * - one api charge per month, usage source, provider, key, client and currency of billed usage, keyed usage:…;
   * missing ones are added, changed ones rewritten (their pounds asked for again), ones no longer due removed.
   * A commitment that has reached its end day (cancelling, or any other state given an end day) becomes ended first.
   */
  async post(): Promise<{ added: number; changed: number; removed: number; ended: number }> {
    const today = this.today();
    return inTransaction(this.pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext('spend:post'))");
      const counts = { added: 0, changed: 0, removed: 0, ended: 0 };
      const ending = await db.query<CommitmentRecord>(`SELECT ${COMMITMENT_COLS} FROM spend.commitment WHERE state <> 'ended' AND ended_on <= $1 FOR UPDATE`, [today]);
      for (const before of ending.rows) {
        const after = (await db.query<CommitmentRecord>(`UPDATE spend.commitment SET state = 'ended', updated_at = now() WHERE id = $1 RETURNING ${COMMITMENT_COLS}`, [before.id])).rows[0]!;
        await audit(db, SYSTEM, "end", "commitment", before.id, before, after);
        counts.ended++;
      }
      const wanted = new Map<string, Omit<ChargeRow, "source_id"> & { source_id: string; commitment_id: string | null }>();
      for (const c of (await db.query<CommitmentRecord>(`SELECT ${COMMITMENT_COLS} FROM spend.commitment`)).rows) {
        for (const date of dueDates(c, today)) {
          wanted.set(`commitment|commitment:${c.id}:${date}`, {
            client: c.client, source: "commitment", source_id: `commitment:${c.id}:${date}`, note: "", charged_on: date,
            vendor: c.vendor, item: c.item, kind: c.kind, amount_minor: c.amount_minor, currency: c.currency, commitment_id: c.id,
          });
        }
      }
      const billed = await db.query<{ month: string; source: string; provider: string; key: string; client: string; currency: string; minor: string; last_day: string; days: number }>(
        `SELECT to_char(day, 'YYYY-MM') AS month, source, provider, key, client, currency, sum(value_minor)::text AS minor,
                max(day)::text AS last_day, count(DISTINCT day)::int AS days
           FROM spend.usage_day WHERE billed GROUP BY 1, 2, 3, 4, 5, 6`,
      );
      for (const u of billed.rows) {
        if (BigInt(u.minor) === 0n) continue;
        const sid = `usage:${u.source}:${u.provider}:${u.key}:${u.client}:${u.currency}:${u.month}`;
        wanted.set(`usage|${sid}`, {
          client: u.client, source: "usage", source_id: sid, note: `${u.days} day${u.days === 1 ? "" : "s"} of ${u.source}`,
          charged_on: u.last_day, vendor: u.provider.slice(0, 120), item: u.key.slice(0, 200), kind: "api", amount_minor: u.minor, currency: u.currency, commitment_id: null,
        });
      }
      const have = await db.query<ChargeRecord>(`SELECT ${CHARGE_COLS} FROM spend.charge WHERE source IN ('commitment', 'usage') FOR UPDATE`);
      const held = new Map(have.rows.map((r) => [`${r.source}|${r.source_id}`, r]));
      for (const [id, want] of wanted) {
        const before = held.get(id);
        if (!before) {
          const [g, rate, on, src] = gbpAtWrite(want);
          const after = (await db.query<ChargeRecord>(
            `INSERT INTO spend.charge (client, source, source_id, note, charged_on, vendor, item, kind, amount_minor, currency, gbp_minor, fx_rate, fx_date, fx_source, commitment_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING ${CHARGE_COLS}`,
            [want.client, want.source, want.source_id, want.note, want.charged_on, want.vendor, want.item, want.kind, want.amount_minor, want.currency, g, rate, on, src, want.commitment_id],
          )).rows[0]!;
          await audit(db, SYSTEM, "post", "charge", after.id, null, after);
          counts.added++;
          continue;
        }
        const fields = ["client", "note", "charged_on", "vendor", "item", "kind", "amount_minor", "currency", "commitment_id"] as const;
        if (fields.every((f) => same(before[f], want[f]))) continue;
        const moneyMoved = !same(before.amount_minor, want.amount_minor) || before.currency !== want.currency || before.charged_on !== want.charged_on;
        const [g, rate, on, src] = moneyMoved ? gbpAtWrite(want) : [before.gbp_minor, before.fx_rate, before.fx_date, before.fx_source];
        const after = (await db.query<ChargeRecord>(
          `UPDATE spend.charge SET client=$2, note=$3, charged_on=$4, vendor=$5, item=$6, kind=$7, amount_minor=$8, currency=$9,
                  gbp_minor=$10, fx_rate=$11, fx_date=$12, fx_source=$13, commitment_id=$14, updated_at=now()
            WHERE id=$1 RETURNING ${CHARGE_COLS}`,
          [before.id, want.client, want.note, want.charged_on, want.vendor, want.item, want.kind, want.amount_minor, want.currency, g, rate, on, src, want.commitment_id],
        )).rows[0]!;
        await audit(db, SYSTEM, "post", "charge", before.id, before, after);
        counts.changed++;
      }
      for (const [id, before] of held) {
        if (wanted.has(id)) continue;
        await db.query("DELETE FROM spend.charge WHERE id = $1", [before.id]);
        await audit(db, SYSTEM, "unpost", "charge", before.id, before, null);
        counts.removed++;
      }
      return counts;
    });
  }

  // ---------- FX ----------

  /**
   * The cached rate for a day and currency, else the source's (cached once it is final). A rate the source published
   * before the day asked for is final only once that day is over; until then the charge waits ("no rate yet").
   */
  async rateFor(day: string, currency: string): Promise<{ rate: string; on: string; source: string } | null> {
    const cached = (await this.pool.query<{ rate: string; on: string; source: string }>(
      "SELECT gbp_per_unit::text AS rate, published_on::text AS on, source FROM spend.fx_rate WHERE day = $1 AND currency = $2", [day, currency],
    )).rows[0];
    if (cached) return cached;
    if (!this.fx) return null;
    const today = this.today();
    if (day > today) return null;
    const now = this.now().getTime();
    for (const key of [currency, `${day}|${currency}`]) {
      const until = this.noRate.get(key);
      if (until !== undefined && until > now) return null;
      if (until !== undefined) this.noRate.delete(key);
    }
    const quote = await this.fx(day, currency);
    this.fxError = null;
    if (quote === "unquoted") {
      this.noRate.set(currency, now + NO_RATE_TTL_MS);
      return null;
    }
    if (!quote) {
      // only a fixed day's empty answer is final for the day; before the fixing the next run asks again
      if (ecbFixed(day, this.now())) this.noRate.set(`${day}|${currency}`, now + NO_RATE_TTL_MS);
      return null;
    }
    if (quote.on > day) return null;
    // An earlier day's quote is that day's rate only once the ECB can no longer publish one for the day itself.
    if (quote.on < day && !ecbFixed(day, this.now())) return null;
    await this.pool.query(
      "INSERT INTO spend.fx_rate (day, currency, gbp_per_unit, published_on, source) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (day, currency) DO NOTHING",
      [day, currency, quote.rate, quote.on, quote.source],
    );
    return { rate: quote.rate, on: quote.on, source: quote.source };
  }

  /**
   * Gives every charge without pounds its rate, where one is known: GBP at 1, the rest at the rate for their day. Also
   * keeps yesterday's rate for each currency a live commitment is priced in, for the run rate. A day or currency with
   * no rate is skipped and the run carries on; the first source failure (network, 5xx) stops it (the rest would only
   * time out too), and so does the budget; the next run asks again. The budget is the time spent asking the source:
   * it starts after the database reads, so a slow database never stops the run before its first question.
   */
  async fillFx(opts: { budgetMs?: number } = {}): Promise<{ filled: number; waiting: number }> {
    let filled = (await this.pool.query(
      `UPDATE spend.charge SET gbp_minor = amount_minor, fx_rate = 1, fx_date = charged_on, fx_source = 'same currency', updated_at = now()
        WHERE currency = 'GBP' AND gbp_minor IS NULL`,
    )).rowCount ?? 0;
    const need = (await this.pool.query<{ day: string; currency: string }>(
      "SELECT DISTINCT charged_on::text AS day, currency FROM spend.charge WHERE gbp_minor IS NULL ORDER BY 1, 2",
    )).rows;
    const yesterday = addDays(this.today(), -1);
    const priced = (await this.pool.query<{ currency: string }>(
      "SELECT DISTINCT currency FROM spend.commitment WHERE state <> 'ended' AND currency <> 'GBP'",
    )).rows.map((r) => ({ day: yesterday, currency: r.currency }));
    let waiting = 0;
    const pairs = [...need, ...priced];
    const stopAt = opts.budgetMs === undefined ? Infinity : Date.now() + opts.budgetMs;
    for (const [i, { day, currency }] of pairs.entries()) {
      if (Date.now() > stopAt) {
        waiting += pairs.length - i;
        break;
      }
      const r = await this.rateFor(day, currency);
      if (!r) {
        waiting++;
        continue;
      }
      const scale = (10n ** BigInt(minorDigits(currency))).toString();
      const done = await this.pool.query(
        `UPDATE spend.charge SET gbp_minor = round(amount_minor::numeric * $3::numeric * 100 / $4::numeric), fx_rate = $3::numeric,
                fx_date = $5, fx_source = $6, updated_at = now()
          WHERE gbp_minor IS NULL AND charged_on = $1 AND currency = $2`,
        [day, currency, r.rate, scale, r.on, r.source],
      );
      filled += done.rowCount ?? 0;
    }
    return { filled, waiting };
  }

  // ---------- reading ----------

  async month(month: string): Promise<MonthView> {
    const { first, next } = monthBounds(month);
    const [charges, commitments, usage, sources, rates, wasteSums, wasteSpan, wasteRead, limits] = await Promise.all([
      this.pool.query<ChargeRecord>(`SELECT ${CHARGE_COLS} FROM spend.charge WHERE charged_on >= $1 AND charged_on < $2 ORDER BY charged_on, id`, [first, next]),
      this.commitments(),
      this.pool.query<UsageSum>(
        `SELECT source, provider, key, model, billed, currency, client,
                sum(tokens_in)::text AS tokens_in, sum(tokens_out)::text AS tokens_out, sum(tokens_cache_read)::text AS tokens_cache_read,
                sum(tokens_cache_write)::text AS tokens_cache_write, sum(requests)::text AS requests, sum(value_minor)::text AS value_minor,
                count(*)::int AS days, max(day)::text AS last_day
           FROM spend.usage_day WHERE day >= $1 AND day < $2
          GROUP BY source, provider, key, model, billed, currency, client
          ORDER BY sum(value_minor) DESC, key, model`, [first, next]),
      this.pool.query<SourceState>(
        `SELECT source, (count(*) FILTER (WHERE day >= $1 AND day < $2))::int AS month_rows, max(day)::text AS last_day
           FROM spend.usage_day GROUP BY source ORDER BY source`, [first, next]),
      this.pool.query<Rate>("SELECT DISTINCT ON (currency) currency, gbp_per_unit::text AS gbp_per_unit, day::text AS day FROM spend.fx_rate ORDER BY currency, day DESC"),
      // The month's waste hours: those whose UTC hour starts on one of the month's days in the block's time zone.
      this.pool.query<WasteSum>(
        `SELECT client, kind, who, key, sum(calls)::text AS calls, sum(value_micro)::text AS value_micro, sum(big_micro)::text AS big_micro,
                sum(cold_micro)::text AS cold_micro, sum(fetch_micro)::text AS fetch_micro, sum(opsub_micro)::text AS opsub_micro
           FROM spend.waste_hour WHERE hour >= ($1::date::timestamp AT TIME ZONE $3) AND hour < ($2::date::timestamp AT TIME ZONE $3)
          GROUP BY client, kind, who, key`, [first, next, this.settings.timeZone]),
      this.pool.query<WasteSpan>(
        `SELECT to_char(min(hour) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:00:00.000"Z"') AS first, to_char(max(hour) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:00:00.000"Z"') AS last,
                count(DISTINCT hour)::int AS hours, coalesce(array_agg(DISTINCT machine) FILTER (WHERE machine IS NOT NULL), '{}') AS machines
           FROM spend.waste_hour WHERE hour >= ($1::date::timestamp AT TIME ZONE $3) AND hour < ($2::date::timestamp AT TIME ZONE $3)`, [first, next, this.settings.timeZone]),
      // What the ledger read in the month: the earliest start and the latest end of the reads that overlap it, each
      // kept inside the month (greatest and least skip a null, so an empty month is tested on its own).
      this.pool.query<{ read_from: string | null; read_to: string | null }>(
        `SELECT CASE WHEN count(*) = 0 THEN NULL ELSE to_char(greatest(min(read_from), $1::date::timestamp AT TIME ZONE $3) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END AS read_from,
                CASE WHEN count(*) = 0 THEN NULL ELSE to_char(least(max(read_to), $2::date::timestamp AT TIME ZONE $3) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END AS read_to
           FROM spend.waste_read WHERE source = $4 AND read_to > ($1::date::timestamp AT TIME ZONE $3) AND read_from < ($2::date::timestamp AT TIME ZONE $3)`,
        [first, next, this.settings.timeZone, WASTE_SOURCE]),
      this.limits(),
    ]);
    const today = this.today();
    return buildMonth({
      month, today, charges: charges.rows, commitments, usage: usage.rows, sources: sources.rows, rates: rates.rows,
      limits,
      waste: buildWaste({ sums: wasteSums.rows, span: { ...(wasteSpan.rows[0] ?? { first: null, last: null, hours: 0, machines: [] }), ...(wasteRead.rows[0] ?? {}) }, now: this.now(), current: month === today.slice(0, 7) }),
      fx: { on: this.fx !== null, source: this.settings.fxUrl ? new URL(this.settings.fxUrl.replace("{date}", "x").replace("{currency}", "x")).hostname : null, error: this.fxError?.message ?? null, unquoted: this.unquoted() },
    });
  }

  /** Usage per day and client over a range (both ends counted), optionally per model: tokens, requests and value. */
  async usage(query: UsageQuery): Promise<UsageView> {
    const sums = await this.pool.query<UsageModelSum>(
      `SELECT day::text AS day, client, billed, currency, provider, model,
              sum(tokens_in)::text AS tokens_in, sum(tokens_out)::text AS tokens_out, sum(tokens_cache_read)::text AS tokens_cache_read,
              sum(tokens_cache_write)::text AS tokens_cache_write, sum(requests)::text AS requests, sum(value_minor)::text AS value_minor
         FROM spend.usage_day
        WHERE day >= $1 AND day <= $2 AND ($3::text IS NULL OR client = $3)
        GROUP BY day, client, billed, currency, provider, model`,
      [query.from, query.to, query.client],
    );
    return buildUsage(query, this.settings.timeZone, sums.rows);
  }

  /** The month's charges as the accountant's CSV: pounds first, then the original amount and the rate that made it. */
  async exportCsv(month: string): Promise<string> {
    const { first, next } = monthBounds(month);
    const rows = (await this.pool.query<ChargeRecord>(`SELECT ${CHARGE_COLS} FROM spend.charge WHERE charged_on >= $1 AND charged_on < $2 ORDER BY charged_on, id`, [first, next])).rows;
    return writeCsv(EXPORT_HEADER, rows.map((r) => [
      r.charged_on, safeText(r.vendor), safeText(r.item), r.kind, safeText(r.client),
      r.gbp_minor === null ? "" : decimalMoney(r.gbp_minor, "GBP"),
      decimalMoney(r.amount_minor, r.currency), r.currency,
      r.fx_rate ?? "", r.fx_date ?? "", r.gbp_minor === null ? "no rate yet" : safeText(r.fx_source),
      safeText(r.source), safeText(r.source_id), safeText(r.note),
    ]));
  }

  /** The newest audit lines, for tests and the CLI. */
  async auditTail(limit = 50): Promise<Array<{ actor: string; action: string; object: string; object_id: string | null }>> {
    return (await this.pool.query("SELECT actor, action, object, object_id FROM spend.audit ORDER BY id DESC LIMIT $1", [limit])).rows;
  }
}

export const EXPORT_HEADER = ["date", "vendor", "item", "kind", "client", "amount_gbp", "amount", "currency", "fx_rate", "fx_date", "fx_source", "source", "source_id", "note"];

// ---------- row writes ----------

/**
 * A commitment row that says cancelling or ended but gives no end day takes the one the ledger holds. Its end day
 * was worked out from the day it was first read, so reading the same file again later must not move it (that would
 * reopen the plan and post a renewal that never happened).
 */
function keepStoredEnd(raw: Record<string, unknown>, row: CommitmentRow, before: Record<string, unknown>): void {
  const given = ["ended_on", "ends_on", "ended", "ends"].some((k) => raw[k] !== undefined && raw[k] !== null && String(raw[k]).trim() !== "");
  if (given || !before.ended_on || (row.state !== "cancelling" && row.state !== "ended")) return;
  row.ended_on = String(before.ended_on);
  if (before.state === "ended" || before.state === "cancelling") row.state = before.state as CommitmentRow["state"];
}

/** The measures a usage row would lower against the ledger's row for the same day, key and model. */
function lowerUsage(before: Record<string, unknown>, row: UsageRow): string[] {
  const fields = ["value_minor", "tokens_in", "tokens_out", "tokens_cache_read", "tokens_cache_write", "requests"] as const;
  return fields.filter((f) => {
    const was = before[f];
    const now = (row as Record<string, unknown>)[f];
    if (was === null || was === undefined || now === null || now === undefined) return false;
    return BigInt(String(now)) < BigInt(String(was));
  }).map((f) => (f === "value_minor" ? "value" : f.replaceAll("_", " ")));
}

async function insertRow(db: Q, object: ObjectName, row: ObjectRow): Promise<Record<string, unknown> & { id: string }> {
  if (object === "commitment") {
    const r = row as CommitmentRow;
    return (await db.query(
      `INSERT INTO spend.commitment (client, source, source_id, note, vendor, item, kind, period, amount_minor, currency, started_on, anchor_on, state, ended_on, usage_key)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING ${COMMITMENT_COLS}`,
      [r.client, r.source, r.source_id, r.note, r.vendor, r.item, r.kind, r.period, r.amount_minor, r.currency, r.started_on, r.anchor_on, r.state, r.ended_on, r.usage_key],
    )).rows[0];
  }
  if (object === "charge") {
    const r = row as ChargeRow;
    const [g, rate, on, src] = gbpAtWrite(r);
    return (await db.query(
      `INSERT INTO spend.charge (client, source, source_id, note, charged_on, vendor, item, kind, amount_minor, currency, gbp_minor, fx_rate, fx_date, fx_source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING ${CHARGE_COLS}`,
      [r.client, r.source, r.source_id, r.note, r.charged_on, r.vendor, r.item, r.kind, r.amount_minor, r.currency, g, rate, on, src],
    )).rows[0];
  }
  const r = row as UsageRow;
  return (await db.query(
    `INSERT INTO spend.usage_day (client, source, source_id, note, day, key, provider, model, tokens_in, tokens_out, tokens_cache_read, tokens_cache_write, requests, value_minor, currency, billed)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING ${USAGE_COLS}`,
    [r.client, r.source, r.source_id, r.note, r.day, r.key, r.provider, r.model, r.tokens_in, r.tokens_out, r.tokens_cache_read, r.tokens_cache_write, r.requests, r.value_minor, r.currency, r.billed],
  )).rows[0];
}

async function updateRow(db: Q, object: ObjectName, id: string, row: ObjectRow): Promise<Record<string, unknown>> {
  if (object === "commitment") {
    const r = row as CommitmentRow;
    return (await db.query(
      `UPDATE spend.commitment SET client=$2, note=$3, vendor=$4, item=$5, kind=$6, period=$7, amount_minor=$8, currency=$9, started_on=$10,
              anchor_on=$11, state=$12, ended_on=$13, usage_key=$14, updated_at=now() WHERE id=$1 RETURNING ${COMMITMENT_COLS}`,
      [id, r.client, r.note, r.vendor, r.item, r.kind, r.period, r.amount_minor, r.currency, r.started_on, r.anchor_on, r.state, r.ended_on, r.usage_key],
    )).rows[0];
  }
  if (object === "charge") {
    const r = row as ChargeRow;
    const [g, rate, on, src] = gbpAtWrite(r);
    // a changed amount, currency or day asks for its rate again; a changed note or client keeps it
    return (await db.query(
      `UPDATE spend.charge SET client=$2, note=$3, charged_on=$4, vendor=$5, item=$6, kind=$7,
              gbp_minor = CASE WHEN amount_minor = $8::bigint AND currency = $9::text AND charged_on = $4::date THEN gbp_minor ELSE $10::bigint END,
              fx_rate = CASE WHEN amount_minor = $8::bigint AND currency = $9::text AND charged_on = $4::date THEN fx_rate ELSE $11::numeric END,
              fx_date = CASE WHEN amount_minor = $8::bigint AND currency = $9::text AND charged_on = $4::date THEN fx_date ELSE $12::date END,
              fx_source = CASE WHEN amount_minor = $8::bigint AND currency = $9::text AND charged_on = $4::date THEN fx_source ELSE $13::text END,
              amount_minor=$8, currency=$9, updated_at=now() WHERE id=$1 RETURNING ${CHARGE_COLS}`,
      [id, r.client, r.note, r.charged_on, r.vendor, r.item, r.kind, r.amount_minor, r.currency, g, rate, on, src],
    )).rows[0];
  }
  const r = row as UsageRow;
  return (await db.query(
    `UPDATE spend.usage_day SET client=$2, note=$3, day=$4, key=$5, provider=$6, model=$7, tokens_in=$8, tokens_out=$9, tokens_cache_read=$10,
            tokens_cache_write=$11, requests=$12, value_minor=$13, currency=$14, billed=$15, updated_at=now() WHERE id=$1 RETURNING ${USAGE_COLS}`,
    [id, r.client, r.note, r.day, r.key, r.provider, r.model, r.tokens_in, r.tokens_out, r.tokens_cache_read, r.tokens_cache_write, r.requests, r.value_minor, r.currency, r.billed],
  )).rows[0];
}
