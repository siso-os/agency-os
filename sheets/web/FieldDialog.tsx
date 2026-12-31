// The field editor: add a field or change one (name, type, choices, formula, link, lookup, money code). Changing a
// field's type first asks the server what it would do to the values already there, and says how many would be lost.
import { sheetWords } from "./words.ts";
import { useEffect, useMemo, useState } from "react";
import { useT } from "@siso-blocks/ui";
import { messages } from "./i18n.ts";
import { X } from "lucide-react";
import type { SheetColumn, SheetColumnConfig, SheetColumnConversion, SheetColumnType, SheetTable } from "../src/contracts/sheets.ts";
import { sheetRollupFunctions } from "../src/contracts/sheets.ts";
import { FIELD_TYPES, fieldGroupName, sayError, type Api } from "./lib.ts";

type Props = {
  /** The code a new currency field records when none is typed (the host\'s currency setting, /me). */
  currency: string;
  api: Api;
  table: SheetTable;
  tables: SheetTable[];
  column: SheetColumn | null;
  onDone(): void;
  onClose(): void;
};

const ROLLUP_LABELS: Record<string, string> = { sum: sheetWords("Tổng"), average: sheetWords("Trung bình"), min: sheetWords("Nhỏ nhất"), max: sheetWords("Lớn nhất"), count: sheetWords("Đếm số"), countAll: sheetWords("Đếm tất cả"), concat: sheetWords("Nối chữ"), unique: sheetWords("Giá trị khác nhau"), and: sheetWords("Tất cả đúng"), or: sheetWords("Có một đúng") };

