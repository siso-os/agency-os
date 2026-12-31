// uihub: glideapps/glide-data-grid
// The table grid: Glide Data Grid (MIT, canvas: 100k rows, range copy/paste, fill handle, column resize, a frozen
// first column). Typed cells save through parseTyped; pickers (select, people, links, ERP) open the row's drawer;
// worked-out fields are read-only and say so by their colour. Group-by draws a header row per group.
import { sheetWords } from "./words.ts";
import { Button, Input, useT } from "@siso-blocks/ui";
import { messages } from "./i18n.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from 'react-dom';
import {
  CompactSelection, DataEditor, GridCellKind, type EditableGridCell, type GridCell, type GridColumn, type GridSelection, type Item, type Theme,
} from "@glideapps/glide-data-grid";
import "@glideapps/glide-data-grid/dist/index.css";
import type { SheetColumn, SheetRecord } from "../src/contracts/sheets.ts";
import { canType, cellText, editText, type Group, type People } from "./lib.ts";

export type GridRow = { kind: "group"; group: Group } | { kind: "record"; record: SheetRecord };
export type CellChange = { record: SheetRecord; column: SheetColumn; text: string };

type Props = {
  columns: SheetColumn[];
  columnLetters?: Record<string, string>;
  rowNumbers?: Record<string, number>;
  rows: GridRow[];
  people: People;
  canWrite: boolean;
  canManage: boolean;
  widths: Record<string, number>;
  onResize(key: string, width: number): void;
  /** Typed, pasted or filled values; rows past the end (a paste) arrive with record null. */
  onChange(changes: CellChange[], extraRows: Array<Record<string, string>>): void;
  onAddRow(): void;
  onOpen(record: SheetRecord, column?: SheetColumn): void;
  onHeaderMenu(column: SheetColumn, at: { x: number; y: number }): void;
  onSelectRows(records: SheetRecord[]): void;
  height: number;
};

const NUMERIC = new Set(["number", "percent", "currency", "rating", "duration", "count", "autonumber", "rollup"]);

function readTheme(element: HTMLElement | null): Partial<Theme> {
  const css = element ? getComputedStyle(element) : null;
  const v = (name: string, fallback: string) => css?.getPropertyValue(name).trim() || fallback;
  return {
    accentColor: v("--sys-action", "#2563eb"),
    accentLight: v("--sys-action-tint", "rgba(37,99,235,0.12)"),
    textDark: v("--sys-ink", "#1f2328"),
    textMedium: v("--sys-ink-muted", "#59636e"),
    textLight: v("--sys-ink-faint", "#818b98"),
    textHeader: v("--sys-ink-muted", "#59636e"),
    bgCell: v("--sys-surface", "#ffffff"),
    bgCellMedium: v("--sys-surface-sunken", "#f6f8fa"),
    bgHeader: v("--sys-surface-sunken", "#f6f8fa"),
    bgHeaderHasFocus: v("--sys-surface-hover", "#eef1f4"),
    bgHeaderHovered: v("--sys-surface-hover", "#eef1f4"),
    borderColor: v("--sys-line-faint", "rgba(0,0,0,0.08)"),
    horizontalBorderColor: v("--sys-line-faint", "rgba(0,0,0,0.08)"),
    fontFamily: v("--sys-font-body", "system-ui, sans-serif"),
    baseFontStyle: "14px",
    headerFontStyle: "600 13px",
    editorFontSize: "14px",
    bgBubble: v("--sys-surface-sunken", "#f1f3f5"),
    bgBubbleSelected: v("--sys-action-tint", "#dbeafe"),
    linkColor: v("--sys-action", "#2563eb"),
  };
}

