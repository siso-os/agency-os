// Real Postgres integration: formulas live in the existing JSONB values, never a second data store.
import { afterAll, beforeAll, expect, test } from 'vitest';
import { ADMIN, STAFF, READER, OTHER_TENANT, bench, type Bench } from './helpers.ts';
let b: Bench;
beforeAll(async () => { b = await bench(); });
afterAll(async () => { await b?.close(); });
const admin = () => b.as(ADMIN);
async function table(name: string, baseId?: string) {
  const made = await admin().data(admin().post('/tables', { labelSingular: name, labelPlural: name, ...(baseId ? { baseId } : {}) }));
  const initial = await admin().data(admin().get(`/tables/${made.id}/records`));
  for (const row of initial.records) await admin().data(admin().del(`/tables/${made.id}/records/${row.id}`));
  return made;
}
async function field(id: string, label: string, type = 'number', config = {}) {
  return admin().data(admin().post(`/tables/${id}/columns`, { label, type, config }));
}
async function rows(id: string, values: Record<string, unknown>[]) {
  return admin().data(admin().post(`/tables/${id}/records/batch`, { records: values.map(values => ({ values })) }));
}
const f = (formula: string) => ({ formula });

test('Univer evaluates SUM, IF, ROUND, SUMIFS, VLOOKUP/XLOOKUP and cross-sheet references outside the requested page', async () => {
  const t = await table('Sản phẩm');
  const qty = await field(t.id, 'Số lượng');
  const result = await field(t.id, 'Tổng');
  const supplier = await table('Nhà cung cấp', t.baseId);
  const price = await field(supplier.id, 'Giá');
  await rows(supplier.id, [{ name: 'XI-MANG', [price.key]: 85000 }, { name: 'GACH', [price.key]: 12000 }]);
  const made = await rows(t.id, [
    { name: 'XI-MANG', [qty.key]: 10, [result.key]: f('=SUM(B1:B3)') },
    { name: 'GACH', [qty.key]: 20, [result.key]: f('=IF(B2>0,ROUND(B2/3,2),0)') },
    { name: 'XI-MANG', [qty.key]: 5, [result.key]: f('=SUMIFS(B1:B3,A1:A3,"XI-MANG")') },
    { [result.key]: f("=VLOOKUP(A1,'Nhà cung cấp'!A1:B2,2,FALSE)") },
    { [result.key]: f("=XLOOKUP(A2,'Nhà cung cấp'!A1:A2,'Nhà cung cấp'!B1:B2)") },
  ]);
  expect(made.map((r: any) => r[result.key])).toEqual([35, 6.67, 15, 85000, 12000]);
  const page = await admin().data(admin().get(`/tables/${t.id}/records?limit=1`));
  expect(page.records[0][result.key]).toBe(35);
  expect((await admin().data(admin().get(`/tables/${t.id}/records/${made[4].id}`)))[result.key]).toBe(12000);
});

test('pricing/margin, stock cover and purchase quantity recalculate, save raw expressions, reopen and undo', async () => {
  const t = await table('Bảng giá đồ bếp');
  const cost = await field(t.id, 'Giá vốn', 'currency', { currencyCode: 'VND' });
  const margin = await field(t.id, 'Biên lợi nhuận', 'percent');
  const price = await field(t.id, 'Giá bán', 'formula', { expression: '=ROUND({Giá vốn}/(1-{Biên lợi nhuận}),0)', numberFormat: 'vnd' });
  const stock = await field(t.id, 'Tồn kho');
  const daily = await field(t.id, 'Bán mỗi ngày');
  const cover = await field(t.id, 'Ngày đủ hàng', 'formula', { expression: '=IF({Bán mỗi ngày}>0,ROUND({Tồn kho}/{Bán mỗi ngày},1),0)' });
  const buy = await field(t.id, 'Cần mua', 'number');
  const actualMargin = await field(t.id, 'Biên thực tế', 'formula', { expression: '=IF({Giá bán}>0,ROUND(({Giá bán}-{Giá vốn})/{Giá bán},4),0)', numberFormat: 'percent' });
  const [r] = await rows(t.id, [{ name: 'Nồi inox 3 đáy 20 cm', [cost.key]: { amountMicros: 80000000000, currencyCode: 'VND' }, [margin.key]: .2, [stock.key]: 40, [daily.key]: 5, [buy.key]: f('=MAX(0,ROUNDUP(F1*14-E1,0))') }]);
  expect(r[price.key]).toBe(100000);
  expect(r[actualMargin.key]).toBe(.2);
  expect(r[cover.key]).toBe(8);
  expect(r[buy.key]).toBe(30);
  const stored = (await b.db.pool.query('SELECT values FROM sheets.sheet_row WHERE id=$1', [r.id])).rows[0].values;
  expect(stored[buy.key]).toEqual(f('=MAX(0,ROUNDUP(F1*14-E1,0))'));
  expect(stored[cost.key]).toEqual({ amountMicros: 80000000000, currencyCode: 'VND' });
  expect(stored).not.toHaveProperty(price.key);
  const changed = await admin().data(admin().patch(`/tables/${t.id}/records/${r.id}`, { values: { [stock.key]: 10 } }, { 'If-Match': String(r.version) }));
  expect(changed[cover.key]).toBe(2);
  expect(changed[buy.key]).toBe(60);
  expect(changed._formulas[buy.key]).toBe(stored[buy.key].formula);
  const db = b.db;
  await b.block.close();
  b = await bench({ db });
  expect((await admin().data(admin().get(`/tables/${t.id}/records/${r.id}`)))[buy.key]).toBe(60);
  await admin().data(admin().post(`/tables/${t.id}/undo`, {}));
  expect((await admin().data(admin().get(`/tables/${t.id}/records/${r.id}`)))[buy.key]).toBe(30);
  expect((await admin().data(admin().get(`/tables/${t.id}`))).columns.find((c: any) => c.id === price.id).config.numberFormat).toBe('vnd');
});

