// The one impure part: a house's Atlas folder read into one model. The block only reads the folder; the house keeps it.
//   atlas.json      { name, timeZone, client }  (missing: "Atlas", UTC, no client)
//   GOALS.md        the goal tree
//   records.json    rows: an array, or { records: [...] }; plus every records/*.json, each an array; all merged
//   usage.json      optional: the spend block's usage answer ({ days: [...] })
//   now.json, branches.json, checks.json   optional: the tracking parts (src/track.ts)
// A file that is missing, unreadable, too big or not what it should be is a named state, never a throw. Each file is
// parsed again only when its mtime or size changes; the model is rebuilt only when one of them did.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { parseGoals, type GoalTree } from "./goals.ts";
import { knownZone, rowSet, type RowSet } from "./rows.ts";
import { usageDays, type TokenDay } from "./usage.ts";
import { branchesFile, checksFile, nowFile, type Track, type TrackFile } from "./track.ts";

export type FileState =
  | { state: "ok" }
  | { state: "missing" }
  | { state: "unreadable"; why: string }
  | { state: "invalid"; why: string }
  | { state: "too_big"; why: string };

export type AtlasConfig = { name: string; timeZone: string; client: string | null };
export type FolderState =
  | { state: "unset" }
  | { state: "missing"; name: string }
  | { state: "unreadable"; name: string; why: string }
  | { state: "ok"; name: string };

export type House = {
  folder: FolderState;
  config: AtlasConfig & { file: FileState; zoneUnknown: string | null };
  goals: { file: FileState; tree: GoalTree | null };
  records: {
    /** True when the folder has records.json or any records/*.json. */
    found: boolean;
    files: Array<{ file: string; state: FileState; rows: number }>;
    set: RowSet;
  };
  usage: { file: FileState; days: TokenDay[]; skipped: number };
  /** The tracking parts, each its file's state and its parsed value. */
  track: Track;
};

export const DEFAULT_CONFIG: AtlasConfig = { name: "Atlas", timeZone: "UTC", client: null };
const MB = 1024 * 1024;
const LIMIT = { records: 20 * MB, text: 2 * MB };
/** The rows a house's records files may hold in all; a file that would pass it is too big, and its rows are not drawn. */
export const MAX_ROWS = 20_000;
const MISSING: FileState = { state: "missing" };

const why = (error: unknown): string => {
  const code = (error as { code?: unknown })?.code;
  if (code === "EACCES" || code === "EPERM") return "permission denied";
  if (code === "EISDIR") return "it is a folder, not a file";
  if (code === "ENOTDIR") return "a part of its path is not a folder";
  if (code === "ELOOP") return "a link loop";
  return typeof code === "string" ? code : "it could not be read";
};

type Raw = { state: FileState; text: string | null; stamp: string };
/** A file's text, or its state. The stamp (mtime and size) says when it changed. */
function readText(path: string, limit: number): Raw {
  let st;
  try {
    st = statSync(path);
  } catch (error) {
    const code = (error as { code?: unknown })?.code;
    return code === "ENOENT" || code === "ENOTDIR" ? { state: MISSING, text: null, stamp: "missing" } : { state: { state: "unreadable", why: why(error) }, text: null, stamp: "unreadable" };
  }
  const stamp = `${st.mtimeMs}:${st.size}`;
  if (st.isDirectory()) return { state: { state: "unreadable", why: "it is a folder, not a file" }, text: null, stamp };
  if (st.size > limit) return { state: { state: "too_big", why: `${Math.round(st.size / MB)} MB, over the ${Math.round(limit / MB)} MB a file may hold` }, text: null, stamp };
  try {
    return { state: { state: "ok" }, text: readFileSync(path, "utf8"), stamp };
  } catch (error) {
    return { state: { state: "unreadable", why: why(error) }, text: null, stamp };
  }
}

function json(text: string): { ok: true; value: unknown } | { ok: false; why: string } {
  try {
    return { ok: true, value: JSON.parse(text.replace(/^﻿/, "")) };
  } catch {
    return { ok: false, why: "it is not JSON" };
  }
}

