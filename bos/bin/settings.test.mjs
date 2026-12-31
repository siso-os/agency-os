import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { work } from './lay.mjs'
import { fromFile } from './trade.mjs'
import { applyFile } from './settings.mjs'

const { Box } = await work('base/box.ts'), { bare } = await work('bare.ts'), { NOWHERE } = await work('hands/trial.ts')
const { setUp } = await work('hands/shape.ts'), { act } = await work('hands/deeds.ts'), { agree } = await work('hands/answer.ts')
const { KINDS } = await work('base/model.ts'), { sqliteKeep } = await work('server/keep.ts'), { faultsIn } = await work('server/sound.ts')
const { isOn } = await work('own/block.ts'), { asSeen } = await work('server/sight.ts')
const file = name => JSON.parse(readFileSync(new URL('settings-' + name + '.json', import.meta.url)))
const agency = () => file('agency')
const boxOf = () => new Box(NOWHERE, bare())
const snapshot = box => structuredClone(Object.fromEntries(KINDS.map(k => [k, box.all(k)])))
function temp(t) {
  const folder = mkdtempSync(join(tmpdir(), 'settings-test-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}
function command(at, input) {
  const path = join(at, 'input.json')
  writeFileSync(path, JSON.stringify(input))
  return execFileSync(process.execPath, [fileURLToPath(new URL('new-os.mjs', import.meta.url)), join(at, 'business'), '--settings', path], { encoding: 'utf8', stdio: 'pipe' })
}
async function read(at) {
  const keep = sqliteKeep(join(at, 'business/data'))
  try { return await keep.all() } finally { await keep.close() }
}
for (const name of ['printing', 'agency']) test('print and repeat ' + name, async t => {
  const at = temp(t), input = file(name)
  command(at, input)
  const before = await read(at), { held } = before
  assert.ok(existsSync(join(at, 'business/package.json')))
  assert.deepEqual(faultsIn(held), [])
  assert.deepEqual(held.house[0].settings, input)
  assert.equal(held.house[0].lang, name === 'printing' ? 'vi' : 'en')
  for (const part of ['till','stock','orders','goods']) assert.equal(isOn(held.house[0], part), name === 'printing')
  assert.equal(held.gate.length, name === 'printing' ? 5 : 2)
  assert.equal(held.role.length, 2)
  if (name === 'printing') {
    assert.equal(held.table.find(t => t.id === 'stock').stock.field, 'count')
    assert.equal(held.table.some(t => ['orders','counter'].includes(t.id)), false)
    assert.equal(held.table.find(t => t.id === 'stock').sell.price, 'price')
  }
  const bytes = () => createHash('sha256').update(readFileSync(join(at, 'business/data/business.db'))).digest('hex')
  const directory = () => readdirSync(join(at, 'business/data'))
  const unchanged = bytes(), files = directory()
  assert.match(command(at, input), /up to date/)
  assert.equal(bytes(), unchanged)
  assert.deepEqual(directory(), files)
  assert.deepEqual(await read(at), before)
  input.business.name += ' II'
  command(at, input)
  const after = await read(at)
  assert.equal(after.at, before.at + 1)
  assert.equal(after.held.house[0].name, input.business.name)
  assert.deepEqual(after.held.row, held.row)
})
test('invalid input names the path before any folder or agent edit', async t => {
  const at = temp(t), bad = agency()
  delete bad.business.currency
  assert.throws(() => command(at, bad), /business.currency/)
  assert.equal(existsSync(join(at, 'business')), false)
  const box = boxOf(), before = snapshot(box)
  for (const [change, path] of [
    [s => s.tables[0].stages[1].approveBy = [], /tables\[0\].stages\[1\].approveBy/],
    [s => s.tables[0].fields[1].seenBy = ['missing'], /fields\[1\].seenBy/],
    [s => s.tables[0].fields[2].sum = '{oops}', /fields\[2\].sum/],
    [s => s.tables[0].rows[0].values.fee = 'x', /rows\[0\].values.fee/],
    [s => s.packs.shop = 1, /packs.shop/],
    [s => s.roles[1].id = 'junior', /roles\[1\].id/],
    [s => s.tables[0].unknown = 1, /tables\[0\].unknown/],
  ]) {
    const input = agency()
    change(input)
    assert.throws(() => setUp(box, input), path)
    await assert.rejects(applyFile(join(at, 'bad'), input), path)
    assert.deepEqual(snapshot(box), before)
  }
})
test('renames preserve ids, hand-added rows and fields, and one-sided edits', () => {
  const box = boxOf(), s = agency()
  setUp(box, s)
  const table = box.one('table', 'campaigns'), row = box.one('row', 'campaigns.kite')
  box.patch('table', table.id, { fields: [...table.fields, { id: 'own', name: 'Notes', type: 'text' }] })
  box.patch('row', row.id, { values: { ...row.values, title: 'Hand edited', own: 'Keep me' } })
  box.put('row', { ...row, id: 'hand', values: { title: 'Written here' } })
  s.roles[1].name = 'Lead'
  s.tables[0].name = 'Dự án'
  s.tables[0].fields[0].name = 'Project'
  s.tables[0].stages[0].name = 'Proposed'
  s.tables[0].rows[0].values.fee = 38
  setUp(box, s)
  assert.equal(box.one('role', 'manager').name, 'Lead')
  const next = box.one('table', table.id)
  assert.equal(next.name, 'Dự án')
  assert.equal(next.fields[0].name, 'Project')
  assert.equal(next.fields.at(-1).id, 'own')
  assert.equal(next.fields.find(f => f.id === 'stage').options[0].label, 'Proposed')
  assert.equal(box.one('row', 'hand').values.title, 'Written here')
  assert.deepEqual(box.one('row', row.id).values, { ...row.values, title: 'Hand edited', own: 'Keep me', fee: 38 })
  assert.match(setUp(box, s), /up to date/)
})
test('conflicts name both values and roll back unrelated edits', () => {
  const box = boxOf(), s = agency()
  setUp(box, s)
  box.patch('role', 'manager', { name: 'Hand name' })
  const before = snapshot(box)
  s.tables[0].name = 'Also changed'
  s.roles[1].name = 'File name'
  assert.throws(() => setUp(box, s), /role.manager.name.*Hand name.*File name/)
  assert.deepEqual(snapshot(box), before)
})
test('omissions are reported and an ambiguous replacement stops the entire update', () => {
  const box = boxOf()
  setUp(box, agency())
  const before = snapshot(box)
  for (const [change, error] of [
    [t => t.rows.pop(), /Kept/],
    [t => t.fields.push({ ...t.fields.pop(), id: 'replacement' }), /Possible rename/],
    [t => t.stages.pop(), /Kept/],
    [t => t.id = 'projects', /Possible rename/],
  ]) {
    const s = agency()
    change(s.tables[0])
    if (s.tables[0].fields.at(-1).id === 'replacement') delete s.tables[0].rows[0].values.terms
    s.business.name = 'Revised'
    if (error.source === 'Possible rename') {
      assert.throws(() => setUp(box, s), error)
      assert.deepEqual(snapshot(box), before)
      continue
    }
    assert.match(setUp(box, s), error)
    const after = snapshot(box)
    for (const k of ['table','row','gate','role']) assert.deepEqual(after[k], before[k])
    assert.equal(after.house[0].name, 'Revised')
    assert.match(setUp(box, s), /No changes applied.*|Kept/)
    assert.match(setUp(box, agency()), /Applied/)
  }
})
test('set_up uses the same checker and plan, asks the owner, and remembers once across restart', () => {
  const box = boxOf(), input = agency(), bad = agency()
  box.put('person', { ...box.one('person', 'me'), access: 'member', agent: true, boss: 'me', id: 'bot', name: 'Assistant' })
  delete bad.business.currency
  assert.match(act(box, 'bot', 'set_up', { settings: bad }).text, /business.currency/)
  const request = { settings: input, once: 'initial' }, asked = act(box, 'bot', 'set_up', request)
  assert.ok(asked.deed, asked.text)
  const deed = box.one('deed', asked.deed)
  assert.equal(deed.to, 'owner')
  assert.equal(deed.state, 'asks')
  assert.equal(box.one('table', 'campaigns'), undefined)
  const raw = JSON.stringify(['set_up', [['settings', input]]])
  assert.equal(deed.asked, createHash('sha256').update(raw).digest('hex'))
  assert.doesNotMatch(JSON.stringify(asSeen(box, 'bot', 'deed', deed)), /Moonberry|Creator fee|83721/)
  assert.equal(agree(box, deed), 'done')
  assert.deepEqual(box.one('house', 'house').settings, input)
  const direct = boxOf()
  setUp(direct, input)
  assert.deepEqual(box.one('table', 'campaigns').fields, direct.one('table', 'campaigns').fields)
  for (const loaded of [box, new Box(NOWHERE, snapshot(box))]) {
    assert.match(act(loaded, 'bot', 'set_up', request).text, /Done before/)
    assert.match(act(loaded, 'bot', 'set_up', { ...request, settings: file('printing') }).text, /something else/)
    loaded.patch('deed', deed.id, { asked: raw })
    assert.match(act(loaded, 'bot', 'set_up', request).text, /Done before/)
  }
})
test('factory translation preserves privacy, formulas and approvals or names what it cannot express', () => {
  const source = { os: 'factory.client-os/1', industry: 'creator-agency', name: 'Orchard', locale: { language: 'en', currency: 'USD' }, roles: agency().roles.map(({ id, name }) => ({ id, name })),
    objects: [{ id: 'work', name: 'Work', title: 'job', fields: [
      { id: 'job', name: 'Job', type: 'text' }, { id: 'fee', name: 'Fee', type: 'money', sensitive: ['manager'] },
      { id: 'total', name: 'Total', type: 'money', calc: 'fee * 2' }],
      stages: { states: [{ id: 'new', name: 'New' }, { id: 'done', name: 'Done' }], transitions: [{ from: 'new', to: 'done', approval: { roles: ['manager'] } }] } }],
    seed: { work: [{ ref: 'a', job: 'Kite', fee: 2000, stage: 'new' }] } }
  const box = boxOf(), settings = () => fromFile(source, { settings: true })
  setUp(box, settings())
  assert.deepEqual(box.one('table', 'work').fields[1].seenBy, ['manager'])
  assert.equal(box.one('table', 'work').fields[2].sum, '{Fee} * 2')
  assert.deepEqual(box.all('gate')[0].approveBy, ['manager'])
  assert.equal(box.one('row', 'work.a').values.fee, 20)
  source.objects[0].fields[2].calc = 'today()'
  assert.throws(settings, /objects\[0\].fields\[2\].calc/)
})

test('all input mistakes are named together and no file or edit is written', t => {
  const s = agency(), box = boxOf(), prior = snapshot(box)
  delete s.business.currency
  s.tables[0].stages[1].approveBy = ['unknown']
  s.roles[0] = { id: 'junior', name: 'Assistant' }
  s.roles[1].parts.bills.sees = 'bad'
  s.rules = { band: -1, caps: { missing: 10100 } }
  s.approvals = [{ id: 'bad', on: 'discount', approveBy: [] }]
  s.tables[0].rows[1].values.fee = 'x'
  const paths = ['business.currency','tables[0].stages[1].approveBy[0]','roles[0].opens','roles[1].parts.bills.sees','rules.band','rules.caps.missing','approvals[0].on','approvals[0].approveBy','tables[0].rows[1].values.fee']
  const at = temp(t)
  for (const run of [() => setUp(box, s), () => command(at, s)]) assert.throws(run, error => {
    for (const path of paths) assert.ok(error.message.includes(path), error.message)
    return true
  })
  assert.equal(existsSync(join(at, 'business')), false)
  assert.deepEqual(snapshot(box), prior)
})
test('formula ids survive file and hand renames, including linked fields', async () => {
  const { read, rename } = await work('fields/values.ts')
  const box = boxOf(), s = file('printing'), t = s.tables[1]
  t.fields.at(-1).sum = '{count} * {cost}'
  s.tables.push({ id: 'jobs', name: 'Jobs', fields: [{ id: 'title', name: 'Title', type: 'text' }, { id: 'paper', name: 'Stock', type: 'link', to: 'stock' }, { id: 'amount', name: 'Amount', type: 'sum', sum: '{paper.cost} * 2' }] })
  const total = () => read(box, box.one('table', 'stock'), box.one('row', 'stock.blue'), box.one('table', 'stock').fields.at(-1))
  setUp(box, s)
  assert.equal(total(), 200 * 7321)
  t.fields[3].name = 'Giá nhập'
  setUp(box, s)
  assert.equal(total(), 200 * 7321)
  assert.equal(box.one('table', 'jobs').fields.at(-1).sum, '{Stock.Giá nhập} * 2')
  const live = box.one('table', 'stock')
  rename(box, live, 'Hand cost', live.fields[3])
  t.fields.at(-1).sum = '{cost} * 3'
  setUp(box, s)
  assert.equal(total(), 3 * 7321)
  assert.equal(box.one('table', 'jobs').fields.at(-1).sum, '{Stock.Hand cost} * 2')
})
test('the file uses the app’s existing roles, till limits and six gate types', async () => {
  const { allowance } = await work('order-rules/selling.ts')
  const { gateSays } = await work('yes/say.ts'), { meets } = await work('yes/gate.ts')
  const box = boxOf(), s = file('printing')
  Object.assign(s.roles[1], { builds: true, gives: true })
  s.approvals.push({ id: 'review', on: 'row', table: 'stock', does: 'change', fields: ['price'], approveBy: ['manager'] })
  setUp(box, s)
  for (const role of s.roles) {
    box.put('person', { id: role.id, roles: [role.id], access: 'member' })
    assert.equal(allowance(box, role.id).limit, s.rules.caps[role.id])
    const applied = box.one('role', role.id)
    for (const key of Object.keys(role)) assert.deepEqual(applied[key], role[key])
  }
  assert.equal(allowance(box, 'unassigned').limit, 500)
  assert.deepEqual(box.all('gate').map(g => g.on), ['refund','send','cancel','off','rights','row'])
  for (const lang of ['en','vi']) assert.match(gateSays(box, box.one('gate','refund'), lang), /Quản lý/)
  const bill = price => ({ of: 'bill', item: 'one', was: null, now: { way: 'in', state: 'sent', lines: [{ count: 1, price }], tax: '0', currency: 'VND' } })
  assert.equal(meets(box, box.one('gate','invoice'), bill(5000000)), false)
  assert.equal(meets(box, box.one('gate','invoice'), bill(5000001)), true)
  const partial = structuredClone(s)
  partial.tables.pop()
  partial.approvals.pop()
  partial.roles[0].name = 'Staff'
  assert.match(setUp(box, partial), /Kept tables.stock/)
  assert.equal(box.one('role', 'junior').name, 'Staff')
  assert.equal(box.one('row', 'stock.blue').values.count.n, 200)
  assert.ok(box.one('gate','review'))
})

test('renaming a gate or stock row stops the printer and identifies both ids', async t => {
  const input = file('printing'), at = temp(t)
  const folder = join(at, 'business')
  await applyFile(folder, input, () => {})
  const before = await read(at)
  for (const [id, next] of [['void','stockedit'], ['blue','green']]) {
    const edit = structuredClone(input)
    edit.business.name = 'Other'
    const value = [...edit.approvals, ...edit.tables[1].rows].find(r => r.id === id)
    value.id = next
    await assert.rejects(applyFile(folder, edit), new RegExp('Possible rename.*' + id + '.*' + next))
    assert.deepEqual(await read(at), before)
  }
})
test('offline updates require an exclusive database even after WAL truncation', async t => {
  const at = temp(t), folder = join(at, 'business'), data = join(folder, 'data'), input = agency()
  await applyFile(folder, input, () => {})
  const { settingsKeep } = await work('server/keep.ts')
  const app = sqliteKeep(data)
  try {
    // tidy() only has work after erasure. Establish the empty-WAL
    // precondition explicitly, with the application still holding its lock.
    const db = new DatabaseSync(join(data, 'business.db'))
    try { assert.equal(db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get().busy, 0) }
    finally { db.close() }
    assert.equal(readFileSync(join(data, 'business.db-wal')).length, 0)
    input.business.name = 'Later'
    await assert.rejects(applyFile(folder, input), /running/)
    assert.notEqual((await app.all()).held.house[0].name, 'Later')
  } finally { await app.close() }
  const held = settingsKeep(data)
  try { assert.throws(() => settingsKeep(data), /running/) } finally { await held.close() }
  assert.match(await applyFile(folder, input), /Applied/)
})
test('a starting app explains a settings update and a killed printer releases its lock', async t => {
  const at = temp(t), folder = join(at, 'business'), data = join(folder, 'data'), input = agency()
  await applyFile(folder, input, () => {})
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    import { work } from '${new URL('lay.mjs', import.meta.url).href}'
    const { settingsKeep } = await work('server/keep.ts')
    const held = settingsKeep(process.argv[1])
    await held.all()
    process.on('message', () => {})
    process.send('locked')
  `, data], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
  const closed = once(child, 'exit')
  try {
    assert.equal((await Promise.race([once(child, 'message'), closed]))[0], 'locked')
    assert.throws(() => sqliteKeep(data), /business is being updated/)
  } finally { child.kill('SIGKILL'); await closed }
  const app = sqliteKeep(data)
  try { assert.equal((await app.all()).held.house[0].name, input.business.name) } finally { await app.close() }
  assert.match(await applyFile(folder, input), /up to date/)
})
test('reject a stale print before writing the log', async t => {
  const at = temp(t), folder = join(at, 'business'), input = agency()
  await assert.rejects(applyFile(folder, input, dir => {
    const keep = sqliteKeep(join(dir, 'data'))
    // A scaffold that populated its own first record after planning.
    const task = keep.write([{ id: 'added', n: 1, item: 'x', of: 'role', by: 'me', at: 1, was: null, now: { id: 'x' }, whole: { id: 'x' } }])
    void task.then(() => keep.close())
  }), /changed during print/)
  assert.equal(existsSync(folder), false)
})
test('each changed right, private field, cap and approval shows its previous value', () => {
  const box = boxOf(), s = file('printing')
  setUp(box, s)
  const old = structuredClone(s)
  s.rules.caps.junior = 100
  s.roles[0].parts.orders.change = false
  s.tables[1].fields[3].seenBy = []
  s.approvals[0].approveBy = ['owner']
  const report = setUp(box, s)
  assert.match(report, /rules.caps.junior 1000 → 100/)
  assert.match(report, /role.junior.parts.orders.change true → false/)
  assert.match(report, /table.stock.cost.seenBy \["manager"\] → \[\]/)
  assert.match(report, /gate.refund.approveBy \["manager"\] → \["owner"\]/)
  assert.match(setUp(box, old), /rules.caps.junior 100 → 1000/)
})
test('manual local and linked formulas follow a renamed private field and remain private', () => {
  const box = boxOf(), s = file('printing')
  setUp(box, s)
  const add = (id, ...fields) => box.patch('table', id, { fields: [...box.one('table', id).fields, ...fields] })
  add('stock', { id: 'double', name: 'Double', type: 'sum', sum: '{Giá vốn} * 2' })
  add('buyers', { id: 'item', name: 'Giấy', type: 'link', to: 'stock' }, { id: 'triple', name: 'Triple', type: 'sum', sum: '{Giấy.Giá vốn} * 3' })
  s.tables[1].fields[3].name = 'Giá nhập'
  setUp(box, s)
  box.put('person', { id: 'staff', roles: ['junior'], access: 'member' })
  for (const [id, sum] of [['stock', '{Giá nhập} * 2'], ['buyers', '{Giấy.Giá nhập} * 3']]) {
    const t = box.one('table', id)
    assert.equal(t.fields.at(-1).sum, sum)
    assert.ok(!asSeen(box, 'staff', 'table', t).fields.some(f => f.id === t.fields.at(-1).id))
  }
})
test('every shop chooses its pricing rule, with exact cap and cost boundaries', async () => {
  const { priceStop, priceMessage } = await work('order-rules/selling.ts')
  const box = boxOf(), s = file('printing')
  delete s.rules.agreedPrices
  assert.throws(() => setUp(box, s), /rules.agreedPrices/)
  s.rules.agreedPrices = 'countTowardCap'
  setUp(box, s)
  box.put('person', { id: 'staff', roles: ['junior'], access: 'member' })
  const stop = (price, cents = 0, who = 'staff') => priceStop(box, { id: 'o', lines: [{ id: 'line', stock: 'stock.blue', price, count: 1 }], off: { cents }, discountReason: 'sale' }, who, 'preview')
  const till = box.one('house','house').till
  const { caps, band, sellZero } = till.selling
  box.patch('house','house',{ till: { ...till, selling: { caps, band, sellZero } } })
  assert.equal(stop(10800), undefined)
  assert.equal(stop(10799), 'limit')
  assert.equal(stop(11000, 200), undefined)
  assert.equal(stop(11000, 201), 'limit')
  assert.equal(stop(7200), 'limit')
  assert.equal(priceMessage(box, 'limit'), priceMessage(box, 'loss'))
  s.rules.agreedPrices = 'downToCost'
  setUp(box, s)
  assert.equal(stop(7321), undefined)
  assert.equal(stop(7320), 'loss')
  assert.equal(stop(7320, 0, 'me'), undefined)
  assert.equal(stop(12000, 1200), undefined)
  assert.equal(stop(12000, 1201), 'limit')
})

test('personal exceptions require an existing staff id, report closed records and fail atomically', t => {
  const at = temp(t), box = boxOf(), s = file('printing')
  s.exceptions = [{ id: 'old', deny: ['stock.cost'] }]
  assert.throws(() => setUp(box, s), /Print first without exceptions, add staff, then add the exceptions/)
  assert.throws(() => command(at, s), /Print first without exceptions, add staff, then add the exceptions/)
  assert.equal(existsSync(join(at, 'business')), false)
  const staff = { id: 'old', email: '', name: 'Old', access: 'member', role: '', roles: ['manager'], team: '', left: 1 }
  box.put('person', staff)
  assert.match(setUp(box, s), /exceptions.old for a closed staff record/)
  s.business.name += ' II'
  assert.match(setUp(box, s), /closed staff record/)
  assert.equal(box.one('house','house').name, s.business.name)
  assert.deepEqual(box.one('person','old').exception.deny, ['stock.cost'])
  const before = snapshot(box)
  for (const [entry, message] of [
    [{ id: 'missing', read: ['stock.cost'] }, /exceptions.missing.*staff record ID/],
    [{ id: 'me', deny: ['stock.cost'] }, /denial.*owner/],
    [{ id: 'old', read: ['stock.cost'] }, /repeats this staff/],
    [{ id: 'another', deny: ['stock.nope'] }, /stock.nope/],
    [{ id: 'another', rights: ['orders.missing'] }, /orders.missing/],
    [{ id: 'another', screens: ['missing'] }, /missing.*screen/],
  ]) {
    assert.throws(() => setUp(box, { ...s, business: { ...s.business, name: 'Unapplied' }, exceptions: [...s.exceptions, entry] }), message)
    assert.deepEqual(snapshot(box), before)
  }
  box.patch('person', 'old', { left: undefined })
  const view = () => asSeen(box, 'old', 'row', box.one('row', 'stock.blue')).values
  assert.equal(view().cost, undefined)
  assert.match(setUp(box, { ...s, exceptions: [] }), /Kept exceptions.old/)
  assert.equal(view().cost, undefined)
  s.exceptions[0].deny = []
  assert.match(setUp(box, s), /exceptions.old.deny.*stock.cost.*→ \[\]/)
  assert.equal(view().cost, 7321)
  assert.match(setUp(box, s), /up to date/)
})

test('named reads only open the specified field on rows already visible, never another login or edits', async () => {
  const box = boxOf(), s = file('printing')
  for (const id of ['one','two']) box.put('person', { id, name: id, email: 'shared@example.invalid', access: 'member', roles: ['junior'], team: '', role: '' })
  s.roles[0].tables.stock.change = true
  s.exceptions = [{ id: 'one', read: ['stock.cost'] }]
  setUp(box, s)
  const row = box.one('row','stock.blue'), view = id => asSeen(box, id, 'row', row).values
  assert.equal(view('one').cost, 7321)
  assert.equal(view('two').cost, undefined)
  assert.equal(view('one').margin, undefined)
  const { mayWrite, sees } = await work('server/sight.ts')
  assert.notEqual(mayWrite(box, 'one', { of: 'row', was: row, now: { ...row, values: { ...row.values, cost: 1 } } }), true)
  s.exceptions.push({ id: 'two', deny: ['stock.cost'] })
  setUp(box, s)
  assert.equal(view('one').cost, undefined)
  s.exceptions[1].deny = []
  setUp(box, s)
  box.patch('role', 'junior', { tables: { buyers: { sees: 'all' } } })
  assert.equal(sees(box, 'one', 'row', row), false)
})

test('the margin report nets returns, restoring cost only for resalable stock', async () => {
  const { earnedOf, sumUp } = await work('profit/earned.ts')
  const box = boxOf()
  setUp(box, file('printing'))
  const row = 'stock.blue', by = 'me', at = day => Date.parse(day + 'T12:00:00Z')
  box.patch('row', row, { lots: { by: 'first', at: 0, on: '2026-01-01' } })
  box.put('batch', { id: 'lot', row, code: 'L1', came: '2026-01-01', cents: 400, by, at: 1 })
  const trip = (id, day, what, n, more) => box.put('trip', { id, row, batch: 'lot', do: what, n, on: day, at: at(day), by, ...more })
  trip('in','2026-01-01','in',3)
  trip('out','2026-01-02','out',3,{ order: 'o' })
  box.put('order', { id: 'o', number: 'O', who: 'Walk-in', state: 'over', by, at: at('2026-01-02'), currency: 'VND', steps: [],
    lines: [{ id: 'l', stock: row, words: 'Paper', count: 3, price: 1000, tax: '0' }],
    back: [{ id: 'r', by, at: at('2026-01-03'), lines: [{ line: 'l', count: 1 }] }] })
  const totals = () => {
    const { net, cost, earned, share } = sumUp(earnedOf(box).facts)
    return [net, cost, earned, share]
  }
  assert.deepEqual(totals(), [2000,1200,800,40])
  trip('restock','2026-01-03','in',1,{ order: 'o', undoes: 'out' })
  assert.deepEqual(totals(), [2000,800,1200,60])
})

test('settings rename rule messages inside conditions, waits and lists in one pass', () => {
  const box = boxOf(), s = file('printing')
  setUp(box,s)
  const sms = { do: 'say', words: '{Tên khách} / {Điện thoại} / {Unknown}' }
  const then = [{ do: 'if', yes: [{ do: 'each', then: [sms] }], no: [{ do: 'wait', for: { is: 'until', met: [sms], else: [sms] } }] }]
  for (const id of ['buyers','stock']) box.put('rule', { id, when: { table: id }, then })
  const [a,b] = s.tables[0].fields
  ;[a.name,b.name] = [b.name,a.name]
  setUp(box,s)
  const expected = '{Điện thoại} / {Tên khách} / {Unknown}', [branch] = box.one('rule','buyers').then
  assert.equal(branch.yes[0].then[0].words, expected)
  assert.equal(branch.no[0].for.met[0].words, expected)
  assert.equal(branch.no[0].for.else[0].words, expected)
  assert.deepEqual(box.one('rule','stock').then, then)
  assert.match(setUp(box,s), /up to date/)
})

test('named approvers need the pages, access and action for each approval', () => {
  const s = file('printing'), box = boxOf()
  s.roles[1].opens = ['tables','yes']
  s.roles[1].parts.orders.sees = 'none'
  s.roles[1].parts.bills.change = false
  assert.throws(() => setUp(box,s), error => {
    for (const index of [0,1,2,3]) assert.ok(error.message.includes('approvals[' + index + '].approveBy[0]'),error.message)
    assert.match(error.message,/manager.*orders/)
    return true
  })
  assert.equal(box.all('gate').length,0)
  for (const change of [r => r.opens.splice(r.opens.indexOf('orders'),1), r => r.parts.orders.change = false, r => r.parts.orders.sees = 'own']) {
    const bad = file('printing')
    change(bad.roles[1])
    assert.throws(() => setUp(box,bad),/approveBy.*orders/)
  }
  const a = agency()
  a.roles[1].tables.campaigns.change = false
  assert.throws(() => setUp(box,a),/stages.*approveBy.*campaigns/)
})

test('a down-to-cost refusal cannot silently omit its audit callback', async () => {
  const box = boxOf(), s = file('printing')
  s.rules.agreedPrices = 'downToCost'
  setUp(box,s)
  const { priceStop } = await work('order-rules/selling.ts')
  assert.throws(() => priceStop(box, { id: 'o', lines: [{ id: 'l', stock: 'stock.blue', count: 1, price: 100 }] }, 'staff'), /audit/i)
})

test('denied file and hours actions also apply where staff normally need no permission', async () => {
  const { stopped, limitsOf } = await work('roles/rights.ts')
  const box = boxOf(), s = file('printing')
  box.put('person', { id: 'staff', access: 'member', roles: ['manager'], email: '' })
  box.put('person', { id: 'helper', access: 'member', roles: ['manager'], email: '', agent: true, boss: 'staff' })
  setUp(box,s)
  const stop = (id, of) => {
    const p = box.one('person',id)
    return stopped(box, p, limitsOf(box,p), of, null, { id: 'new' }, () => true)
  }
  assert.equal(stop('staff','file'),undefined)
  s.exceptions = [{ id: 'staff', rights: ['files.add','hours.add'] }]
  setUp(box,s)
  for (const id of ['staff','helper']) for (const of of ['file','week']) assert.equal(stop(id,of)?.why,'part')
})

test('assignment names one person column and keeps the chosen links on repeat', () => {
  const box = boxOf(), s = agency(), creators = s.tables.find(t => t.id === 'creators')
  assert.deepEqual(creators?.assignment, { field: 'manager', teamScoped: true })
  setUp(box, s)
  for (const wrong of [{ field: 'title' }, { field: 'missing' }, { field: 'manager', follows: ['jobs'] },
    { field: 'manager', follows: ['orders','orders'] }, { field: 'manager', unassigned: 'yes' }, { field: 'manager', reassign: 1 }]) {
    creators.assignment = wrong
    assert.throws(() => setUp(box, s), /tables\[1\].assignment/)
  }
  creators.assignment = { field: 'manager', teamScoped: true, follows: [], unassigned: true }
  assert.match(setUp(box, s), /table.creators.assignment/)
  assert.deepEqual(box.one('table','creators').assignment, creators.assignment)
  delete creators.assignment
  setUp(box,s)
  assert.equal(box.one('table','creators').assignment.unassigned, true)
  creators.assignment = false
  setUp(box,s)
  assert.equal(box.one('table','creators').assignment, false)
})
