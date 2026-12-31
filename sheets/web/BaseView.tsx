// One base: its tables as tabs, the view bar (saved views, filter, sort, group, hidden fields, search), the grid, the
// row drawer and the field editor. Bands: glance (name, live state, counts) → work (bar + grid) → detail (drawer).
import { sheetLocale, sheetWords } from "./words.ts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownAZ, ArrowLeft, ArrowUpAZ, Download, RefreshCw, EyeOff, Filter, Group as GroupIcon, Layers, MoreHorizontal, Plus, Redo2, Search, Trash2, Undo2, X,
} from "lucide-react";
import type { SheetColumn, SheetPerson, SheetRecord, SheetSavedViewState, SheetTable, SheetView } from "../src/contracts/sheets.ts";
import { columnLetter } from "../src/contracts/excel.ts";
import { SheetGrid, type CellChange, type GridRow } from "./Grid.tsx";
import { RecordDrawer } from "./Drawer.tsx";
import { FieldDialog } from "./FieldDialog.tsx";
import { ApiError, FILTER_OPERATORS, compareValues, filterRecords, groupRecords, parseTyped, sayError, searchRecords, sortValue, type Api, type People } from "./lib.ts";
import { useTable } from "./useTable.ts";
import { CalendarView, FormView, GalleryView, KanbanView, LAYOUTS } from "./Layouts.tsx";
import type { Me } from "./index.tsx";
import { readyLayout } from './layout-state.ts';

type Props = { api: Api; me: Me; baseId: string; baseName: string; tableId: string | null; viewId: string | null; tables: SheetTable[] | null; tablesError: string | null; loadTables(): Promise<void>; go(next: { table?: string | null; view?: string | null; base?: string | null }): void };
type Toast = { text: string; tone: "ok" | "crit" | "info" } | null;
const EMPTY_STATE: SheetSavedViewState = { sorts: [], hiddenFields: [], filters: [], groupBy: null, layout: "grid", stackBy: null, dateField: null, coverField: null };

function useHeight(ref: React.RefObject<HTMLElement | null>) {
  const [height, setHeight] = useState(480);
  useEffect(() => {
    const update = () => {
      const top = ref.current?.getBoundingClientRect().top ?? 200;
      setHeight(Math.max(320, Math.round(window.innerHeight - top - 16)));
    };
    update();
    window.addEventListener("resize", update);
    const t = setTimeout(update, 50);
    return () => {
      window.removeEventListener("resize", update);
      clearTimeout(t);
    };
  }, [ref]);
  return height;
}

