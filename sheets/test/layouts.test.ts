// Saved views lay rows out as grid, kanban, gallery, calendar or form (0.2.0). The server keeps each layout's field
// honest: kanban stacks by a single select, calendar by a date, gallery covers from an attachment field; a deleted
// field leaves the view tidy; views stored before 0.2.0 read back as grid.
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ADMIN, bench, body, READER, STAFF, type Bench } from "./helpers.ts";

let b: Bench;
beforeAll(async () => {
  b = await bench();
});
afterAll(async () => {
  await b?.close();
});

const admin = () => b.as(ADMIN);

async function setup() {
  const table = await admin().data(admin().post("/tables", { labelSingular: "Đơn nhập", labelPlural: "Đơn nhập" }));
  const status = await admin().data(admin().post(`/tables/${table.id}/columns`, {
    label: "Trạng thái", type: "select",
    options: [{ value: "CHO", label: "Chờ hàng" }, { value: "VE", label: "Đã về" }, { value: "HUY", label: "Huỷ" }],
  }));
  const due = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Ngày về", type: "date" }));
  const photo = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Ảnh", type: "attachment" }));
  const note = await admin().data(admin().post(`/tables/${table.id}/columns`, { label: "Ghi chú", type: "text" }));
  const views = await admin().data(admin().get(`/tables/${table.id}/views`));
  return { table, status, due, photo, note, view: views[0] };
}

describe("view layouts", () => {
  test("a view made before 0.2.0 reads back as grid with no layout fields", async () => {
    const { table, view } = await setup();
    expect(view.state).toMatchObject({ layout: "grid", stackBy: null, dateField: null, coverField: null });
    // a state stored without the new keys (as 0.1.0 wrote it) still parses
    await b.db.pool.query("UPDATE sheets.sheet_view SET state = $1::jsonb WHERE id = $2", [JSON.stringify({ sorts: [], hiddenFields: [], filters: [], groupBy: null }), view.id]);
    const again = await admin().data(admin().get(`/tables/${table.id}/views`));
    expect(again[0].state.layout).toBe("grid");
  });

  test("kanban, calendar, gallery and form save on a shared view and read back for everyone", async () => {
    const { table, status, due, photo, view } = await setup();
    const kanban = await admin().data(admin().patch(`/tables/${table.id}/views/${view.id}`, { state: { ...view.state, layout: "kanban", stackBy: status.key } }));
    expect(kanban.state).toMatchObject({ layout: "kanban", stackBy: status.key });
    const made = await b.as(STAFF).data(b.as(STAFF).post(`/tables/${table.id}/views`, { name: "Lịch về hàng", state: { layout: "calendar", dateField: due.key } }));
    expect(made.state).toMatchObject({ layout: "calendar", dateField: due.key, sorts: [], filters: [] });
    const gallery = await admin().data(admin().post(`/tables/${table.id}/views`, { name: "Ảnh", state: { layout: "gallery", coverField: photo.key } }));
    expect(gallery.state.coverField).toBe(photo.key);
    const form = await admin().data(admin().post(`/tables/${table.id}/views`, { name: "Biểu mẫu", state: { layout: "form" } }));
    expect(form.state.layout).toBe("form");
    const seen = await b.as(READER).get(`/tables/${table.id}/views`);
    // a reader without sheets.read on this host sees nothing; staff see all four
    expect([200, 403]).toContain(seen.status);
    const list = await b.as(STAFF).data(b.as(STAFF).get(`/tables/${table.id}/views`));
    expect(list.map((v: { state: { layout: string } }) => v.state.layout)).toEqual(["kanban", "calendar", "gallery", "form"]);
  });

  test("each layout's field must be the right kind: 422 and nothing saved", async () => {
    const { table, note, due, status, view } = await setup();
    const bad = [
      { layout: "kanban", stackBy: note.key },
      { layout: "kanban", stackBy: due.key },
      { layout: "calendar", dateField: status.key },
      { layout: "gallery", coverField: note.key },
      { layout: "kanban", stackBy: "noSuchField" },
    ];
    for (const state of bad) {
      const res = await admin().patch(`/tables/${table.id}/views/${view.id}`, { state: { ...view.state, ...state } });
      expect(res.status, JSON.stringify(state)).toBe(422);
    }
    expect((await admin().patch(`/tables/${table.id}/views/${view.id}`, { state: { ...view.state, layout: "timeline" } })).status).toBe(422);
    const after = await admin().data(admin().get(`/tables/${table.id}/views`));
    expect(after[0].state).toMatchObject({ layout: "grid", stackBy: null });
  });

  test("deleting the stacked field leaves the kanban view with no stack field, not a broken view", async () => {
    const { table, status, view } = await setup();
    await admin().data(admin().patch(`/tables/${table.id}/views/${view.id}`, { state: { ...view.state, layout: "kanban", stackBy: status.key } }));
    expect((await admin().del(`/tables/${table.id}/columns/${status.id}`)).status).toBe(200);
    const after = await admin().data(admin().get(`/tables/${table.id}/views`));
    expect(after[0].state).toMatchObject({ layout: "kanban", stackBy: null });
  });

  test("moving a card is a versioned row edit: a stale move is refused with 409", async () => {
    const { table, status } = await setup();
    const row = await admin().data(admin().post(`/tables/${table.id}/records`, { values: { [status.key]: "CHO" } }));
    const moved = await b.as(STAFF).data(b.as(STAFF).patch(`/tables/${table.id}/records/${row.id}`, { values: { [status.key]: "VE" } }, { "if-match": String(row.version) }));
    expect(moved[status.key]).toBe("VE");
    const stale = await admin().patch(`/tables/${table.id}/records/${row.id}`, { values: { [status.key]: "HUY" } }, { "if-match": String(row.version) });
    expect(stale.status).toBe(409);
    expect((await body(stale)).error?.code).toBe("SHEETS_VERSION_CONFLICT");
  });
});