export function FieldDialog({ api, currency, table, tables, column, onDone, onClose }: Props) {
  const t = useT(messages);
  const [label, setLabel] = useState(column?.label ?? "");
  const [type, setType] = useState<SheetColumnType>(column?.type ?? "text");
  const [description, setDescription] = useState(column?.description ?? "");
  const [options, setOptions] = useState((column?.options ?? []).map((o) => o.label).join("\n"));
  const [config, setConfig] = useState<SheetColumnConfig>(column?.config ?? {});
  const [conversion, setConversion] = useState<SheetColumnConversion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const links = table.columns.filter((c) => c.type === "recordLink");
  const linkTarget = tables.find((t) => t.id === links.find((c) => c.key === config.linkFieldKey)?.config.linkedTableId);

  useEffect(() => {
    if (!column || type === column.type) {
      setConversion(null);
      return;
    }
    let live = true;
    api.get<SheetColumnConversion>(`/tables/${table.id}/columns/${column.id}/conversion?type=${type}`).then((c) => live && setConversion(c), () => live && setConversion(null));
    return () => {
      live = false;
    };
  }, [api, column, table.id, type]);

  const groups = useMemo(() => [...new Set(FIELD_TYPES.map((f) => f.group))], []);
  const set = (patch: Partial<SheetColumnConfig>) => setConfig((c) => ({ ...c, ...patch }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const choiceList = options.split("\n").map((o) => o.trim()).filter(Boolean);
    const existing = new Map((column?.options ?? []).map((o) => [o.label, o]));
    const body: Record<string, unknown> = {
      label: label.trim(),
      ...(description.trim() ? { description: description.trim() } : column?.description ? { description: null } : {}),
      config,
      ...(type === "select" || type === "multiSelect" ? { options: choiceList.map((l) => existing.get(l) ?? { value: l, label: l }) } : {}),
    };
    try {
      if (column) await api.patch(`/tables/${table.id}/columns/${column.id}`, { ...body, ...(type !== column.type ? { type } : {}) });
      else await api.post(`/tables/${table.id}/columns`, { ...body, type });
      onDone();
    } catch (e) {
      setError(sayError(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!column || !window.confirm(sheetWords('Xoá trường "{field}" và mọi giá trị của nó?', { field: column.label }))) return;
    setBusy(true);
    try {
      await api.del(`/tables/${table.id}/columns/${column.id}`);
      onDone();
    } catch (e) {
      setError(sayError(e));
      setBusy(false);
    }
  };

  return (
    <div className="sb-scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sb-dialog" role="dialog" aria-modal="true" aria-label={column ? sheetWords("Sửa trường {field}", { field: column.label }) : sheetWords("Thêm trường")} onSubmit={submit}>
        <header className="sb-dialog-head">
          <h2>{column ? sheetWords("Sửa trường") : sheetWords("Thêm trường")}</h2>
          <button type="button" className="sb-icon-btn" onClick={onClose} aria-label={sheetWords("Đóng")}><X size={18} /></button>
        </header>
        <label className="sb-label">{sheetWords("Tên trường")}
          <input className="sb-input" value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={120} autoFocus />
        </label>
        <label className="sb-label">{sheetWords("Loại")}
          <select className="sb-input" value={type} onChange={(e) => setType(e.target.value as SheetColumnType)} disabled={column?.isLabel && false}>
            {groups.map((g) => (
              <optgroup key={g} label={fieldGroupName(g)}>
                {FIELD_TYPES.filter((f) => f.group === g).map((f) => <option key={f.type} value={f.type}>{f.label} — {f.hint}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {conversion ? (
          <p className={conversion.lost ? "sb-note sb-note-warn" : "sb-note"} role="status">
            {sheetWords("{count} giá trị: {kept} giữ được", { count: conversion.total, kept: conversion.converted })}{conversion.lost ? sheetWords(", {lost} sẽ mất (ví dụ: {examples})", { lost: conversion.lost, examples: conversion.lostExamples.join(", ") }) : ""}.
          </p>
        ) : null}
        {type === "select" || type === "multiSelect" ? (
          <label className="sb-label">{sheetWords("Các lựa chọn (mỗi dòng một)")}
            <textarea className="sb-input" rows={5} value={options} onChange={(e) => setOptions(e.target.value)} />
          </label>
        ) : null}
        {type === "formula" ? (
          <label className="sb-label">{t("expression")}
            <textarea className="sb-input sb-mono" rows={3} value={config.expression ?? ""} onChange={(e) => set({ expression: e.target.value })} />
          </label>
        ) : null}
        {type === "formula" ? <label className="sb-label">{t("format")}
          <select className="sb-input" value={config.numberFormat ?? "number"} onChange={e => set({ numberFormat: e.target.value as SheetColumnConfig["numberFormat"] })}>
            <option value="number">{t("number")}</option><option value="vnd">{t("vnd")}</option><option value="percent">{t("percent")}</option>
          </select>
        </label> : null}
        {type === "currency" ? (
          <label className="sb-label">{sheetWords("Đơn vị tiền")}
            <input className="sb-input" value={config.currencyCode ?? currency} maxLength={3} onChange={(e) => set({ currencyCode: e.target.value.toUpperCase() })} />
          </label>
        ) : null}
        {type === "rating" ? (
          <label className="sb-label">{sheetWords("Số sao tối đa")}
            <input className="sb-input" type="number" min={1} max={10} value={config.max ?? 5} onChange={(e) => set({ max: Number(e.target.value) })} />
          </label>
        ) : null}
        {type === "recordLink" ? (
          <label className="sb-label">{sheetWords("Liên kết tới bảng")}
            <select className="sb-input" value={config.linkedTableId ?? ""} onChange={(e) => set({ linkedTableId: e.target.value })} required>
              <option value="">{sheetWords("Chọn bảng")}</option>
              {tables.map((t) => <option key={t.id} value={t.id}>{t.labelPlural}</option>)}
            </select>
          </label>
        ) : null}
        {type === "lookup" || type === "rollup" || type === "count" ? (
          <>
            <label className="sb-label">{sheetWords("Theo trường liên kết")}
              <select className="sb-input" value={config.linkFieldKey ?? ""} onChange={(e) => set({ linkFieldKey: e.target.value })} required>
                <option value="">{sheetWords("Chọn trường liên kết")}</option>
                {links.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </label>
            {type !== "count" ? (
              <label className="sb-label">{sheetWords("Đọc trường")}
                <select className="sb-input" value={config.targetFieldKey ?? ""} onChange={(e) => set({ targetFieldKey: e.target.value })} required>
                  <option value="">{sheetWords("Chọn trường")}</option>
                  {(linkTarget?.columns ?? []).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
              </label>
            ) : null}
            {type === "rollup" ? (
              <label className="sb-label">{sheetWords("Phép tính")}
                <select className="sb-input" value={config.rollup ?? "sum"} onChange={(e) => set({ rollup: e.target.value as SheetColumnConfig["rollup"] })}>
                  {sheetRollupFunctions.map((f) => <option key={f} value={f}>{ROLLUP_LABELS[f] ?? f}</option>)}
                </select>
              </label>
            ) : null}
          </>
        ) : null}
        {type === "button" ? (
          <>
            <label className="sb-label">{sheetWords("Chữ trên nút")}<input className="sb-input" value={config.buttonLabel ?? ""} onChange={(e) => set({ buttonLabel: e.target.value })} /></label>
            <label className="sb-label">{sheetWords("Link (dùng {placeholder})", { placeholder: `{${sheetWords("Tên trường")}}` })}<input className="sb-input" value={config.url ?? ""} onChange={(e) => set({ url: e.target.value })} /></label>
          </>
        ) : null}
        {type === "erpRecord" ? <p className="sb-note">{sheetWords("Mỗi ô giữ một hoặc nhiều SKU của ERP; tên sản phẩm luôn đọc mới từ ERP.")}</p> : null}
        <label className="sb-label">{sheetWords("Mô tả (không bắt buộc)")}
          <input className="sb-input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
        </label>
        {error ? <p className="sb-note sb-note-crit" role="alert">{error}</p> : null}
        <footer className="sb-dialog-foot">
          {column && !column.isLabel ? <button type="button" className="sb-btn sb-btn-crit" onClick={remove} disabled={busy}>{sheetWords("Xoá trường")}</button> : <span />}
          <div className="sb-row">
            <button type="button" className="sb-btn" onClick={onClose}>{sheetWords("Huỷ")}</button>
            <button type="submit" className="sb-btn sb-btn-primary" disabled={busy || !label.trim()}>{busy ? sheetWords("Đang lưu…") : column ? sheetWords("Lưu") : sheetWords("Thêm trường")}</button>
          </div>
        </footer>
      </form>
    </div>
  );
}