function Popover({ at, onClose, children, label }: { at: { x: number; y: number }; onClose(): void; children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    setTimeout(() => window.addEventListener("mousedown", away), 0);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  const left = Math.max(8, Math.min(at.x, window.innerWidth - 328));
  return <div ref={ref} className="sb-popover" role="dialog" aria-label={label} style={{ left, top: at.y + 4 }}>{children}</div>;
}

export function BaseView({ api, me, baseId, baseName, tableId, viewId, tables, tablesError, loadTables, go }: Props) {
  const [people, setPeople] = useState<SheetPerson[]>([]);
  const activeId = tableId ?? tables?.[0]?.id ?? null;
  const data = useTable(api, activeId);
  const table = data.table;
  const view: SheetView | undefined = data.views.find((v) => v.id === viewId) ?? data.views[0];
  const [state, setState] = useState<SheetSavedViewState>(EMPTY_STATE);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<Toast>(null);
  const [drawer, setDrawer] = useState<{ id: string; focus?: string } | null>(null);
  const [field, setField] = useState<{ column: SheetColumn | null } | null>(null);
  const [menu, setMenu] = useState<{ kind: "header"; column: SheetColumn; at: { x: number; y: number } } | { kind: "filter" | "sort" | "group" | "hide" | "export"; at: { x: number; y: number } } | null>(null);
  const [selected, setSelected] = useState<SheetRecord[]>([]);
  const [saving, setSaving] = useState(0);
  const gridBox = useRef<HTMLDivElement>(null);
  const height = useHeight(gridBox);
  const widthsKey = `sheets.widths.${activeId}`;
  const [widths, setWidths] = useState<Record<string, number>>({});
  const say = useCallback((text: string, tone: "ok" | "crit" | "info" = "info") => {
    setToast({ text, tone });
    setTimeout(() => setToast((t) => (t?.text === text ? null : t)), tone === "crit" ? 6000 : 3000);
  }, []);

  useEffect(() => {
    void api.put(`/bases/${baseId}/me`, { opened: true }).catch(() => undefined);
    void api.get<SheetPerson[]>("/people").then(setPeople, () => undefined);
  }, [api, baseId]);
  useEffect(() => setState(readyLayout(view ? view.state : EMPTY_STATE, table?.columns ?? [])), [view, table]);
  useEffect(() => {
    try {
      setWidths(JSON.parse(localStorage.getItem(widthsKey) ?? "{}"));
    } catch {
      setWidths({});
    }
  }, [widthsKey]);

  const peopleMap: People = useMemo(() => new Map(people.map((p) => [p.id, p.name])), [people]);

  // A view change is saved to the shared view (staff and up); a reader keeps it on this screen only.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const changeView = (input: SheetSavedViewState) => {
    const next = { ...input };
    for (const key of ["stackBy", "dateField", "coverField"] as const) {
      if (input[key] === state[key]) next[key] = view?.state[key] ?? null;
    }
    setState(readyLayout(input, table?.columns ?? []));
    if (!view || !me.can.write || !table) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      api.patch<SheetView>(`/tables/${table.id}/views/${view.id}`, { state: next })
        .then((saved) => data.setViews(data.views.map((v) => (v.id === saved.id ? saved : v))), (e) => say(sayError(e), "crit"));
    }, 400);
  };
  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, [activeId, view?.id]);

  const columns = useMemo(() => (table ? table.columns.filter((c) => !state.hiddenFields.includes(c.key)) : []), [table, state.hiddenFields]);
  const shown = useMemo(() => {
    if (!table) return [] as SheetRecord[];
    let rows = filterRecords(data.records, table, state.filters, peopleMap);
    rows = searchRecords(rows, table, search, peopleMap);
    const sorts = state.sorts.map((s) => ({ s, column: table.columns.find((c) => c.key === s.fieldKey) })).filter((x) => x.column);
    if (sorts.length) {
      rows = [...rows].sort((a, b) => {
        for (const { s, column } of sorts) {
          const d = compareValues(sortValue(column!, a[column!.key], peopleMap), sortValue(column!, b[column!.key], peopleMap));
          if (d) return s.direction === "asc" ? d : -d;
        }
        return 0;
      });
    }
    return rows;
  }, [table, data.records, state.filters, state.sorts, search, peopleMap]);
  const gridRows: GridRow[] = useMemo(() => {
    const groupColumn = table?.columns.find((c) => c.key === state.groupBy);
    if (!groupColumn) return shown.map((record) => ({ kind: "record" as const, record }));
    return groupRecords(shown, groupColumn, peopleMap).flatMap((group) => [{ kind: "group" as const, group }, ...group.records.map((record) => ({ kind: "record" as const, record }))]);
  }, [shown, table, state.groupBy, peopleMap]);

  const layoutProps = table ? {
    table, columns, records: shown, people: peopleMap, canWrite: me.can.write, state, onState: changeView,
    onCreateField: me.can.manage ? async (type: "select" | "date") => {
      await busy(async () => {
        await api.post(`/tables/${table.id}/columns`, { label: type === "select" ? sheetWords("Trạng thái") : sheetWords("Ngày"), type,
          ...(type === "select" ? { options: [{ value: "todo", label: sheetWords("Cần làm") }, { value: "doing", label: sheetWords("Đang làm") }, { value: "done", label: sheetWords("Hoàn tất") }] } : {}) });
        await loadTables();
      });
    } : undefined,
    onOpen: (record: SheetRecord) => setDrawer({ id: record.id }),
  } : null!;

  const busy = async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    setSaving((n) => n + 1);
    try {
      return await work();
    } catch (e) {
      if (e instanceof ApiError && e.code === "SHEETS_VERSION_CONFLICT") void data.reload();
      say(sayError(e), "crit");
      return undefined;
    } finally {
      void data.reload();
      setSaving((n) => n - 1);
    }
  };

  /** Typed, pasted and filled cells: one batch edit (and one batch create for rows past the end), one undo. */
  const onChange = (changes: CellChange[], extra: Array<Record<string, string>>) => {
    if (!table) return;
    const byRecord = new Map<string, { record: SheetRecord; values: Record<string, unknown> }>();
    const problems: string[] = [];
    for (const change of changes) {
      try {
        const value = change.column.type === "boolean" ? change.text === "1" || parseTyped(change.column, change.text) === true : parseTyped(change.column, change.text);
        const entry = byRecord.get(change.record.id) ?? { record: change.record, values: {} };
        entry.values[change.column.key] = value;
        byRecord.set(change.record.id, entry);
      } catch (e) {
        problems.push((e as Error).message);
      }
    }
    const fresh: Array<{ values: Record<string, unknown> }> = [];
    for (const row of extra) {
      const values: Record<string, unknown> = {};
      for (const [key, text] of Object.entries(row)) {
        const column = table.columns.find((c) => c.key === key)!;
        try {
          values[key] = parseTyped(column, text);
        } catch (e) {
          problems.push((e as Error).message);
        }
      }
      fresh.push({ values });
    }
    if (problems.length) say(problems.slice(0, 2).join(" · ") + (problems.length > 2 ? ` (+${problems.length - 2})` : ""), "crit");
    const edits = [...byRecord.values()];
    if (edits.length) {
      data.merge(edits.map((e) => ({ ...e.record, ...e.values })));
      void busy(async () => {
        for (let i = 0; i < edits.length; i += 500) {
          const part = edits.slice(i, i + 500);
          data.merge(await api.patch<SheetRecord[]>(`/tables/${table.id}/records`, { records: part.map((e) => ({ id: e.record.id, version: e.record.version, values: e.values })) }));
        }
      });
    }
    if (fresh.length) {
      void busy(async () => {
        for (let i = 0; i < fresh.length; i += 500) data.merge(await api.post<SheetRecord[]>(`/tables/${table.id}/records/batch`, { records: fresh.slice(i, i + 500) }));
        say(sheetWords("Đã thêm {count} dòng", { count: fresh.length }), "ok");
      });
    }
  };

  const addRow = () => table && void busy(async () => {
    const record = await api.post<SheetRecord>(`/tables/${table.id}/records`, { values: {} });
    data.merge([record]);
  });
  const deleteRows = (rows: SheetRecord[]) => table && rows.length && void busy(async () => {
    await api.post(`/tables/${table.id}/records/delete`, { records: rows.map((r) => ({ id: r.id, version: r.version })) });
    data.merge([], rows.map((r) => r.id));
    setSelected([]);
    setDrawer(null);
    say(sheetWords("Đã xoá {count} dòng · Hoàn tác để lấy lại", { count: rows.length }), "info");
  });
  const undo = useCallback(() => table && void busy(async () => {
    const result = await api.post<{ undone: number; records: SheetRecord[] }>(`/tables/${table.id}/undo`);
    data.merge(result.records);
    if (data.live !== "live") void data.reload();
    say(sheetWords("Đã hoàn tác {count} thay đổi", { count: result.undone }), "ok");
  }), [table, api, data, say]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && !target.isContentEditable && me.can.write) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, me.can.write]);

  const anchor = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: r.left, y: r.bottom };
  };
  const newTable = () => void busy(async () => {
    const name = window.prompt(sheetWords("Tên bảng mới"), sheetWords("Bảng mới"));
    if (!name?.trim()) return;
    const made = await api.post<SheetTable>("/tables", { labelSingular: name.trim(), labelPlural: name.trim(), baseId });
    await loadTables();
    go({ table: made.id, view: null });
  });
  const renameTable = () => table && void busy(async () => {
    const name = window.prompt(sheetWords("Đổi tên bảng"), table.labelPlural);
    if (!name?.trim() || name.trim() === table.labelPlural) return;
    await api.patch(`/tables/${table.id}`, { labelPlural: name.trim(), labelSingular: name.trim() });
    await loadTables();
    void data.reload();
  });
  const deleteTable = () => table && void busy(async () => {
    if (!window.confirm(sheetWords('Xoá bảng "{table}" và {count} dòng của nó?', { table: table.labelPlural, count: data.total }))) return;
    await api.del(`/tables/${table.id}`);
    await loadTables();
    go({ table: null, view: null });
  });
  const newView = () => table && void busy(async () => {
    const name = window.prompt(sheetWords("Tên chế độ xem"), sheetWords("Chế độ xem mới"));
    if (!name?.trim()) return;
    const made = await api.post<SheetView>(`/tables/${table.id}/views`, { name: name.trim(), state });
    data.setViews([...data.views, made]);
    go({ view: made.id });
  });
  const drawerRecord = drawer ? data.records.find((r) => r.id === drawer.id) : undefined;

  if (tablesError) {
    return <div className="sb-state sb-state-crit" role="alert"><p>{tablesError}</p><button type="button" className="sb-btn" onClick={() => void loadTables()}>{sheetWords("Thử lại")}</button></div>;
  }

  const liveLabel = data.live === "live" ? sheetWords("Trực tiếp") : data.live === "connecting" ? sheetWords("Đang kết nối") : sheetWords("Mất kết nối — dữ liệu có thể cũ");
  return (
    <div className="sb-base">
      <header className="sb-glance" data-band="">
        <button type="button" className="sb-icon-btn" onClick={() => go({ base: null, table: null, view: null })} aria-label={sheetWords("Về danh sách base")}><ArrowLeft size={18} /></button>
        <div className="sb-glance-title">
          <h1>{baseName}</h1>
          <p className="sb-note">
            <span className={`sb-live sb-live-${data.live}`} aria-live="polite"><span className="sb-dot" aria-hidden="true" />{liveLabel}</span>
            {table ? <> · {sheetWords("{count} dòng", { count: data.total.toLocaleString(sheetLocale()) })}{data.loadingMore ? sheetWords(" (đang tải {count})", { count: data.records.length.toLocaleString(sheetLocale()) }) : ""}</> : null}
            {saving ? sheetWords(" · Đang lưu…") : ""}
            {data.lastRemote ? <> · <span className="sb-remote">{data.lastRemote}</span></> : null}
          </p>
        </div>
      </header>

      <nav className="sb-tables" aria-label={sheetWords("Các bảng")}>
        {(tables ?? []).map((t) => (
          <button key={t.id} type="button" className={t.id === activeId ? "sb-table-tab is-on" : "sb-table-tab"} aria-current={t.id === activeId ? "page" : undefined}
            onClick={() => go({ table: t.id, view: null })} title={t.labelPlural} onDoubleClick={() => me.can.manage && t.id === activeId && renameTable()}>{t.labelPlural}</button>
        ))}
        {me.can.manage ? <button type="button" className="sb-table-tab sb-add" onClick={newTable} aria-label={sheetWords("Thêm bảng")}><Plus size={16} /> {sheetWords("Bảng")}</button> : null}
        {me.can.manage && me.erpBase && baseName === me.erpBaseName ? (
          <button type="button" className="sb-btn sb-btn-quiet sb-erp-refresh" title={sheetWords("Chép lại các danh sách từ ERP; cột bạn thêm được giữ nguyên")}
            onClick={() => void busy(async () => {
              const result = await api.post<{ tables: Array<{ name: string; added: number; updated: number; removed: number }> }>("/erp/sync");
              await loadTables();
              void data.reload();
              say(result.tables.map((t) => `${t.name}: +${t.added} ~${t.updated} −${t.removed}`).join(" · "), "ok");
            })}><RefreshCw size={16} />{sheetWords("Làm mới từ ERP")}</button>
        ) : null}
      </nav>

      <div className="sb-bar" role="toolbar" aria-label={sheetWords("Chế độ xem")}>
        <select className="sb-input sb-view-select" value={view?.id ?? ""} onChange={(e) => go({ view: e.target.value })} aria-label={sheetWords("Chế độ xem")}>
          {data.views.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </select>
        {me.can.write ? <button type="button" className="sb-btn sb-btn-quiet" onClick={newView} title={sheetWords("Thêm chế độ xem")} aria-label={sheetWords("Thêm chế độ xem")}><Layers size={16} /><span className="sb-sr">{sheetWords("Thêm chế độ xem")}</span></button> : null}
        <span className="sb-layouts" role="radiogroup" aria-label={sheetWords("Kiểu hiển thị")}>
          {LAYOUTS.map((l) => (
            <button key={l.value} type="button" role="radio" aria-checked={state.layout === l.value} className={state.layout === l.value ? "sb-layout-btn is-on" : "sb-layout-btn"}
              onClick={() => changeView({ ...state, layout: l.value })}>{sheetWords(l.label)}</button>
          ))}
        </span>
        <span className="sb-sep" />
        <button type="button" className={state.filters.length ? "sb-btn sb-btn-quiet is-on" : "sb-btn sb-btn-quiet"} onClick={(e) => setMenu({ kind: "filter", at: anchor(e) })}><Filter size={16} />{sheetWords("Lọc")}{state.filters.length ? ` ${state.filters.length}` : ""}</button>
        <button type="button" className={state.sorts.length ? "sb-btn sb-btn-quiet is-on" : "sb-btn sb-btn-quiet"} onClick={(e) => setMenu({ kind: "sort", at: anchor(e) })}><ArrowDownAZ size={16} />{sheetWords("Sắp xếp")}{state.sorts.length ? ` ${state.sorts.length}` : ""}</button>
        <button type="button" className={state.groupBy ? "sb-btn sb-btn-quiet is-on" : "sb-btn sb-btn-quiet"} onClick={(e) => setMenu({ kind: "group", at: anchor(e) })}><GroupIcon size={16} />{sheetWords("Nhóm")}</button>
        <button type="button" className={state.hiddenFields.length ? "sb-btn sb-btn-quiet is-on" : "sb-btn sb-btn-quiet"} onClick={(e) => setMenu({ kind: "hide", at: anchor(e) })}><EyeOff size={16} /><span className="sb-hide-sm">{sheetWords("Ẩn trường")}{state.hiddenFields.length ? ` ${state.hiddenFields.length}` : ""}</span></button>
        <label className="sb-search"><Search size={16} aria-hidden="true" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={sheetWords("Tìm trong bảng")} aria-label={sheetWords("Tìm trong bảng")} /></label>
        <button type="button" className="sb-btn sb-mobile-tools" aria-label={sheetWords('Công cụ bảng')} onClick={e => setMenu({ kind:'export', at:anchor(e) })}><MoreHorizontal size={18} /></button>
        <span className="sb-grow" />
        {selected.length === 1 ? <button type="button" className="sb-btn sb-btn-quiet" onClick={() => setDrawer({ id: selected[0]!.id })}>{sheetWords("Mở dòng")}</button> : null}
        {selected.length && me.can.write ? <button type="button" className="sb-btn sb-btn-quiet sb-crit" onClick={() => deleteRows(selected)}><Trash2 size={16} />{sheetWords("Xoá")} {selected.length}</button> : null}
        {me.can.write ? <button type="button" className="sb-btn sb-btn-quiet" onClick={undo} title={sheetWords("Hoàn tác thay đổi cuối của bạn (⌘Z)")}><Undo2 size={16} /><span className="sb-hide-sm">{sheetWords("Hoàn tác")}</span></button> : null}
        <button type="button" className="sb-btn sb-btn-quiet" onClick={(e) => setMenu({ kind: "export", at: anchor(e) })}><Download size={16} /><span className="sb-hide-sm">{sheetWords("Xuất")}</span></button>
        {me.can.manage && table ? <button type="button" className="sb-btn sb-btn-primary" onClick={() => setField({ column: null })}><Plus size={16} />{sheetWords("Trường")}</button> : null}
      </div>

      <div className="sb-work">
        <div ref={gridBox} className="sb-grid-box">
          {data.loading || !tables ? (
            <div className="sb-skeleton" style={{ height }} aria-busy="true" aria-label={sheetWords("Đang tải bảng")}>{Array.from({ length: 12 }, (_, i) => <span key={i} />)}</div>
          ) : data.error ? (
            <div className="sb-state sb-state-crit" role="alert"><p>{sayError(data.error)}</p><button type="button" className="sb-btn" onClick={() => void data.reload()}>{sheetWords("Thử lại")}</button></div>
          ) : !table ? (
            <div className="sb-state"><p>{sheetWords("Base này chưa có bảng.")}</p>{me.can.manage ? <button type="button" className="sb-btn sb-btn-primary" onClick={newTable}>{sheetWords("Thêm bảng")}</button> : null}</div>
          ) : state.layout === "form" ? (
            <FormView table={table} columns={columns} canWrite={me.can.write} onSubmit={async (values) => {
              const made = await busy(async () => api.post<SheetRecord>(`/tables/${table.id}/records`, { values }));
              if (made) data.merge([made]);
              return Boolean(made);
            }} />
          ) : !data.records.length ? (
            <div className="sb-state">
              <p>{sheetWords("Bảng “")}{table.labelPlural}{sheetWords("” chưa có dòng nào.")}</p>
              <p className="sb-note">{sheetWords("Dán dữ liệu từ Excel/Google Sheets vào ô đầu tiên, hoặc thêm dòng.")}</p>
              {me.can.write ? <button type="button" className="sb-btn sb-btn-primary" onClick={addRow}><Plus size={16} />{sheetWords("Thêm dòng")}</button> : null}
            </div>
          ) : (
            <>
              {!shown.length ? <p className="sb-note sb-filtered">{sheetWords("Không có dòng nào khớp bộ lọc hoặc ô tìm.")} <button type="button" className="sb-link" onClick={() => { setSearch(""); changeView({ ...state, filters: [] }); }}>{sheetWords("Bỏ lọc")}</button></p> : null}
              {state.layout === "kanban" ? (
                <KanbanView {...layoutProps} onMove={(record, column, value) => {
                  data.merge([{ ...record, [column.key]: value }]);
                  void busy(async () => {
                    try {
                      data.merge([await api.patch<SheetRecord>(`/tables/${table.id}/records/${record.id}`, { values: { [column.key]: value } }, record.version)]);
                    } catch (e) {
                      data.merge([record]);
                      throw e;
                    }
                  });
                }} />
              ) : state.layout === "gallery" ? <GalleryView {...layoutProps} />
              : state.layout === "calendar" ? <CalendarView {...layoutProps} />
              : <SheetGrid columnLetters={Object.fromEntries(table.columns.map((c, i) => [c.key, columnLetter(i)]))} rowNumbers={Object.fromEntries(data.records.map((r, i) => [r.id, i + 1]))} columns={columns} rows={gridRows} people={peopleMap} canWrite={me.can.write} canManage={me.can.manage} widths={widths}
                onResize={(key, w) => setWidths((all) => {
                  const next = { ...all, [key]: w };
                  localStorage.setItem(widthsKey, JSON.stringify(next));
                  return next;
                })}
                onChange={onChange} onAddRow={addRow} onOpen={(record, column) => setDrawer({ id: record.id, focus: column?.key })}
                onHeaderMenu={(column, at) => setMenu({ kind: "header", column, at })} onSelectRows={setSelected} height={height} />}
            </>
          )}
        </div>
        {drawerRecord && table ? (
          <RecordDrawer api={api} lookupKind={me.lookupKind} table={table} record={drawerRecord} focusKey={drawer?.focus} people={peopleMap} peopleList={people} canWrite={me.can.write}
            onClose={() => setDrawer(null)} onDelete={(r) => deleteRows([r])}
            onSave={async (record, values) => {
              try {
                data.merge([await api.patch<SheetRecord>(`/tables/${table.id}/records/${record.id}`, { values }, record.version)]);
              } catch (e) {
                if (e instanceof ApiError && e.code === "SHEETS_VERSION_CONFLICT") data.merge([await api.get<SheetRecord>(`/tables/${table.id}/records/${record.id}`)]);
                throw e;
              }
            }} />
        ) : null}
      </div>

      {menu?.kind === "header" && table ? (
        <Popover at={menu.at} onClose={() => setMenu(null)} label={sheetWords("Trường {field}", { field: menu.column.label })}>
          <p className="sb-pop-title">{menu.column.label}</p>
          <button type="button" className="sb-menu-item" onClick={() => { changeView({ ...state, sorts: [{ fieldKey: menu.column.key, direction: "asc" }] }); setMenu(null); }}><ArrowDownAZ size={16} />{sheetWords("Sắp xếp A → Z")}</button>
          <button type="button" className="sb-menu-item" onClick={() => { changeView({ ...state, sorts: [{ fieldKey: menu.column.key, direction: "desc" }] }); setMenu(null); }}><ArrowUpAZ size={16} />{sheetWords("Sắp xếp Z → A")}</button>
          <button type="button" className="sb-menu-item" onClick={() => { changeView({ ...state, filters: [...state.filters, { fieldKey: menu.column.key, operator: "contains", value: "" }] }); setMenu({ kind: "filter", at: menu.at }); }}><Filter size={16} />{sheetWords("Lọc theo trường này")}</button>
          <button type="button" className="sb-menu-item" onClick={() => { changeView({ ...state, groupBy: menu.column.key }); setMenu(null); }}><GroupIcon size={16} />{sheetWords("Nhóm theo trường này")}</button>
          {!menu.column.isLabel ? <button type="button" className="sb-menu-item" onClick={() => { changeView({ ...state, hiddenFields: [...state.hiddenFields, menu.column.key] }); setMenu(null); }}><EyeOff size={16} />{sheetWords("Ẩn trường")}</button> : null}
          {me.can.manage ? <button type="button" className="sb-menu-item" onClick={() => { setField({ column: menu.column }); setMenu(null); }}><Redo2 size={16} />{sheetWords("Sửa trường…")}</button> : null}
        </Popover>
      ) : null}

      {menu?.kind === "filter" && table ? (
        <Popover at={menu.at} onClose={() => setMenu(null)} label={sheetWords("Lọc")}>
          <p className="sb-pop-title">{sheetWords("Hiện dòng khi tất cả điều kiện đúng")}</p>
          {state.filters.map((f, i) => (
            <div key={i} className="sb-filter-row">
              <select className="sb-input" value={f.fieldKey} onChange={(e) => changeView({ ...state, filters: state.filters.map((x, j) => (j === i ? { ...x, fieldKey: e.target.value } : x)) })} aria-label={sheetWords("Trường")}>
                {table.columns.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              <select className="sb-input" value={f.operator} onChange={(e) => changeView({ ...state, filters: state.filters.map((x, j) => (j === i ? { ...x, operator: e.target.value as typeof f.operator } : x)) })} aria-label={sheetWords("Điều kiện")}>
                {FILTER_OPERATORS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              {FILTER_OPERATORS.find((o) => o.value === f.operator)?.needsValue ? (
                <input className="sb-input" value={f.value} onChange={(e) => changeView({ ...state, filters: state.filters.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} aria-label={sheetWords("Giá trị")} />
              ) : <span />}
              <button type="button" className="sb-icon-btn" aria-label={sheetWords("Bỏ điều kiện")} onClick={() => changeView({ ...state, filters: state.filters.filter((_, j) => j !== i) })}><X size={16} /></button>
            </div>
          ))}
          <button type="button" className="sb-btn sb-btn-quiet" onClick={() => changeView({ ...state, filters: [...state.filters, { fieldKey: table.columns[0]!.key, operator: "contains", value: "" }] })}><Plus size={16} />{sheetWords("Thêm điều kiện")}</button>
        </Popover>
      ) : null}

      {menu?.kind === "sort" && table ? (
        <Popover at={menu.at} onClose={() => setMenu(null)} label={sheetWords("Sắp xếp")}>
          <p className="sb-pop-title">{sheetWords("Sắp xếp theo")}</p>
          {state.sorts.map((s, i) => (
            <div key={i} className="sb-filter-row">
              <select className="sb-input" value={s.fieldKey} onChange={(e) => changeView({ ...state, sorts: state.sorts.map((x, j) => (j === i ? { ...x, fieldKey: e.target.value } : x)) })} aria-label={sheetWords("Trường")}>
                {table.columns.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
              <select className="sb-input" value={s.direction} onChange={(e) => changeView({ ...state, sorts: state.sorts.map((x, j) => (j === i ? { ...x, direction: e.target.value as "asc" | "desc" } : x)) })} aria-label={sheetWords("Chiều")}>
                <option value="asc">{sheetWords("Tăng dần (A → Z)")}</option>
                <option value="desc">{sheetWords("Giảm dần (Z → A)")}</option>
              </select>
              <button type="button" className="sb-icon-btn" aria-label={sheetWords("Bỏ")} onClick={() => changeView({ ...state, sorts: state.sorts.filter((_, j) => j !== i) })}><X size={16} /></button>
            </div>
          ))}
          {state.sorts.length < 8 ? <button type="button" className="sb-btn sb-btn-quiet" onClick={() => changeView({ ...state, sorts: [...state.sorts, { fieldKey: table.columns[0]!.key, direction: "asc" }] })}><Plus size={16} />{sheetWords("Thêm")}</button> : null}
        </Popover>
      ) : null}

      {menu?.kind === "group" && table ? (
        <Popover at={menu.at} onClose={() => setMenu(null)} label={sheetWords("Nhóm")}>
          <p className="sb-pop-title">{sheetWords("Nhóm dòng theo")}</p>
          <button type="button" className={!state.groupBy ? "sb-menu-item is-on" : "sb-menu-item"} onClick={() => { changeView({ ...state, groupBy: null }); setMenu(null); }}>{sheetWords("Không nhóm")}</button>
          {table.columns.map((c) => <button key={c.key} type="button" className={state.groupBy === c.key ? "sb-menu-item is-on" : "sb-menu-item"} onClick={() => { changeView({ ...state, groupBy: c.key }); setMenu(null); }}>{c.label}</button>)}
        </Popover>
      ) : null}

      {menu?.kind === "hide" && table ? (
        <Popover at={menu.at} onClose={() => setMenu(null)} label={sheetWords("Ẩn trường")}>
          <p className="sb-pop-title">{sheetWords("Trường hiện trong chế độ xem này")}</p>
          {table.columns.map((c) => (
            <label key={c.key} className="sb-menu-item">
              <input type="checkbox" disabled={c.isLabel} checked={!state.hiddenFields.includes(c.key)}
                onChange={(e) => changeView({ ...state, hiddenFields: e.target.checked ? state.hiddenFields.filter((k) => k !== c.key) : [...state.hiddenFields, c.key] })} />
              {c.label}
            </label>
          ))}
        </Popover>
      ) : null}

      {menu?.kind === "export" && table ? (
        <Popover at={menu.at} onClose={() => setMenu(null)} label={sheetWords("Xuất")}>
          <div className="sb-mobile-menu">
            <label className="sb-menu-item">{sheetWords('Chế độ xem')}<select className="sb-input" value={view?.id ?? ''} onChange={e => { go({ view:e.target.value }); setMenu(null); }} aria-label={sheetWords('Chế độ xem')}>{data.views.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
            {me.can.write ? <button type="button" className="sb-menu-item" onClick={() => { setMenu(null); void newView(); }}>{sheetWords('Thêm chế độ xem')}</button> : null}
            {(['filter','sort','group','hide'] as const).map((kind,i) => <button key={kind} type="button" className="sb-menu-item" onClick={() => setMenu({kind,at:menu.at})}>{sheetWords([sheetWords('Lọc'),sheetWords('Sắp xếp'),sheetWords('Nhóm'),sheetWords('Ẩn trường')][i]!)}</button>)}
            {me.can.write ? <button type="button" className="sb-menu-item" onClick={() => { setMenu(null); void undo(); }}>{sheetWords('Hoàn tác')}</button> : null}
            {me.can.manage ? <button type="button" className="sb-menu-item" onClick={() => { setMenu(null); setField({column:null}); }}>{sheetWords('Trường')}</button> : null}
          </div>
          <p className="sb-pop-title">{sheetWords("Xuất cả bảng ({count} dòng)", { count: data.total.toLocaleString(sheetLocale()) })}</p>
          <a className="sb-menu-item" href={`${api.base}/tables/${table.id}/export?format=xlsx`} download onClick={() => setMenu(null)}><Download size={16} />Excel (.xlsx)</a>
          <a className="sb-menu-item" href={`${api.base}/tables/${table.id}/export?format=csv`} download onClick={() => setMenu(null)}><Download size={16} />CSV (UTF-8)</a>
          {me.can.manage ? <>
            <hr className="sb-hr" />
            <button type="button" className="sb-menu-item" onClick={() => { setMenu(null); renameTable(); }}>{sheetWords("Đổi tên bảng…")}</button>
            <button type="button" className="sb-menu-item sb-crit" onClick={() => { setMenu(null); deleteTable(); }}><Trash2 size={16} />{sheetWords("Xoá bảng…")}</button>
          </> : null}
        </Popover>
      ) : null}

      {field && table ? (
        <FieldDialog api={api} currency={me.currency} table={table} tables={tables ?? []} column={field.column} onClose={() => setField(null)}
          onDone={() => { setField(null); void data.reload(); void loadTables(); say(sheetWords("Đã lưu trường"), "ok"); }} />
      ) : null}

      {toast ? <div className={`sb-toast sb-toast-${toast.tone}`} role={toast.tone === "crit" ? "alert" : "status"}>{toast.text}</div> : null}
    </div>
  );
}