export function SheetGrid(props: Props) {
  const { columns, rows, people, canWrite } = props;
  const t = useT(messages);
  const [draft, setDraft] = useState("");
  const [hover, setHover] = useState<{ text: string; x: number; y: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<Partial<Theme>>({});
  const [selection, setSelection] = useState<GridSelection>({ columns: CompactSelection.empty(), rows: CompactSelection.empty() });

  useEffect(() => {
    setTheme(readTheme(wrap.current));
    // Glide draws its cell editors into #portal.
    if (!document.getElementById("portal")) {
      const portal = document.createElement("div");
      portal.id = "portal";
      portal.style.cssText = "position:fixed;left:0;top:0;z-index:60";
      document.body.appendChild(portal);
    }
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onChange = () => setTheme(readTheme(wrap.current));
    media?.addEventListener?.("change", onChange);
    return () => media?.removeEventListener?.("change", onChange);
  }, []);

  const gridColumns = useMemo<GridColumn[]>(() => columns.map((column) => ({
    id: column.key,
    title: props.columnLetters?.[column.key] ? `${props.columnLetters[column.key]} · ${column.label}` : column.label,
    width: props.widths[column.key] ?? (column.isLabel ? 240 : column.type === "longText" ? 280 : NUMERIC.has(column.type) ? 130 : 170),
    hasMenu: true,
    ...(column.editable ? {} : { themeOverride: { textDark: theme.textMedium ?? "#59636e" } }),
  })), [columns, props.widths, theme.textMedium]);

  const getCellContent = ([col, row]: Item): GridCell => {
    const entry = rows[row];
    const column = columns[col];
    if (!entry || !column) return { kind: GridCellKind.Loading, allowOverlay: false };
    if (entry.kind === "group") {
      return col === 0
        ? { kind: GridCellKind.Text, data: "", displayData: `${entry.group.label} · ${entry.group.records.length}`, allowOverlay: false, readonly: true, span: [0, columns.length - 1], themeOverride: { baseFontStyle: "600 13px", bgCell: theme.bgHeader ?? "#f6f8fa" } }
        : { kind: GridCellKind.Text, data: "", displayData: "", allowOverlay: false, readonly: true, span: [0, columns.length - 1] };
    }
    const value = entry.record[column.key];
    const editable = canWrite && canType(column);
    if (column.type === "boolean") {
      return { kind: GridCellKind.Boolean, data: value === true, allowOverlay: false, readonly: !(canWrite && column.editable) };
    }
    if ((column.type === "multiSelect" || column.type === "erpRecord" || column.type === "recordLink" || column.type === "user") && Array.isArray(value) && value.length) {
      const parts = cellText(column, value, people).split(", ").filter(Boolean);
      return { kind: GridCellKind.Bubble, data: parts, allowOverlay: false };
    }
    if (column.type === "links" && value && typeof value === "object") {
      const url = String((value as { primaryLinkUrl?: string }).primaryLinkUrl ?? "");
      return { kind: GridCellKind.Uri, data: url, displayData: url.replace(/^https?:\/\//, ""), allowOverlay: editable, readonly: !editable };
    }
    const shown = cellText(column, value, people);
    return {
      kind: GridCellKind.Text,
      data: editable ? (entry.record._formulas as Record<string, string> | undefined)?.[column.key] ?? editText(column, value) : shown,
      displayData: shown,
      allowOverlay: editable,
      readonly: !editable,
      ...(NUMERIC.has(column.type) || (column.type === "formula" && typeof value === "number") ? { contentAlign: "right" as const } : {}),
      ...(typeof value === "string" && value.startsWith("#") ? { themeOverride: { textDark: "#b42318" } } : {}),
    };
  };

  const selectedCell = selection.current?.cell;
  const selectedEntry = selectedCell ? rows[selectedCell[1]] : undefined;
  const selectedRecord = selectedEntry?.kind === "record" ? selectedEntry.record : undefined;
  const selectedColumn = selectedCell ? columns[selectedCell[0]] : undefined;
  const selectedSource = selectedRecord && selectedColumn
    ? (selectedRecord._formulas as Record<string, string> | undefined)?.[selectedColumn.key] ?? editText(selectedColumn, selectedRecord[selectedColumn.key]) : "";
  useEffect(() => setDraft(selectedSource), [selectedRecord?.id, selectedColumn?.key, selectedSource]);
  const editableSelection = canWrite && selectedColumn && canType(selectedColumn);
  const address = selectedRecord && selectedColumn ? `${props.columnLetters?.[selectedColumn.key] ?? ""}${props.rowNumbers?.[selectedRecord.id] ?? ""}` : "fx";

  const recordAt = (row: number) => {
    const entry = rows[row];
    return entry?.kind === "record" ? entry.record : null;
  };
  const textOf = (value: EditableGridCell): string => {
    if (value.kind === GridCellKind.Boolean) return value.data ? "1" : "0";
    if (value.kind === GridCellKind.Text || value.kind === GridCellKind.Uri) return value.data;
    if (value.kind === GridCellKind.Number) return value.data === undefined ? "" : String(value.data);
    return "";
  };
  const edited = (items: ReadonlyArray<{ location: Item; value: EditableGridCell }>) => {
    const changes: CellChange[] = [];
    for (const { location: [col, row], value } of items) {
      const record = recordAt(row);
      const column = columns[col];
      if (record && column) changes.push({ record, column, text: textOf(value) });
    }
    if (changes.length) props.onChange(changes, []);
    return true;
  };

  const onPaste = (target: Item, values: readonly (readonly string[])[]) => {
    if (!canWrite) return false;
    const [col0, row0] = target;
    const changes: CellChange[] = [];
    const extra: Array<Record<string, string>> = [];
    values.forEach((line, i) => {
      const record = recordAt(row0 + i);
      const fresh: Record<string, string> = {};
      line.forEach((text, j) => {
        const column = columns[col0 + j];
        if (!column || !(column.editable && (canType(column) || column.type === "boolean"))) return;
        if (record) changes.push({ record, column, text });
        else if (row0 + i >= rows.length) fresh[column.key] = text;
      });
      if (!record && row0 + i >= rows.length && Object.keys(fresh).length) extra.push(fresh);
    });
    props.onChange(changes, extra);
    return false; // the block saves it (one batch request, one undo)
  };

  return (
    <div ref={wrap} className="sb-grid" role="grid" aria-label={t("grid")} aria-rowcount={rows.length} onMouseLeave={() => setHover(null)}>
      {hover ? createPortal(<div className="sb-cell-tooltip" role="tooltip" style={{ left: Math.max(8, Math.min(hover.x, window.innerWidth - 328)), top: Math.max(8, Math.min(hover.y, window.innerHeight - 120)) }}>{hover.text}</div>, document.body) : null}
      <form className="sb-formula-bar" onSubmit={event => {
        event.preventDefault();
        if (editableSelection && selectedRecord && selectedColumn) props.onChange([{ record: selectedRecord, column: selectedColumn, text: draft }], []);
      }}>
        <output className="sb-mono">{address}</output>
        <Input className="sb-formula-input sb-mono" aria-label={t("formula")} placeholder={t("selectCell")} value={draft} onChange={event => setDraft(event.target.value)} readOnly={!editableSelection} />
        <Button type="submit" variant="outline" size="sm" disabled={!editableSelection || draft === selectedSource}>{t("save")}</Button>
      </form>
      <p className="sb-formula-help">{t("formulaHelp")}</p>
      <DataEditor
        columns={gridColumns}
        rows={rows.length}
        getCellContent={getCellContent}
        onItemHovered={item => {
          if (item.kind !== 'cell' && item.kind !== 'header') return setHover(null);
          const column = columns[item.location[0]];
          const row = rows[item.location[1]];
          const text = column ? item.kind === 'header' ? column.label : row?.kind === 'record' ? cellText(column, row.record[column.key], people) : '' : '';
          setHover(text ? { text, x: item.bounds.x, y: item.bounds.y + item.bounds.height + 4 } : null);
        }}
        onCellEdited={(location, value) => edited([{ location, value }])}
        onCellsEdited={(items) => edited(items)}
        onPaste={onPaste}
        getCellsForSelection={true}
        fillHandle={canWrite}
        freezeColumns={columns.length > 1 ? 1 : 0}
        rowMarkers="both"
        smoothScrollX
        smoothScrollY
        width="100%"
        height={Math.max(150, props.height - 82)}
        rowHeight={34}
        headerHeight={36}
        theme={theme}
        gridSelection={selection}
        onGridSelectionChange={(next) => {
          setSelection(next);
          props.onSelectRows(next.rows.toArray().map(recordAt).filter((r): r is SheetRecord => Boolean(r)));
        }}
        onColumnResize={(column, size) => props.onResize(String(column.id), Math.round(size))}
        onCellActivated={([col, row]) => {
          const record = recordAt(row);
          const column = columns[col];
          if (record && column && !(canWrite && canType(column))) props.onOpen(record, column);
        }}
        onHeaderMenuClick={(col, bounds) => {
          const column = columns[col];
          if (column) props.onHeaderMenu(column, { x: bounds.x, y: bounds.y + bounds.height });
        }}
        trailingRowOptions={canWrite ? { hint: sheetWords("Thêm dòng"), sticky: true, tint: true } : undefined}
        onRowAppended={canWrite ? () => props.onAddRow() : undefined}
        keybindings={{ search: false }}
      />
    </div>
  );
}
