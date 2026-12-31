// The row's drawer: every field of one row, opened in place beside the grid (full width on a phone). Pickers live
// here: choices, people, rows of a linked table, products of the ERP. Each field saves on its own, with the row's
// version, so a change made meanwhile by someone else is refused, reloaded and said.
import { sheetWords } from "./words.ts";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { isComputedSheetColumnType, type SheetColumn, type SheetPerson, type SheetRecord, type SheetTable } from "../src/contracts/sheets.ts";
import { cellText, editText, fieldType, parseTyped, sayError, type Api, type People } from "./lib.ts";

type Props = {
  api: Api;
  /** The lookup kind an ERP record field reads when it names none (the server's lookupKind setting). */
  lookupKind: string;
  table: SheetTable;
  record: SheetRecord;
  focusKey?: string;
  people: People;
  peopleList: SheetPerson[];
  canWrite: boolean;
  onSave(record: SheetRecord, values: Record<string, unknown>): Promise<void>;
  onDelete(record: SheetRecord): void;
  onClose(): void;
};

function Picker({ api, path, value, onPick, placeholder }: { api: Api; path: (q: string) => string; value: string[]; onPick(ids: Array<{ id: string; label: string }>): void; placeholder: string }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Array<{ id: string; label: string; detail?: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      api.get<Array<{ id: string; label: string; detail?: string }>>(path(q)).then((rows) => live && setFound(rows), (e) => live && setError(sayError(e)));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [api, path, q]);
  return (
    <div className="sb-picker">
      <input className="sb-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {error ? <p className="sb-note sb-note-crit">{error}</p> : null}
      <ul className="sb-picker-list">
        {found.slice(0, 20).map((row) => (
          <li key={row.id}>
            <button type="button" className={value.includes(row.id) ? "sb-pick is-on" : "sb-pick"} onClick={() => onPick([{ id: row.id, label: row.label }])}>
              <span>{row.label}</span>
              {row.detail && row.detail !== row.label ? <small>{row.detail}</small> : null}
            </button>
          </li>
        ))}
        {!found.length && !error ? <li className="sb-note">{sheetWords("Không thấy kết quả")}</li> : null}
      </ul>
    </div>
  );
}

