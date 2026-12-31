// One table's live data: its fields, every row (first page at once, the rest streamed in), its saved views, and the
// SSE stream that keeps two people's screens in step. Edits are optimistic and versioned; a 409 reloads the row.
import { sheetWords } from "./words.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SheetRecord, SheetTable, SheetView } from "../src/contracts/sheets.ts";
import { ApiError, type Api } from "./lib.ts";

export type LiveState = "connecting" | "live" | "offline";
export type TableData = {
  table: SheetTable | null;
  records: SheetRecord[];
  views: SheetView[];
  total: number;
  loading: boolean;
  /** Rows still streaming in after the first page. */
  loadingMore: boolean;
  error: ApiError | null;
  live: LiveState;
  /** Who else just changed something (cleared after a few seconds). */
  lastRemote: string | null;
};

const PAGE = 200;

export function useTable(api: Api, tableId: string | null) {
  const [state, setState] = useState<TableData>({ table: null, records: [], views: [], total: 0, loading: true, loadingMore: false, error: null, live: "connecting", lastRemote: null });
  const generation = useRef(0);
  const recordsRef = useRef<SheetRecord[]>([]);
  recordsRef.current = state.records;

  const load = useCallback(async () => {
    if (!tableId) return;
    const gen = ++generation.current;
    setState((s) => ({ ...s, loading: s.table?.id !== tableId, error: null }));
    try {
      const [table, views, first] = await Promise.all([
        api.get<SheetTable>(`/tables/${tableId}`),
        api.get<SheetView[]>(`/tables/${tableId}/views`),
        api.page<{ records: SheetRecord[]; totalCount: number }>(`/tables/${tableId}/records?limit=${PAGE}`),
      ]);
      if (gen !== generation.current) return;
      let records = first.data.records;
      let cursor = first.meta.nextCursor;
      setState((s) => ({ ...s, table, views, records, total: first.data.totalCount, loading: false, loadingMore: Boolean(cursor) }));
      while (cursor) {
        const next = await api.page<{ records: SheetRecord[]; totalCount: number }>(`/tables/${tableId}/records?limit=${PAGE}&cursor=${cursor}`);
        if (gen !== generation.current) return;
        records = records.concat(next.data.records);
        cursor = next.meta.nextCursor;
        const done = !cursor;
        const snapshot = records;
        setState((s) => ({ ...s, records: snapshot, total: next.data.totalCount, loadingMore: !done }));
      }
    } catch (error) {
      if (gen !== generation.current) return;
      setState((s) => ({ ...s, loading: false, loadingMore: false, error: error instanceof ApiError ? error : new ApiError(0, "UNKNOWN", String(error)) }));
    }
  }, [api, tableId]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Put rows the server returned in place (newer versions win; a row no longer there is removed). */
  const merge = useCallback((rows: SheetRecord[], removed: string[] = []) => {
    setState((s) => {
      const byId = new Map(rows.map((row) => [row.id, row]));
      const gone = new Set(removed);
      const seen = new Set<string>();
      const next: SheetRecord[] = [];
      for (const row of s.records) {
        if (gone.has(row.id)) continue;
        const fresh = byId.get(row.id);
        seen.add(row.id);
        next.push(fresh && fresh.version >= row.version ? fresh : row);
      }
      for (const row of rows) if (!seen.has(row.id) && !gone.has(row.id)) next.push(row);
      const delta = next.length - s.records.length;
      return { ...s, records: next, total: Math.max(0, s.total + delta) };
    });
  }, []);

  // Live updates: re-read changed rows with this person's own rights.
  useEffect(() => {
    if (!tableId || typeof EventSource === "undefined") return;
    let closed = false;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let clear: ReturnType<typeof setTimeout> | null = null;
    const open = () => {
      source = new EventSource(`${api.base}/tables/${tableId}/events?workbook=1`, { withCredentials: true });
      setState((s) => ({ ...s, live: "connecting" }));
      source.addEventListener("ready", () => setState((s) => ({ ...s, live: "live" })));
      source.addEventListener("reload", () => void load());
      source.addEventListener("change", (event) => {
        const data = JSON.parse((event as MessageEvent).data) as { kind: string; mine: boolean; more: boolean; records: Array<{ id: string; op: string; version: number | null }> };
        if (data.kind === "table" || data.more) {
          void load();
          return;
        }
        if (recordsRef.current.some(r => r._formulas)) void load();
        const have = new Map(recordsRef.current.map((r) => [r.id, r.version]));
        const removed = data.records.filter((r) => r.op === "delete").map((r) => r.id);
        const stale = data.records.filter((r) => r.op !== "delete" && (have.get(r.id) ?? 0) < (r.version ?? 0));
        if (removed.length) merge([], removed);
        if (stale.length) {
          void Promise.all(stale.map((r) => api.get<SheetRecord>(`/tables/${tableId}/records/${r.id}`).catch(() => null)))
            .then((rows) => merge(rows.filter((row): row is SheetRecord => Boolean(row))));
        }
        if (!data.mine && (removed.length || stale.length)) {
          setState((s) => ({ ...s, lastRemote: sheetWords("Vừa có người khác sửa bảng này") }));
          if (clear) clearTimeout(clear);
          clear = setTimeout(() => setState((s) => ({ ...s, lastRemote: null })), 4000);
        }
      });
      source.onerror = () => {
        source?.close();
        if (closed) return;
        setState((s) => ({ ...s, live: "offline" }));
        retry = setTimeout(() => {
          if (!closed) {
            open();
            void load(); // anything missed while offline
          }
        }, 3000);
      };
    };
    open();
    return () => {
      closed = true;
      source?.close();
      if (retry) clearTimeout(retry);
      if (clear) clearTimeout(clear);
    };
  }, [api, tableId, load, merge]);

  return { ...state, reload: load, merge, setViews: (views: SheetView[]) => setState((s) => ({ ...s, views })) };
}