/** Rows a records file holds: an array, or { records: [...] }. */
function rowsOf(value: unknown): unknown[] | null {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && Array.isArray((value as { records?: unknown }).records)) return (value as { records: unknown[] }).records;
  return null;
}

function config(raw: Raw): House["config"] {
  if (raw.text === null) return { ...DEFAULT_CONFIG, file: raw.state, zoneUnknown: null };
  const parsed = json(raw.text);
  if (!parsed.ok) return { ...DEFAULT_CONFIG, file: { state: "invalid", why: parsed.why }, zoneUnknown: null };
  const v = parsed.value;
  if (!v || typeof v !== "object" || Array.isArray(v)) return { ...DEFAULT_CONFIG, file: { state: "invalid", why: "it is not a JSON object" }, zoneUnknown: null };
  const o = v as Record<string, unknown>;
  const name = typeof o.name === "string" && o.name.trim() ? o.name.trim().slice(0, 80) : DEFAULT_CONFIG.name;
  const zone = typeof o.timeZone === "string" ? o.timeZone.trim() : "";
  const client = typeof o.client === "string" && o.client.trim() ? o.client.trim() : null;
  return {
    name,
    timeZone: knownZone(zone) ? zone : DEFAULT_CONFIG.timeZone,
    client,
    file: { state: "ok" },
    zoneUnknown: zone && !knownZone(zone) ? zone.slice(0, 60) : null,
  };
}

export type AtlasReader = { dir: string | null; read(): House };

