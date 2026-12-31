// uihub: siso-blocks/sheets-layouts
// The other ways a saved view lays rows out (Airtable's view kinds; the grid itself is Grid.tsx).
// Kanban (a column per choice of a single-select field; cards drag between columns and save the row with its version),
// gallery (cards, a file's image on top), calendar (a month, rows on their date) and form (add one row at a time).
// Every kind shows the rows the view's filters, sorts and the search leave, and opens a row's drawer on click.
import { sheetWords } from "./words.ts";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { isComputedSheetColumnType, type SheetColumn, type SheetRecord, type SheetSavedViewState, type SheetTable, type SheetViewLayout } from "../src/contracts/sheets.ts";
import { cellText, parseTyped, type People } from "./lib.ts";

export const LAYOUTS: Array<{ value: SheetViewLayout; label: string }> = [
  { value: "grid", label: sheetWords("Lưới") },
  { value: "kanban", label: "Kanban" },
  { value: "gallery", label: sheetWords("Thư viện") },
  { value: "calendar", label: sheetWords("Lịch") },
  { value: "form", label: sheetWords("Biểu mẫu") },
];
export const STACK_TYPES = new Set(["select"]);
export const DATE_TYPES = new Set(["date", "dateTime", "createdTime", "lastModifiedTime"]);
export const COVER_TYPES = new Set(["attachment"]);

type Common = {
  table: SheetTable;
  columns: SheetColumn[];
  records: SheetRecord[];
  people: People;
  canWrite: boolean;
  state: SheetSavedViewState;
  onState(next: SheetSavedViewState): void;
  onOpen(record: SheetRecord): void;
  onCreateField?(type: "select" | "date"): Promise<void>;
};

const labelOf = (table: SheetTable, record: SheetRecord, people: People) => {
  const column = table.columns.find((c) => c.isLabel) ?? table.columns[0];
  return (column && cellText(column, record[column.key], people)) || sheetWords("(chưa đặt tên)");
};

/** The few fields a card shows under its title: the view's visible fields, minus the title and the layout's own field. */
function cardFields(columns: SheetColumn[], skip: Array<string | null>) {
  return columns.filter((c) => !c.isLabel && !skip.includes(c.key)).slice(0, 4);
}

function Card({ table, record, columns, people, onOpen, cover, draggable, onDragStart }: {
  table: SheetTable; record: SheetRecord; columns: SheetColumn[]; people: People; onOpen(record: SheetRecord): void;
  cover?: string | null; draggable?: boolean; onDragStart?(e: React.DragEvent): void;
}) {
  return (
    <button type="button" className="sb-card" onClick={() => onOpen(record)} draggable={draggable} onDragStart={onDragStart}
      aria-label={`${sheetWords("Mở dòng")}: ${labelOf(table, record, people)}`}>
      {cover !== undefined ? (cover ? <img className="sb-card-cover" src={cover} alt="" loading="lazy" /> : <span className="sb-card-cover sb-card-nocover" aria-hidden="true" />) : null}
      <strong className="sb-card-title" title={labelOf(table, record, people)}>{labelOf(table, record, people)}</strong>
      {columns.map((c) => {
        const text = cellText(c, record[c.key], people);
        return text ? <span key={c.key} className="sb-card-field"><span className="sb-card-key">{c.label}</span>{text}</span> : null;
      })}
    </button>
  );
}

/** The layout's own setting: which field it stacks, dates or covers by. */
function FieldPick({ label, columns, types, value, onChange }: { label: string; columns: SheetColumn[]; types: Set<string>; value: string | null; onChange(key: string | null): void }) {
  const choices = columns.filter((c) => types.has(c.type));
  return (
    <label className="sb-layout-pick">
      <span>{label}</span>
      <select className="sb-input" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} aria-label={label}>
        <option value="">{choices.length ? sheetWords("Chọn trường") : sheetWords("Bảng chưa có trường hợp lệ")}</option>
        {choices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
      </select>
    </label>
  );
}