function FieldEditor({ api, lookupKind, table, column, record, people, peopleList, canWrite, autoFocus, save }: {
  api: Api; lookupKind: string; table: SheetTable; column: SheetColumn; record: SheetRecord; people: People; peopleList: SheetPerson[]; canWrite: boolean; autoFocus: boolean;
  save(value: unknown): Promise<void>;
}) {
  const source = (record._formulas as Record<string, string> | undefined)?.[column.key];
  const value = source && column.editable ? { formula: source } : record[column.key];
  const [text, setText] = useState(editText(column, value));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => setText(editText(column, value)), [column, source, record[column.key]]);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  const editable = canWrite && column.editable && !isComputedSheetColumnType(column.type);
  const commit = async (next: unknown) => {
    setBusy(true);
    setError(null);
    try {
      await save(next);
    } catch (e) {
      setError(sayError(e));
    } finally {
      setBusy(false);
    }
  };
  const commitText = () => {
    if (text === editText(column, value)) return;
    try {
      void commit(parseTyped(column, text));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  let control: React.ReactNode;
  if (!editable) {
    control = <><p className="sb-readonly">{cellText(column, value, people) || "—"}</p>{source ? <code className="sb-formula-source">{source}</code> : null}</>;
  } else if (column.type === "boolean") {
    control = <label className="sb-check"><input type="checkbox" checked={value === true} onChange={(e) => void commit(e.target.checked)} /> {value === true ? sheetWords("Có") : sheetWords("Không")}</label>;
  } else if (column.type === "select") {
    control = (
      <select className="sb-input" value={typeof value === "string" ? value : ""} onChange={(e) => void commit(e.target.value || null)} aria-label={column.label}>
        <option value="">—</option>
        {column.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  } else if (column.type === "multiSelect") {
    const chosen = Array.isArray(value) ? (value as string[]) : [];
    control = (
      <div className="sb-chips">
        {column.options.map((o) => (
          <button key={o.value} type="button" className={chosen.includes(o.value) ? "sb-chip is-on" : "sb-chip"} aria-pressed={chosen.includes(o.value)}
            onClick={() => void commit(chosen.includes(o.value) ? chosen.filter((v) => v !== o.value) : [...chosen, o.value])}>{o.label}</button>
        ))}
      </div>
    );
  } else if (column.type === "user") {
    const chosen = Array.isArray(value) ? (value as string[]) : [];
    control = (
      <div className="sb-chips">
        {peopleList.map((p) => (
          <button key={p.id} type="button" className={chosen.includes(p.id) ? "sb-chip is-on" : "sb-chip"} aria-pressed={chosen.includes(p.id)}
            onClick={() => void commit(chosen.includes(p.id) ? chosen.filter((v) => v !== p.id) : [...chosen, p.id])}>{p.name}</button>
        ))}
      </div>
    );
  } else if (column.type === "erpRecord" || column.type === "recordLink") {
    const chosen = Array.isArray(value) ? (value as Array<{ id: string; label: string }>) : [];
    const ids = chosen.map((c) => c.id);
    const path = column.type === "erpRecord"
      ? (q: string) => `/erp/${column.config.erpKind ?? lookupKind}?q=${encodeURIComponent(q)}`
      : (q: string) => `/tables/${column.config.linkedTableId}/records?limit=200&q=${encodeURIComponent(q)}`;
    control = (
      <div className="sb-linked">
        <div className="sb-chips">
          {chosen.map((c) => (
            <span key={c.id} className="sb-chip is-on">
              {column.type === "erpRecord" ? `${c.id} · ${c.label}` : c.label}
              <button type="button" aria-label={sheetWords("Bỏ {item}", { item: c.label })} onClick={() => void commit(ids.filter((id) => id !== c.id))}><X size={12} /></button>
            </span>
          ))}
        </div>
        {column.type === "erpRecord"
          ? <Picker api={api} path={path} value={ids} placeholder={sheetWords("Tìm SKU hoặc tên sản phẩm")} onPick={(picked) => void commit([...new Set([...ids, ...picked.map((p) => p.id)])])} />
          : <LinkedRows api={api} tableId={column.config.linkedTableId ?? ""} value={ids} onPick={(id) => void commit([...new Set([...ids, id])])} />}
      </div>
    );
  } else if (column.type === "longText") {
    control = <textarea ref={ref} className="sb-input" rows={4} value={text} onChange={(e) => setText(e.target.value)} onBlur={commitText} aria-label={column.label} />;
  } else {
    const kind = column.type === "date" ? "date" : column.type === "email" ? "email" : column.type === "phone" ? "tel" : "text";
    control = (
      <input ref={ref} className="sb-input" type={kind} inputMode={["number", "currency", "percent", "rating"].includes(column.type) ? "decimal" : undefined}
        value={column.type === "date" ? (typeof value === "string" && text === editText(column, value) ? value.slice(0, 10) : text) : text}
        onChange={(e) => setText(column.type === "date" ? e.target.value.split("-").reverse().join("/") : e.target.value)}
        onBlur={commitText} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} aria-label={column.label} />
    );
  }
  void table;
  return (
    <div className="sb-field" aria-busy={busy}>
      <div className="sb-field-head">
        <span className="sb-field-label">{column.label}</span>
        <span className="sb-field-type">{fieldType(column.type).label}</span>
      </div>
      {column.description ? <p className="sb-note">{column.description}</p> : null}
      {control}
      {error ? <p className="sb-note sb-note-crit" role="alert">{error}</p> : null}
    </div>
  );
}

function LinkedRows({ api, tableId, value, onPick }: { api: Api; tableId: string; value: string[]; onPick(id: string): void }) {
  const [rows, setRows] = useState<Array<{ id: string; label: string }> | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    let live = true;
    Promise.all([api.get<SheetTable>(`/tables/${tableId}`), api.get<{ records: SheetRecord[] }>(`/tables/${tableId}/records?limit=200`)]).then(([t, list]) => {
      const label = t.columns.find((c) => c.isLabel) ?? t.columns[0]!;
      if (live) setRows(list.records.map((r) => ({ id: r.id, label: cellText(label, r[label.key]) || sheetWords("Dòng chưa đặt tên") })));
    }, () => live && setRows([]));
    return () => {
      live = false;
    };
  }, [api, tableId]);
  const shown = (rows ?? []).filter((r) => r.label.toLocaleLowerCase("vi").includes(q.toLocaleLowerCase("vi"))).slice(0, 20);
  return (
    <div className="sb-picker">
      <input className="sb-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={sheetWords("Tìm dòng để liên kết")} aria-label={sheetWords("Tìm dòng để liên kết")} />
      <ul className="sb-picker-list">
        {rows === null ? <li className="sb-note">{sheetWords("Đang tải…")}</li> : shown.map((r) => (
          <li key={r.id}><button type="button" className={value.includes(r.id) ? "sb-pick is-on" : "sb-pick"} onClick={() => onPick(r.id)}>{r.label}</button></li>
        ))}
      </ul>
    </div>
  );
}

export function RecordDrawer(props: Props) {
  const { table, record } = props;
  const label = table.columns.find((c) => c.isLabel) ?? table.columns[0];
  const title = label ? cellText(label, record[label.key], props.people) : "";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props]);
  return (
    <aside className="sb-drawer" aria-label={sheetWords("Chi tiết dòng {row}", { row: title })}>
      <header className="sb-drawer-head">
        <div>
          <p className="sb-note">{table.labelSingular}</p>
          <h2 className="sb-drawer-title">{title || sheetWords("Dòng chưa đặt tên")}</h2>
        </div>
        <button type="button" className="sb-icon-btn" onClick={props.onClose} aria-label={sheetWords("Đóng")}><X size={18} /></button>
      </header>
      <div className="sb-drawer-body">
        {table.columns.map((column) => (
          <FieldEditor key={column.id} api={props.api} lookupKind={props.lookupKind} table={table} column={column} record={record} people={props.people} peopleList={props.peopleList}
            canWrite={props.canWrite} autoFocus={column.key === props.focusKey} save={(value) => props.onSave(record, { [column.key]: value })} />
        ))}
      </div>
      {props.canWrite ? (
        <footer className="sb-drawer-foot">
          <button type="button" className="sb-btn sb-btn-crit" onClick={() => props.onDelete(record)}>{sheetWords("Xoá dòng")}</button>
        </footer>
      ) : null}
    </aside>
  );
}