/** A reader for one folder (null: no folder set). `read()` is cheap while nothing in the folder changes. */
export function atlasReader(dir: string | null): AtlasReader {
  let last: { sig: string; house: House } | null = null;
  const files = new Map<string, { stamp: string; value: unknown }>();
  /** A file's parsed value, parsed again only when its stamp changes. */
  const parsed = <T>(path: string, raw: Raw, parse: (raw: Raw) => T): T => {
    const hit = files.get(path);
    if (hit && hit.stamp === raw.stamp && raw.state.state === "ok") return hit.value as T;
    const value = parse(raw);
    if (raw.state.state === "ok") files.set(path, { stamp: raw.stamp, value });
    return value;
  };
  const empty = (folder: FolderState): House => ({
    folder,
    config: { ...DEFAULT_CONFIG, file: MISSING, zoneUnknown: null },
    goals: { file: MISSING, tree: null },
    records: { found: false, files: [], set: { rows: [], leftOut: [], duplicates: 0, read: 0 } },
    usage: { file: MISSING, days: [], skipped: 0 },
    track: { now: { file: MISSING, value: null }, branches: { file: MISSING, value: null }, checks: { file: MISSING, value: null } },
  });
  return {
    dir,
    read(): House {
      if (!dir) return empty({ state: "unset" });
      const name = basename(dir);
      try {
        if (!statSync(dir).isDirectory()) return empty({ state: "unreadable", name, why: "it is a file, not a folder" });
      } catch (error) {
        const code = (error as { code?: unknown })?.code;
        return empty(code === "ENOENT" || code === "ENOTDIR" ? { state: "missing", name } : { state: "unreadable", name, why: why(error) });
      }
      let listed: string[] = [];
      let listState: FileState = MISSING;
      try {
        listed = readdirSync(join(dir, "records")).filter((f) => f.endsWith(".json")).sort();
        listState = { state: "ok" };
      } catch (error) {
        const code = (error as { code?: unknown })?.code;
        if (code !== "ENOENT" && code !== "ENOTDIR") listState = { state: "unreadable", why: why(error) };
      }
      const raws = {
        config: readText(join(dir, "atlas.json"), LIMIT.text),
        goals: readText(join(dir, "GOALS.md"), LIMIT.text),
        records: readText(join(dir, "records.json"), LIMIT.records),
        usage: readText(join(dir, "usage.json"), LIMIT.text),
        now: readText(join(dir, "now.json"), LIMIT.text),
        branches: readText(join(dir, "branches.json"), LIMIT.text),
        checks: readText(join(dir, "checks.json"), LIMIT.text),
        more: listed.map((f) => ({ file: `records/${f}`, raw: readText(join(dir, "records", f), LIMIT.records) })),
      };
      const sig = JSON.stringify([raws.config.stamp, raws.goals.stamp, raws.records.stamp, raws.usage.stamp, raws.now.stamp, raws.branches.stamp, raws.checks.stamp, listState.state, raws.more.map((m) => [m.file, m.raw.stamp])]);
      if (last && last.sig === sig) return last.house;

      const cfg = parsed(join(dir, "atlas.json"), raws.config, config);
      // Records: each file's rows, or its state.
      const recordFiles: House["records"]["files"] = [];
      const rowFiles: Array<{ file: string; rows: unknown[] }> = [];
      let total = 0;
      const take = (file: string, raw: Raw) => {
        if (raw.text === null) {
          if (raw.state.state !== "missing") recordFiles.push({ file, state: raw.state, rows: 0 });
          return;
        }
        const rows = parsed(join(dir, file), raw, (r) => {
          const p = json(r.text!);
          if (!p.ok) return { state: { state: "invalid", why: p.why } as FileState, rows: null };
          const list = rowsOf(p.value);
          return list ? { state: { state: "ok" } as FileState, rows: list } : { state: { state: "invalid", why: "it holds no list of rows" } as FileState, rows: null };
        });
        const n = rows.rows?.length ?? 0;
        if (rows.rows && total + n > MAX_ROWS) {
          recordFiles.push({ file, state: { state: "too_big", why: `its ${n.toLocaleString("en-GB")} rows would pass the ${MAX_ROWS.toLocaleString("en-GB")} the Atlas draws in all` }, rows: n });
          return;
        }
        total += n;
        recordFiles.push({ file, state: rows.state, rows: n });
        if (rows.rows) rowFiles.push({ file, rows: rows.rows });
      };
      take("records.json", raws.records);
      if (listState.state === "unreadable") recordFiles.push({ file: "records/", state: listState, rows: 0 });
      for (const m of raws.more) take(m.file, m.raw);
      const set = rowSet(rowFiles);

      // Goals: a goal's owner may be anyone the rows name.
      const owners = [...new Set(set.rows.map((r) => r.ownerName).filter((n): n is string => !!n))];
      const goals: House["goals"] = raws.goals.text === null
        ? { file: raws.goals.state, tree: null }
        : { file: { state: "ok" }, tree: parseGoals(raws.goals.text, { owners }) };

      let usage: House["usage"] = { file: raws.usage.state, days: [], skipped: 0 };
      if (raws.usage.text !== null) {
        const u = parsed(join(dir, "usage.json"), raws.usage, (r) => {
          const p = json(r.text!);
          return p.ok ? p.value : { __invalid: p.why };
        }) as unknown;
        const bad = (u as { __invalid?: string })?.__invalid;
        const days = bad ? null : usageDays(u, { client: cfg.client });
        usage = bad ? { file: { state: "invalid", why: bad }, days: [], skipped: 0 }
          : !days!.ok ? { file: { state: "invalid", why: days!.why }, days: [], skipped: 0 }
          : { file: { state: "ok" }, days: days!.days, skipped: days!.skipped };
      }

      // The tracking files: each parsed when it changes; a file that is not JSON is its own state.
      const tracked = <T>(file: string, raw: Raw, read: (v: unknown) => T): TrackFile<T> => {
        if (raw.text === null) return { file: raw.state, value: null };
        return parsed(join(dir, file), raw, (r) => {
          const p = json(r.text!);
          return p.ok ? { file: { state: "ok" } as FileState, value: read(p.value) } : { file: { state: "invalid", why: p.why } as FileState, value: null };
        });
      };
      const house: House = {
        folder: { state: "ok", name },
        config: cfg,
        goals,
        records: { found: raws.records.state.state !== "missing" || raws.more.length > 0, files: recordFiles, set },
        usage,
        track: { now: tracked("now.json", raws.now, nowFile), branches: tracked("branches.json", raws.branches, branchesFile), checks: tracked("checks.json", raws.checks, checksFile) },
      };
      last = { sig, house };
      return house;
    },
  };
}
