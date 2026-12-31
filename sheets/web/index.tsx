// The Sheets block's web entry. A host routes /b/sheets here and renders <SheetsBlockApp />; the block keeps its own
// place in the URL (?base=&table=&view=) so it needs no router from the host, and draws with the host's design tokens
// (--sys-* CSS variables, with fallbacks), never with the host's components by path.
import { sheetLocale, sheetWords } from "./words.ts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useToolNavSlot } from "@siso-blocks/host/web";
import { getLocale } from "@siso-blocks/ui";
import { Database, FileUp, Plus, RefreshCw, Sparkles, Star, Copy, Pencil, Trash2 } from "lucide-react";
import type { SheetBase, SheetTable } from "../src/contracts/sheets.ts";
import { BaseView } from "./BaseView.tsx";
import { ImportDialog } from "./ImportDialog.tsx";
import { ApiError, createApi, sayError, type Api } from "./lib.ts";
import "./sheets.css";

export type Me = {
  id: string; name: string; roles: string[]; can: { read: boolean; write: boolean; manage: boolean };
  /** The host has a lookup (ERP record fields) / shares lists (the ERP base). */
  erp: boolean; erpBase?: boolean;
  /** The settings in force (src/settings.ts): the lookup kind a field reads when it names none, and the base names. */
  lookupKind: string; erpBaseName: string; currency: string;
  /** null: this server holds real data and offers no demo base (the host's demoAllowed). */
  demoBaseName: string | null;
};
type Place = { base: string | null; table: string | null; view: string | null };

function readPlace(): Place {
  const q = new URLSearchParams(window.location.search);
  return { base: q.get("base"), table: q.get("table"), view: q.get("view") };
}