test('cross-sheet formulas never read another workspace, role-limited or profile-owned tables; reader cannot save', async () => {
  const t = await table('Public');
  const result = await field(t.id, 'Result');
  const secret = await table('Private', t.baseId);
  await rows(secret.id, [{ name: 'secret-value' }]);
  await admin().data(admin().put(`/tables/${secret.id}/access`, { roleIds: ['CEO'] }));
  const [r] = await rows(t.id, [{ [result.key]: f("='Private'!A1") }]);
  expect(r[result.key]).toBe('secret-value');
  const staff = await b.as(STAFF).data(b.as(STAFF).get(`/tables/${t.id}/records/${r.id}`));
  expect(staff[result.key]).toBe('#NAME?');
  expect(JSON.stringify(staff)).not.toContain('secret-value');
  await admin().data(admin().put(`/tables/${secret.id}/access`, { roleIds: [] }));
  await b.db.pool.query("UPDATE sheets.sheet SET owner_scope='profile',owner_profile_id=$2 WHERE id=$1", [secret.id, ADMIN.id]);
  expect((await b.as(STAFF).data(b.as(STAFF).get(`/tables/${t.id}/records/${r.id}`)))[result.key]).toBe('#NAME?');
  expect((await b.as(OTHER_TENANT).get(`/tables/${t.id}/records`)).status).toBe(404);
  expect((await b.as(READER).patch(`/tables/${t.id}/records/${r.id}`, { values: { [result.key]: f('=123') } }, { 'If-Match': '1' })).status).toBe(403);
});

test('legacy literal strings beginning =, currency micros and Airtable formulas remain unchanged; errors are cell values', async () => {
  const t = await table('Legacy');
  const number = await field(t.id, 'Số');
  const legacy = await field(t.id, 'Cũ', 'formula', { expression: '{Số} * 2' });
  const result = await field(t.id, 'Excel');
  const [r] = await rows(t.id, [{ name: '=literal', [number.key]: 12, [result.key]: f('=1/0') }]);
  expect(r.name).toBe('=literal');
  expect(r[legacy.key]).toBe(24);
  expect(r[result.key]).toBe('#DIV/0!');
  const circular = await admin().data(admin().patch(`/tables/${t.id}/records/${r.id}`, { values: { [result.key]: f('=D1') } }, { 'If-Match': '1' }));
  expect(String(circular[result.key])).toMatch(/^#/);
  expect((await admin().post(`/tables/${t.id}/records`, { values: { [number.key]: f('=SUM([external]Sheet1!A1)') } })).status).toBe(422);
});

test('Excel column templates fill down with relative/absolute references and zero daily sales is safe', async () => {
  const t = await table('Fill down');
  const input = await field(t.id, 'Input');
  const result = await field(t.id, 'Result', 'formula', { expression: '=IF(B1>0,ROUND(B1/$B$1,2),0)' });
  const made = await rows(t.id, [{ [input.key]: 5 }, { [input.key]: 10 }, { [input.key]: 0 }]);
  expect(made.map((r: any) => r[result.key])).toEqual([1, 2, 0]);
});

test('cell editor stores explicit formulas and formats computed VND/percent without changing the numeric result', async () => {
  const { parseTyped, cellText } = await import('../web/lib.ts');
  const t = await table('Formats');
  const price = await field(t.id, 'Price', 'formula', { expression: '=100000', numberFormat: 'vnd' });
  const margin = await field(t.id, 'Margin', 'formula', { expression: '=0.25', numberFormat: 'percent' });
  const plain = await field(t.id, 'Plain');
  expect(parseTyped(plain, '=SUM(B1:B2)')).toEqual(f('=SUM(B1:B2)'));
  expect(cellText(price, 100000)).toBe('100.000 ₫');
  expect(cellText(margin, .25)).toBe('25%');
  expect(cellText({ ...plain, type: 'currency' }, '#DIV/0!')).toBe('#DIV/0!');
});

test('one workbook stream refreshes a visible sibling and excludes restricted siblings', async () => {
  const base = await admin().data(admin().post('/bases', { name: 'Workbook live' }));
  const [first] = await admin().data(admin().get(`/tables?baseId=${base.id}`));
  const sibling = await table('Visible sibling', base.id);
  const hidden = await table('Hidden sibling', base.id);
  await admin().data(admin().put(`/tables/${hidden.id}/access`, { roleIds: ['CEO'] }));
  const response = await b.as(STAFF).get(`/tables/${first.id}/events?workbook=1`);
  expect(response.status).toBe(200);
  const reader = response.body!.getReader();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    expect(new TextDecoder().decode((await reader.read()).value)).toContain('event: ready');
    expect(b.block.events!.watchers()).toBe(2);
    await rows(sibling.id, [{ name: 'Supplier changed' }]);
    const next = await Promise.race([reader.read(), new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('no workbook refresh')), 5000); })]);
    const frame = new TextDecoder().decode(next.value);
    expect(frame).toContain('event: reload');
    expect(frame).not.toContain('Supplier changed');
  } finally {
    clearTimeout(timeout);
    await reader.cancel();
  }
  expect(b.block.events!.watchers()).toBe(0);
});