export function KanbanView(props: Common & { onMove(record: SheetRecord, column: SheetColumn, value: string | null): void }) {
  const { table, columns, records, people, canWrite, state, onState, onOpen, onMove } = props;
  const stack = table.columns.find((c) => c.key === state.stackBy && STACK_TYPES.has(c.type));
  const [over, setOver] = useState<string | null>(null);
  const lanes = useMemo(() => {
    if (!stack) return [];
    const options = stack.options ?? [];
    const known = new Set(options.map((o) => o.value));
    const lanes = [{ value: null as string | null, label: sheetWords("Chưa chọn"), color: undefined as string | undefined, records: [] as SheetRecord[] },
      ...options.map((o) => ({ value: o.value as string | null, label: o.label, color: o.color, records: [] as SheetRecord[] }))];
    for (const record of records) {
      const raw = record[stack.key];
      const value = typeof raw === "string" && known.has(raw) ? raw : null;
      lanes.find((l) => l.value === value)!.records.push(record);
    }
    return lanes;
  }, [stack, records]);
  const fields = cardFields(columns, [stack?.key ?? null]);
  return (
    <div className="sb-layout">
      <div className="sb-layout-bar">
        <FieldPick label={sheetWords("Xếp cột theo")} columns={table.columns} types={STACK_TYPES} value={state.stackBy} onChange={(key) => onState({ ...state, stackBy: key })} />
        {stack && canWrite ? <span className="sb-note">{sheetWords("Kéo thẻ sang cột khác để đổi “")}{stack.label}”.</span> : null}
      </div>
      {!stack ? <div className="sb-state"><p>{sheetWords("Chọn một trường “Một lựa chọn” để xếp thẻ thành cột.")}</p>{props.onCreateField ? <button type="button" className="sb-btn" onClick={() => void props.onCreateField!("select")}>{sheetWords("Tạo trường Trạng thái")}</button> : null}</div> : (
        <div className="sb-kanban" role="list" aria-label={`Kanban theo ${stack.label}`}>
          {lanes.map((lane) => (
            <section key={lane.value ?? "-"} role="listitem" className={over === (lane.value ?? "-") ? "sb-lane is-over" : "sb-lane"} aria-label={lane.label}
              onDragOver={(e) => { if (canWrite) { e.preventDefault(); setOver(lane.value ?? "-"); } }}
              onDragLeave={() => setOver((o) => (o === (lane.value ?? "-") ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData("text/x-sheet-row");
                const record = records.find((r) => r.id === id);
                if (record && (record[stack.key] ?? null) !== lane.value) onMove(record, stack, lane.value);
              }}>
              <header className="sb-lane-head"><span className="sb-chip" data-color={lane.color}>{lane.label}</span><span className="sb-note">{lane.records.length}</span></header>
              <div className="sb-lane-cards">
                {lane.records.map((record) => (
                  <Card key={record.id} table={table} record={record} columns={fields} people={people} onOpen={onOpen} draggable={canWrite}
                    onDragStart={(e) => { e.dataTransfer.setData("text/x-sheet-row", record.id); e.dataTransfer.effectAllowed = "move"; }} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

const IMAGE = /\.(png|jpe?g|gif|webp|avif|svg)(\?|#|$)/i;
function coverUrl(column: SheetColumn | undefined, record: SheetRecord): string | null {
  if (!column) return null;
  const files = record[column.key];
  if (!Array.isArray(files)) return null;
  const image = files.find((f) => f && typeof f === "object" && typeof (f as { url?: unknown }).url === "string" && IMAGE.test((f as { url: string }).url));
  return image ? (image as { url: string }).url : null;
}

export function GalleryView(props: Common) {
  const { table, columns, records, people, state, onState, onOpen } = props;
  const cover = table.columns.find((c) => c.key === state.coverField && COVER_TYPES.has(c.type));
  const fields = cardFields(columns, [cover?.key ?? null]);
  return (
    <div className="sb-layout">
      <div className="sb-layout-bar">
        <FieldPick label={sheetWords("Ảnh bìa")} columns={table.columns} types={COVER_TYPES} value={state.coverField} onChange={(key) => onState({ ...state, coverField: key })} />
      </div>
      <div className="sb-gallery" role="list" aria-label={sheetWords("Thư viện thẻ")}>
        {records.map((record) => (
          <div key={record.id} role="listitem"><Card table={table} record={record} columns={fields} people={people} onOpen={onOpen} cover={cover ? coverUrl(cover, record) : undefined} /></div>
        ))}
      </div>
    </div>
  );
}

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const pad = (n: number) => String(n).padStart(2, "0");
/** A row's day as YYYY-MM-DD in Vietnam's time (dates are kept as written; date-times and stamps move to +07:00). */
export function dayOf(column: SheetColumn, value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  if (column.type === "date") return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return null;
  const vn = new Date(at.getTime() + 7 * 3600_000);
  return `${vn.getUTCFullYear()}-${pad(vn.getUTCMonth() + 1)}-${pad(vn.getUTCDate())}`;
}

export function CalendarView(props: Common) {
  const { table, records, people, state, onState, onOpen } = props;
  const dateColumn = table.columns.find((c) => c.key === state.dateField && DATE_TYPES.has(c.type));
  const byDay = useMemo(() => {
    const map = new Map<string, SheetRecord[]>();
    if (!dateColumn) return map;
    for (const record of records) {
      const day = dayOf(dateColumn, record[dateColumn.key]);
      if (day) map.set(day, [...(map.get(day) ?? []), record]);
    }
    return map;
  }, [dateColumn, records]);
  const days = useMemo(() => [...byDay.keys()].sort(), [byDay]);
  const [month, setMonth] = useState<{ y: number; m: number } | null>(null);
  const today = dayOf({ type: "dateTime" } as SheetColumn, new Date().toISOString())!;
  // Opens on this month when it has rows (or nothing has a date); else on the next month that has, else the last one.
  const opening = !days.length || days.some((d) => d.startsWith(today.slice(0, 7))) ? today : (days.find((d) => d > today) ?? days[days.length - 1]!);
  const shownMonth = month ?? { y: Number(opening.slice(0, 4)), m: Number(opening.slice(5, 7)) - 1 };
  const start = new Date(Date.UTC(shownMonth.y, shownMonth.m, 1));
  const lead = (start.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(shownMonth.y, shownMonth.m + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + daysInMonth) / 7) * 7 }, (_, i) => {
    const d = i - lead + 1;
    return d >= 1 && d <= daysInMonth ? `${shownMonth.y}-${pad(shownMonth.m + 1)}-${pad(d)}` : null;
  });
  const step = (n: number) => {
    const at = new Date(Date.UTC(shownMonth.y, shownMonth.m + n, 1));
    setMonth({ y: at.getUTCFullYear(), m: at.getUTCMonth() });
  };
  const outside = dateColumn ? records.filter((r) => !dayOf(dateColumn, r[dateColumn.key])).length : 0;
  return (
    <div className="sb-layout">
      <div className="sb-layout-bar">
        <FieldPick label={sheetWords("Ngày theo")} columns={table.columns} types={DATE_TYPES} value={state.dateField} onChange={(key) => onState({ ...state, dateField: key })} />
        {dateColumn ? (
          <span className="sb-cal-nav">
            <button type="button" className="sb-icon-btn" onClick={() => step(-1)} aria-label={sheetWords("Tháng trước")}><ChevronLeft size={16} /></button>
            <strong aria-live="polite">{sheetWords("Tháng")} {shownMonth.m + 1}/{shownMonth.y}</strong>
            <button type="button" className="sb-icon-btn" onClick={() => step(1)} aria-label={sheetWords("Tháng sau")}><ChevronRight size={16} /></button>
            <button type="button" className="sb-btn sb-btn-quiet" onClick={() => setMonth({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 })}>{sheetWords("Hôm nay")}</button>
          </span>
        ) : null}
        {outside ? <span className="sb-note">{sheetWords("{count} dòng chưa có ngày", { count: outside })}</span> : null}
      </div>
      {!dateColumn ? <div className="sb-state"><p>{sheetWords("Chọn một trường ngày để xếp các dòng lên lịch.")}</p>{props.onCreateField ? <button type="button" className="sb-btn" onClick={() => void props.onCreateField!("date")}>{sheetWords("Tạo trường Ngày")}</button> : null}</div> : (
        <div className="sb-cal" role="grid" aria-label={sheetWords("Lịch theo {field}", { field: dateColumn.label })}>
          {WEEKDAYS.map((w) => <span key={w} className="sb-cal-head" role="columnheader">{w}</span>)}
          {cells.map((day, i) => (
            <div key={day ?? `pad-${i}`} role="gridcell" className={day === today ? "sb-cal-day is-today" : day ? "sb-cal-day" : "sb-cal-day is-pad"} aria-label={day ?? undefined}>
              {day ? <span className="sb-cal-num">{Number(day.slice(8))}</span> : null}
              {day ? (byDay.get(day) ?? []).slice(0, 4).map((record) => (
                <button key={record.id} title={labelOf(table, record, people)} type="button" className="sb-cal-item" onClick={() => onOpen(record)}>{labelOf(table, record, people)}</button>
              )) : null}
              {day && (byDay.get(day)?.length ?? 0) > 4 ? <span className="sb-note">+{byDay.get(day)!.length - 4} {sheetWords("nữa")}</span> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The fields a form asks for: the view's visible fields a person can type or pick (worked-out and linked ones are not). */
export function formFields(columns: SheetColumn[]): SheetColumn[] {
  return columns.filter((c) => c.editable && !isComputedSheetColumnType(c.type) && !["recordLink", "user", "attachment", "erpRecord"].includes(c.type));
}

export function FormView({ table, columns, canWrite, onSubmit }: { table: SheetTable; columns: SheetColumn[]; canWrite: boolean; onSubmit(values: Record<string, unknown>): Promise<boolean> }) {
  const fields = formFields(columns);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(0);
  const [busy, setBusy] = useState(false);
  if (!canWrite) return <div className="sb-state"><p>{sheetWords("Bạn chỉ có quyền xem: biểu mẫu cần quyền ghi.")}</p></div>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const values: Record<string, unknown> = {};
    for (const c of fields) {
      const text = draft[c.key] ?? "";
      if (!text.trim() && c.type !== "boolean") continue;
      try {
        values[c.key] = c.type === "boolean" ? text === "1" : parseTyped(c, text);
      } catch (error) {
        setProblem(`${c.label}: ${(error as Error).message}`);
        return;
      }
    }
    const label = table.columns.find((c) => c.isLabel);
    if (label && fields.includes(label) && !(draft[label.key] ?? "").trim()) {
      setProblem(sheetWords("Cần điền “{field}”.", { field: label.label }));
      return;
    }
    setBusy(true);
    setProblem(null);
    const ok = await onSubmit(values);
    setBusy(false);
    if (ok) {
      setDraft({});
      setSent((n) => n + 1);
    }
  };
  return (
    <form className="sb-form" onSubmit={submit} aria-label={sheetWords("Thêm {item}", { item: table.labelSingular })}>
      <h2>{sheetWords("Thêm")} {table.labelSingular.toLocaleLowerCase("vi")}</h2>
      {fields.map((c) => (
        <label key={c.key} className="sb-form-field">
          <span>{c.label}{c.isLabel ? " *" : ""}</span>
          {c.type === "select" ? (
            <select className="sb-input" value={draft[c.key] ?? ""} onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })}>
              <option value="">—</option>
              {(c.options ?? []).map((o) => <option key={o.value} value={o.label}>{o.label}</option>)}
            </select>
          ) : c.type === "boolean" ? (
            <input type="checkbox" checked={draft[c.key] === "1"} onChange={(e) => setDraft({ ...draft, [c.key]: e.target.checked ? "1" : "" })} />
          ) : c.type === "longText" ? (
            <textarea className="sb-input" rows={3} value={draft[c.key] ?? ""} onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })} />
          ) : (
            <input className="sb-input" value={draft[c.key] ?? ""} inputMode={["number", "currency", "percent", "rating"].includes(c.type) ? "decimal" : undefined}
              placeholder={c.type === "date" ? "2026-11-08" : c.type === "currency" ? "615.000" : undefined}
              onChange={(e) => setDraft({ ...draft, [c.key]: e.target.value })} />
          )}
        </label>
      ))}
      {problem ? <p className="sb-form-problem" role="alert">{problem}</p> : null}
      <div className="sb-form-actions">
        <button type="submit" className="sb-btn sb-btn-primary" disabled={busy}><Plus size={16} />{busy ? sheetWords("Đang gửi…") : sheetWords("Gửi")}</button>
        {sent ? <span className="sb-note" role="status">{sheetWords("Đã thêm {count} dòng.", { count: sent })}</span> : null}
      </div>
    </form>
  );
}