function usePlace(): [Place, (next: Partial<Place>) => void] {
  const [place, setPlace] = useState<Place>(readPlace);
  useEffect(() => {
    const onPop = () => setPlace(readPlace());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const go = useCallback((next: Partial<Place>) => {
    setPlace((current) => {
      const merged = { ...current, ...next };
      const q = new URLSearchParams(window.location.search);
      for (const key of ["base", "table", "view"] as const) {
        if (merged[key]) q.set(key, merged[key]!);
        else q.delete(key);
      }
      const url = window.location.pathname + (q.toString() ? `?${q}` : "");
      window.history.pushState(null, "", url);
      return merged;
    });
  }, []);
  return [place, go];
}

export function Home({ api, me, open, bases, loadError, load }: { api: Api; me: Me; open(baseId: string): void; bases: SheetBase[] | null; loadError: string | null; load(): Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      await load();
    } catch (e) {
      setError(sayError(e));
    } finally {
      setBusy(false);
    }
  };
  const create = () => act(async () => {
    const name = window.prompt(sheetWords("Tên base mới"), sheetWords("Base mới"));
    if (!name?.trim()) return;
    const base = await api.post<SheetBase>("/bases", { name: name.trim() });
    open(base.id);
  });
  const demo = () => act(async () => open((await api.post<SheetBase>(`/demo?lang=${getLocale()}`)).id));
  // The ERP base: a copy of the lists the host shares (src/settings.ts); a second click refreshes it.
  const erpSync = () => act(async () => open((await api.post<{ base: SheetBase }>("/erp/sync")).base.id));
  const tables = bases?.reduce((n, b) => n + b.tableCount, 0) ?? 0;

  return (
    <div className="sb-home">
      <header className="sb-glance" data-band="">
        <span className="sb-mark" aria-hidden="true"><Database size={20} /></span>
        <div className="sb-glance-title">
          <h1>{sheetWords("Bảng tính")}</h1>
          <p className="sb-note">{bases ? `${sheetWords("{count} base", { count: bases.length })} · ${sheetWords("{count} bảng", { count: tables })}` : sheetWords("Đang tải…")} {sheetWords("· bảng của cả nhóm, sửa cùng lúc, có hoàn tác")}</p>
        </div>
        <span className="sb-grow" />
        {me.can.manage ? (
          <div className="sb-row">
            {me.erpBase ? <button type="button" className="sb-btn" onClick={erpSync} disabled={busy} title={sheetWords("Chép các danh sách của ERP vào một base; bấm lại để làm mới")}><RefreshCw size={16} />{sheetWords("Bảng ERP")}</button> : null}
            <button type="button" className="sb-btn" onClick={() => setImporting(true)} disabled={busy}><FileUp size={16} />{sheetWords("Nhập dữ liệu")}</button>
            <button type="button" className={bases?.length ? "sb-btn sb-btn-primary" : "sb-btn"} onClick={create} disabled={busy}><Plus size={16} />{sheetWords("Base mới")}</button>
          </div>
        ) : null}
      </header>
      {error || loadError ? <div className="sb-state sb-state-crit" role="alert"><p>{error || loadError}</p><button type="button" className="sb-btn" onClick={() => { setError(null); void load(); }}>{sheetWords("Thử lại")}</button></div> : null}
      {bases === null && !error && !loadError ? (
        <ul className="sb-base-list" aria-busy="true" aria-label={sheetWords("Đang tải")}>{[0, 1, 2].map((i) => <li key={i} className="sb-base-row sb-skel-row" />)}</ul>
      ) : null}
      {bases && !bases.length ? (
        <div className="sb-state">
          <p>{sheetWords("Chưa có base nào.")}</p>
          <p className="sb-note">{sheetWords("Một base giữ vài bảng liên quan, như một tệp Google Sheets có nhiều trang.")}</p>
          {me.can.manage ? (
            <div className="sb-row">
              {me.demoBaseName ? <button type="button" className="sb-btn sb-btn-primary" onClick={demo} disabled={busy}><Sparkles size={16} />{sheetWords("Tạo base mẫu")} “{me.demoBaseName}”</button> : null}
              <button type="button" className={me.demoBaseName ? "sb-btn" : "sb-btn sb-btn-primary"} onClick={() => setImporting(true)}><FileUp size={16} />{sheetWords("Nhập từ Excel / Google Sheets")}</button>
            </div>
          ) : <p className="sb-note">{sheetWords("Nhờ quản lý tạo base đầu tiên.")}</p>}
        </div>
      ) : null}
      {bases?.length ? (
        <ul className="sb-base-list" aria-label={sheetWords("Các base")}>
          {bases.map((base) => (
            <li key={base.id} className="sb-base-row">
              <button type="button" className="sb-base-open" onClick={() => open(base.id)}>
                <span className={`sb-swatch sb-swatch-${base.color}`} aria-hidden="true">{base.initials || base.name.slice(0, 2)}</span>
                <span className="sb-base-name">{base.name}</span>
                <span className="sb-note">{sheetWords("{count} bảng", { count: base.tableCount })}{base.lastOpenedAt ? sheetWords(" · mở {date}", { date: new Date(base.lastOpenedAt).toLocaleDateString(sheetLocale()) }) : ""}</span>
              </button>
              <div className="sb-row sb-base-actions">
                <button type="button" className={base.starred ? "sb-icon-btn is-on" : "sb-icon-btn"} aria-pressed={base.starred} aria-label={base.starred ? sheetWords("Bỏ gắn sao") : sheetWords("Gắn sao")}
                  onClick={() => act(() => api.put(`/bases/${base.id}/me`, { starred: !base.starred }))}><Star size={16} /></button>
                {me.can.manage ? <>
                  <button type="button" className="sb-icon-btn" aria-label={sheetWords("Đổi tên")} onClick={() => act(async () => {
                    const name = window.prompt(sheetWords("Đổi tên base"), base.name);
                    if (name?.trim() && name.trim() !== base.name) await api.patch(`/bases/${base.id}`, { name: name.trim() });
                  })}><Pencil size={16} /></button>
                  <button type="button" className="sb-icon-btn" aria-label={sheetWords("Nhân bản")} onClick={() => act(() => api.post(`/bases/${base.id}/duplicate`, {}))}><Copy size={16} /></button>
                  <button type="button" className="sb-icon-btn sb-crit" aria-label={sheetWords("Xoá base")} onClick={() => act(async () => {
                    if (window.confirm(sheetWords('Xoá base "{base}" cùng mọi bảng và dòng của nó?', { base: base.name }))) await api.del(`/bases/${base.id}`);
                  })}><Trash2 size={16} /></button>
                </> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {bases?.length && me.can.manage && me.demoBaseName && !bases.some((b) => b.name === me.demoBaseName) ? (
        <p className="sb-note sb-foot-note"><button type="button" className="sb-link" onClick={demo} disabled={busy}>{sheetWords("Tạo base mẫu")} “{me.demoBaseName}”</button> {sheetWords("(tồn kho NCC, theo dõi giá đối thủ, lịch nội dung)")}</p>
      ) : null}
      {importing ? <ImportDialog api={api} onClose={() => setImporting(false)} onDone={(id) => { setImporting(false); void load(); open(id); }} /> : null}
    </div>
  );
}

export default function SheetsBlockApp({ apiBase = "/api/b/sheets", signInPath = "/login" }: { apiBase?: string; signInPath?: string }) {
  const api = useMemo(() => createApi(apiBase), [apiBase]);
  const [me, setMe] = useState<Me | null>(null);
  const authenticated = me !== null;
  const [error, setError] = useState<{ text: string; signedOut: boolean } | null>(null);
  const [place, go] = usePlace();
  const toolNavSlot = useToolNavSlot(!error);
  const [bases, setBases] = useState<SheetBase[] | null>(null);
  const [basesError, setBasesError] = useState<string | null>(null);
  const loadBases = useCallback(() => api.get<SheetBase[]>("/bases").then((all) => { setBases(all); setBasesError(null); }, (e) => setBasesError(sayError(e))), [api]);
  // One active-base table snapshot feeds both the sidebar and BaseView's existing strip and mutations.
  const [tableList, setTableList] = useState<{ base: string; tables: SheetTable[] | null; error: string | null } | null>(null);
  const currentBase = useRef(place.base);
  currentBase.current = place.base;
  const loadTables = useCallback(async () => {
    const base = place.base;
    if (!base) return;
    try {
      const tables = await api.get<SheetTable[]>(`/tables?baseId=${base}`);
      if (currentBase.current === base) setTableList({ base, tables, error: null });
    } catch (e) {
      if (currentBase.current === base) setTableList({ base, tables: null, error: sayError(e) });
    }
  }, [api, place.base]);
  const tables = tableList?.base === place.base ? tableList.tables : null;
  const tablesError = tableList?.base === place.base ? tableList.error : null;
  const baseName = bases?.find((base) => base.id === place.base)?.name ?? "Base";
  useEffect(() => {
    api.get<Me>(`/me?lang=${getLocale()}`).then(setMe, (e) => setError({ text: sayError(e), signedOut: e instanceof ApiError && e.status === 401 }));
  }, [api]);
  useEffect(() => {
    if (authenticated) void loadBases();
  }, [authenticated, loadBases, place.base]);
  useEffect(() => {
    if (authenticated) void loadTables();
  }, [authenticated, loadTables]);

  // Signed out: straight on to the host's sign-in page (signInPath?next=<path>), which lands back here signed in; the
  // link stays as the way on if the browser blocks the move (never a dead end).
  useEffect(() => {
    if (error?.signedOut) window.location.replace(`${signInPath}?next=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`);
  }, [error, signInPath]);
  if (error) {
    const next = `${window.location.pathname}${window.location.search}`;
    return (
      <div className="sb-root"><div className="sb-state sb-state-crit" role="alert"><p>{error.text}</p>
        {error.signedOut ? <a className="sb-btn" href={`${signInPath}?next=${encodeURIComponent(next)}`}>{sheetWords("Đăng nhập")}</a> : null}
      </div></div>
    );
  }
  if (!me) return <div className="sb-root"><div className="sb-skeleton sb-skeleton-page" aria-busy="true" aria-label={sheetWords("Đang tải Bảng tính")}><span /><span /><span /></div></div>;
  const navRow = "flex min-h-11 w-full min-w-0 items-center rounded-md px-2 text-left text-sm hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium";
  const activeTable = place.table ?? tables?.[0]?.id;
  return (
    <div className="sb-root">
      {toolNavSlot && createPortal(<nav aria-label={sheetWords("Bảng tính")} data-sheets-nav-list="" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-2 py-3">
        <button type="button" title={sheetWords("Tất cả base")} className={navRow} aria-current={!place.base ? "page" : undefined} onClick={() => go({ base: null, table: null, view: null })}><span className="min-w-0 truncate">{sheetWords("Tất cả base")}</span></button>
        {basesError ? <p role="alert" className="px-2 text-xs text-crit">{sheetWords("Không tải được base.")}</p> : !bases ? <p role="status" className="px-2 text-xs text-muted-foreground">{sheetWords("Đang tải base…")}</p> : !bases.length ? <p className="px-2 text-xs text-muted-foreground">{sheetWords("Chưa có base nào.")}</p> : null}
        {bases?.map((base) => <div key={base.id} className="min-w-0">
          <button type="button" title={base.name} className={navRow} aria-current={place.base === base.id ? "page" : undefined} onClick={() => go({ base: base.id, table: null, view: null })}><span className="min-w-0 truncate">{base.name}</span></button>
          {place.base === base.id && <div className="ml-2 min-w-0 border-l border-sidebar-border pl-2" role="group" aria-label={sheetWords("Các bảng trong {base}", { base: base.name })}>
            {tablesError ? <p role="alert" className="px-2 text-xs text-crit">{sheetWords("Không tải được bảng.")}</p> : !tables ? <p role="status" className="px-2 text-xs text-muted-foreground">{sheetWords("Đang tải bảng…")}</p> : !tables.length ? <p className="px-2 text-xs text-muted-foreground">{sheetWords("Chưa có bảng nào.")}</p> : null}
            {tables?.map((table) => <button key={table.id} type="button" title={table.labelPlural} className={navRow} aria-current={activeTable === table.id ? "page" : undefined} onClick={() => go({ table: table.id, view: null })}><span className="min-w-0 truncate">{table.labelPlural}</span></button>)}
          </div>}
        </div>)}
      </nav>, toolNavSlot)}
      {place.base
        ? <BaseView key={place.base} api={api} me={me} baseId={place.base} baseName={baseName} tableId={place.table} viewId={place.view} tables={tables} tablesError={tablesError} loadTables={loadTables} go={go} />
        : <Home api={api} me={me} bases={bases} loadError={basesError} load={loadBases} open={(id) => go({ base: id, table: null, view: null })} />}
    </div>
  );
}
