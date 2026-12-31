// Import a base: a CSV or Excel file (read in the browser), a Google Sheets link, or an Airtable base. The host takes
// at most ~1 MB per request, so a big file is sent as its tables first and its rows after, 500 at a time.
import { sheetLocale, sheetWords } from "./words.ts";
import { useState } from "react";
import { X } from "lucide-react";
import type { SheetImportData, SheetImportResult } from "../src/contracts/sheet-import.ts";
import { sayError, type Api } from "./lib.ts";

type Props = { api: Api; onDone(baseId: string): void; onClose(): void };
const LIMIT = 900_000;
const size = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;

/** Sends parsed data: in one request when it fits, else the tables first and then their rows in batches. */
export async function commitImport(api: Api, data: SheetImportData, progress: (text: string) => void): Promise<SheetImportResult> {
  if (size(data) <= LIMIT) return api.post<SheetImportResult>("/import", data);
  if (data.tables.some((t) => t.columns.some((c) => c.type === "recordLink"))) {
    throw new Error(sheetWords("Base có liên kết giữa các bảng và quá lớn để nhập một lần. Xuất từng bảng ra CSV rồi nhập."));
  }
  const shell = { ...data, tables: data.tables.map((t) => ({ ...t, rows: [] })) };
  const result = await api.post<SheetImportResult>("/import", shell);
  const total = data.tables.reduce((n, t) => n + t.rows.length, 0);
  let sent = 0;
  for (const [i, table] of data.tables.entries()) {
    const tableId = result.tableIds[i]!;
    let batch: Array<{ values: Record<string, unknown> }> = [];
    let bytes = 0;
    const flush = async () => {
      if (!batch.length) return;
      await api.post(`/tables/${tableId}/records/batch`, { records: batch });
      sent += batch.length;
      progress(sheetWords("Đã gửi {sent}/{total} dòng", { sent: sent.toLocaleString(sheetLocale()), total: total.toLocaleString(sheetLocale()) }));
      batch = [];
      bytes = 0;
    };
    for (const row of table.rows) {
      const values = Object.fromEntries(table.columns.map((_, c) => [`field${c + 1}`, row.cells[c]]).filter(([, v]) => v !== null && v !== undefined));
      const n = size(values);
      if (batch.length >= 500 || bytes + n > LIMIT) await flush();
      batch.push({ values });
      bytes += n;
    }
    await flush();
  }
  return result;
}

export function ImportDialog({ api, onDone, onClose }: Props) {
  const [mode, setMode] = useState<"file" | "google" | "airtable">("file");
  const [link, setLink] = useState("");
  const [token, setToken] = useState("");
  const [bases, setBases] = useState<Array<{ id: string; name: string }> | null>(null);
  const [baseId, setBaseId] = useState("");
  const [preview, setPreview] = useState<SheetImportData | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(sayError(e));
    } finally {
      setBusy(false);
    }
  };

  const readFile = (file: File) => run(async () => {
    setStatus(sheetWords("Đang đọc tệp…"));
    const { parseSheetImportFile } = await import("../src/contracts/sheet-import-file.ts");
    const bytes = new Uint8Array(await file.arrayBuffer());
    setPreview(parseSheetImportFile(bytes, file.name, /\.csv$/i.test(file.name) ? "csv" : "excel"));
    setStatus(null);
  });

  const commit = () => run(async () => {
    if (!preview) return;
    const result = await commitImport(api, preview, setStatus);
    onDone(result.base.id);
  });

  return (
    <div className="sb-scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sb-dialog" role="dialog" aria-modal="true" aria-label={sheetWords("Nhập dữ liệu")}>
        <header className="sb-dialog-head">
          <h2>{sheetWords("Nhập dữ liệu")}</h2>
          <button type="button" className="sb-icon-btn" onClick={onClose} aria-label={sheetWords("Đóng")}><X size={18} /></button>
        </header>
        <div className="sb-tabs" role="tablist">
          {([["file", sheetWords("Tệp CSV / Excel")], ["google", "Google Sheets"], ["airtable", "Airtable"]] as const).map(([key, name]) => (
            <button key={key} type="button" role="tab" aria-selected={mode === key} className={mode === key ? "sb-tab is-on" : "sb-tab"} onClick={() => { setMode(key); setPreview(null); setError(null); }}>{name}</button>
          ))}
        </div>
        {mode === "file" ? (
          <label className="sb-drop">
            <input type="file" accept=".csv,.xlsx,.xls" onChange={(e) => e.target.files?.[0] && void readFile(e.target.files[0])} />
            <span>{sheetWords("Chọn tệp .csv, .xlsx hoặc .xls (tối đa 20 MB, 50.000 dòng)")}</span>
          </label>
        ) : null}
        {mode === "google" ? (
          <div className="sb-row">
            <input className="sb-input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="Link Google Sheets" />
            <button type="button" className="sb-btn" disabled={busy || !link} onClick={() => run(async () => setPreview(await api.post<SheetImportData>("/import/google", { url: link })))}>{sheetWords("Đọc")}</button>
          </div>
        ) : null}
        {mode === "airtable" ? (
          <div className="sb-stack">
            <div className="sb-row">
              <input className="sb-input" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Personal access token" aria-label="Airtable token" autoComplete="off" />
              <button type="button" className="sb-btn" disabled={busy || !token} onClick={() => run(async () => setBases(await api.post<Array<{ id: string; name: string }>>("/import/airtable", { token })))}>Xem base</button>
            </div>
            {bases ? (
              <div className="sb-row">
                <select className="sb-input" value={baseId} onChange={(e) => setBaseId(e.target.value)} aria-label="Base Airtable">
                  <option value="">{sheetWords("Chọn base")}</option>
                  {bases.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <button type="button" className="sb-btn" disabled={busy || !baseId} onClick={() => run(async () => setPreview(await api.post<SheetImportData>("/import/airtable", { token, baseId, dollarCurrency: "USD" })))}>{sheetWords("Đọc")}</button>
              </div>
            ) : null}
            <p className="sb-note">{sheetWords("Token chỉ dùng để đọc lần này; không được lưu.")}</p>
          </div>
        ) : null}
        {preview ? (
          <div className="sb-preview" role="status">
            <p><strong>{preview.name}</strong>: {sheetWords("{count} bảng", { count: preview.tables.length })}, {sheetWords("{count} dòng", { count: preview.tables.reduce((n, t) => n + t.rows.length, 0).toLocaleString(sheetLocale()) })}</p>
            <ul>{preview.tables.slice(0, 8).map((t) => <li key={t.sourceId}>{t.name} — {sheetWords("{count} trường", { count: t.columns.length })}, {sheetWords("{count} dòng", { count: t.rows.length.toLocaleString(sheetLocale()) })}</li>)}</ul>
          </div>
        ) : null}
        {status ? <p className="sb-note" role="status">{status}</p> : null}
        {error ? <p className="sb-note sb-note-crit" role="alert">{error}</p> : null}
        <footer className="sb-dialog-foot">
          <span />
          <div className="sb-row">
            <button type="button" className="sb-btn" onClick={onClose}>{sheetWords("Huỷ")}</button>
            <button type="button" className="sb-btn sb-btn-primary" disabled={busy || !preview} onClick={commit}>{busy ? sheetWords("Đang nhập…") : sheetWords("Nhập thành base mới")}</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
