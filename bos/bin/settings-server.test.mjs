// Real sign-ins, SQLite, server projections, live changes and the agent's tool.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerHooks, createRequire } from 'node:module'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { work } from './lay.mjs'

const { serve } = await work('server/server.ts'), { sqliteKeep } = await work('server/keep.ts')
const { sees, asSeen } = await work('server/sight.ts'), { hands } = await work('hands/mcp.ts')
const { Box } = await work('base/box.ts'), { bare } = await work('bare.ts'), { NOWHERE } = await work('hands/trial.ts')
const { setUp } = await work('hands/shape.ts'), { KINDS, newId } = await work('base/model.ts')
const { act } = await work('hands/deeds.ts')
const { needsYes, maySay, change, missingApprover } = await work('yes/gate.ts')
// lay stubs visual assets. Supply the same embedded font bytes as the PDF build.
registerHooks({ resolve(name, from, next) {
  if (!name.endsWith('.ttf?inline')) return next(name, from)
  const data = readFileSync(createRequire(import.meta.url).resolve(name.split('?')[0])).toString('base64')
  return { shortCircuit: true, url: 'data:text/javascript,export default "data:font/ttf;base64,' + data + '"' }
} })
const file = JSON.parse(readFileSync(new URL('settings-agency.json', import.meta.url)))
const person = (id, roles, extra = {}) => ({ id, name: id, roles, access: 'member', email: '', team: '', role: '', ...extra })
function business() {
  const box = new Box(NOWHERE, bare())
  setUp(box, file)
  box.put('role', { ...box.one('role', 'junior'), id: 'later', name: 'Later', rest: { sees: 'all' } })
  for (const p of [person('helper', ['junior']), person('producer', ['junior', 'manager']), person('other', ['manager']),
    person('unassigned'), person('newcomer', ['later']), person('assistant', ['manager'], { agent: true, boss: 'helper' }),
    person('ownerbot', ['junior'], { agent: true, boss: 'me' }), person('proxy', ['manager'], { agent: true, boss: 'producer' })]) box.put('person', p)
  return box
}
/** What a PDF says, read by the reader we ship: a program of the machine is not there on every machine. */
async function wordsOf(pdf) {
  const book = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise, pages = []
  for (let n = 1; n <= book.numPages; n++) pages.push((await (await book.getPage(n)).getTextContent()).items.map(one => one.str + (one.hasEOL ? '\n' : '')).join(''))
  return pages.join('\n')
}
const hidden = data => assert.doesNotMatch(JSON.stringify(data), /83721|18763|167442|Moonberry|Creator fee|Double fee|Private terms|"fee"|"terms":"|"id":"budget"|"settings":/)
const all = box => Object.fromEntries(KINDS.map(kind => [kind, box.all(kind)]))
test('owner only baseline, including history, and private columns without a role', () => {
  const box = business(), home = box.one('house', 'house')
  const deed = { id: 'request', by: 'me', at: 1, tool: 'set_up', told: '', state: 'asks', changes: [change('house', home, home, 'me', 1)] }
  for (const who of ['unassigned', 'ownerbot', 'helper']) {
    hidden(asSeen(box, who, 'house', home))
    hidden(asSeen(box, who, 'deed', deed))
    hidden(asSeen(box, who, 'row', box.one('row', 'campaigns.kite')))
  }
})
test('a different person holding a named role approves, including new rows and requests by agents', () => {
  const box = business(), row = box.one('row', 'campaigns.kite'), gate = box.all('gate').find(g => g.does === 'change')
  const step = [change('row', row, { ...row, values: { ...row.values, stage: 'released' } }, 'producer', 1)]
  assert.equal(needsYes(box, 'producer', step)?.needs, 1)
  assert.equal(needsYes(box, 'producer', [{ ...step[0], was: null }])?.needs, 1)
  assert.equal(needsYes(box, 'producer', step, ['other']), null)
  assert.equal(maySay(box, gate, 'helper', 'producer'), false)
  assert.equal(maySay(box, gate, 'producer', 'proxy'), false)
  assert.equal(maySay(box, gate, 'proxy', 'producer'), false)
  box.drop('person', 'other')
  assert.equal(needsYes(box, 'me', step), null)
  assert.match(missingApprover(box, 'producer', step), /different person/)
  assert.equal(needsYes(box, 'producer', step)?.needs, 1)
  const answer = act(box, 'proxy', 'put_rows', { table: 'Campaigns', rows: [{ row: 'Paper comet', values: { Stage: 'Released' } }] })
  assert.match(answer.text, /different person/)
})
const origin = 'https://studio.test'
async function enter(os, who) {
  let cookie = ''
  async function request(path, body, headers, expected = 200) {
    const answer = await os.fetch(new Request(origin + path, { method: body ? 'POST' : 'GET', headers: { origin, cookie, ...headers }, body: body ? JSON.stringify(body) : undefined }), '127.0.0.1')
    if (answer.headers.has('set-cookie')) cookie = answer.headers.get('set-cookie').split(';')[0]
    if (![expected].flat().includes(answer.status)) assert.fail(path + ' ' + answer.status + ' ' + (await answer.text()).slice(0, 200))
    return answer
  }
  await request('/api/door', { link: (await os.link(who)).split('/').at(-1) })
  return request
}
async function follow(request, action, marker) {
  const { at } = await (await request('/api/all')).json()
  const reader = (await request('/api/follow?from=' + at)).body.pipeThrough(new TextDecoderStream()).getReader()
  const timer = setTimeout(() => reader.cancel(), 2500)
  let heard = ''
  try {
    await action()
    while (!heard.includes(marker)) {
      const { value, done } = await reader.read()
      if (done) break
      heard += value
    }
    assert.ok(heard.includes(marker), heard)
    return heard
  } finally { clearTimeout(timer); await reader.cancel() }
}
async function server(t, initial = business()) {
  const keepAt = mkdtempSync(join(tmpdir(), 'settings-server-'))
  const keep = sqliteKeep(keepAt)
  const os = await serve({ keep, first: () => all(initial), hands: (req, who, box) => hands(req, who, box, sees) })
  t.after(async () => { await os.close(); rmSync(keepAt, { recursive: true, force: true }) })
  return { ...os, big: keep.big, keep }
}
test('signed-in junior, later role, unassigned and multi-role users receive only allowed columns', async t => {
  const os = await server(t)
  for (const who of ['me', 'producer', 'helper', 'newcomer', 'unassigned']) {
    const request = await enter(os, who), allowed = ['me', 'producer'].includes(who)
    const boot = await (await request('/api/boot?parts=1', null, { 'x-opening': 'preview' })).json()
    const parts = await (await request('/api/parts?key=' + boot.parts)).json()
    const opened = await (await request('/api/all')).json()
    const page = await (await request('/api/k/row?limit=1')).json()
    assert.ok(page.nextCursor)
    const more = await (await request('/api/k/row?limit=1&cursor=' + encodeURIComponent(page.nextCursor))).json()
    assert.match(JSON.stringify(page.rows), /Paper comet/)
    assert.match(JSON.stringify(more.rows), /Sunbeam/)
    assert.equal(opened.held.row[0].values.fee, allowed ? 83721 : undefined)
    assert.equal(opened.held.row[0].values.terms, who === 'me' ? 'Moonberry' : undefined)
    if (!allowed) hidden([boot, parts, opened, page, more])
    const find = async q => (await (await request('/api/find?q=' + q)).json()).hits
    assert.ok((await find('comet')).length)
    assert.equal(!!(await find('Moonberry')).length, who === 'me')
  }
})
test('follow, write, export, printed PDF, calculated amounts and agent answers', async t => {
  const os = await server(t), owner = await enter(os, 'me'), junior = await enter(os, 'helper')
  const put = (who, values) => os.write(who, [{ of: 'row', id: newId(), by: who, at: 1, item: 'campaigns.kite', was: { values: Object.fromEntries(Object.keys(values).map(k => [k, os.box.one('row', 'campaigns.kite').values[k]])) }, now: { values } }])
  for (const who of ['helper','unassigned','newcomer']) await assert.rejects(put(who, { fee: 49 }))
  for (const request of [owner, junior]) {
    const { takeOut } = await work('sheets-in/bring.ts')
    const browser = new Box(NOWHERE, (await (await request('/api/all')).json()).held)
    const csv = takeOut(browser, browser.one('table', 'campaigns'), browser.all('row'))
    assert.match(csv, /Paper comet/)
    if (request === junior) hidden(csv)
    else assert.match(csv, /Moonberry/)
    const pdf = await (await request('/api/paper?of=table&id=campaigns')).arrayBuffer()
    const text = await wordsOf(pdf)
    assert.match(text, /Paper comet/)
    if (request === junior) hidden(text)
    else assert.match(text, /Moonberry/)
  }
  for (const agent of ['assistant', 'ownerbot']) {
    const { key } = await (await owner('/api/keys', { agent })).json()
    assert.ok(key)
    const answer = await (await junior('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'rows', arguments: { table: 'Campaigns' } } }, { authorization: 'Bearer ' + key, 'content-type': 'application/json' })).text()
    assert.match(answer, /Paper comet/)
    hidden(answer)
  }
  const live = await follow(junior, () => put('me', { title: 'Changed', fee: 837210 }), 'Changed')
  hidden(live)
  hidden(await (await junior('/api/steps/campaigns.kite')).text())
})
test('revoking a role tells an open page to discard its copy', async t => {
  const os = await server(t), request = await enter(os, 'producer')
  assert.match(await (await request('/api/all')).text(), /83721/)
  const table = os.box.one('table', 'campaigns')
  const next = { ...table, fields: table.fields.map(f => f.id === 'fee' ? { ...f, seenBy: [] } : f) }
  const page = await (await request('/api/k/row?limit=1')).json()
  const fresh = await follow(request, () => os.write('me', [change('table', table, next, 'me', Date.now())]), 'event: all')
  const copy = JSON.parse(fresh.split('event: all').at(-1).split('data: ')[1].split('\n')[0])
  assert.equal(copy.row[0].values.title, 'Paper comet')
  hidden(copy)
  await request('/api/k/row?cursor=' + encodeURIComponent(page.nextCursor), null, {}, 400)
  hidden(await (await request('/api/all')).json())
})

test('a lone approver gets a 403 with an explanation and no pending request', async t => {
  const box = business()
  box.drop('person', 'other')
  const os = await server(t, box), request = await enter(os, 'producer')
  const response = await request('/api/changes', { changes: [{ id: newId(), of: 'row', item: 'campaigns.kite', by: 'producer', at: 1, was: { values: { stage: 'draft' } }, now: { values: { stage: 'released' } } }] }, {}, 403)
  assert.match((await response.json()).why, /different person/)
  assert.equal(os.box.one('row', 'campaigns.kite').values.stage, 'draft')
  assert.equal(os.box.all('deed').length, 0)
})
test('agent proposal and retry survive a real server restart with no private text in the reply', async t => {
  const path = mkdtempSync(join(tmpdir(), 'settings-restart-'))
  const first = () => {
    const h = bare()
    h.person.push(person('bot', [], { agent: true, boss: 'me' }))
    return h
  }
  const start = () => serve({ keep: sqliteKeep(path), first, hands: (req, who, box) => hands(req, who, box, sees) })
  let os = await start()
  t.after(async () => { await os.close(); rmSync(path, { recursive: true, force: true }) })
  const initial = await enter(os, 'me')
  const { key } = await (await initial('/api/keys', { agent: 'bot' })).json()
  const request = async (client, settings) => {
    const result = await (await client('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'set_up', arguments: { settings, once: 'first' } } }, { authorization: 'Bearer ' + key, 'content-type': 'application/json' })).json()
    hidden(result)
    return result.result.content[0].text
  }
  assert.match(await request(initial, file), /waits/)
  assert.equal(os.box.all('deed')[0].to, 'owner')
  await os.close()
  os = await start()
  const owner = await enter(os, 'me')
  assert.match(await request(owner, file), /Done before/)
  assert.match(await request(owner, { ...file, business: { ...file.business, name: 'Other' } }), /something else/)
  assert.equal(os.box.all('deed').length, 1)
  await yes(owner, os.box.all('deed')[0].id)
  assert.deepEqual(os.box.one('house', 'house').settings, file)
  assert.match(await request(owner, file), /Done before/)
})

// Drive the same till and answer functions as the pages, from the signed-in
// server copy. Send their edits through the normal HTTP write endpoint.
async function page(request, act, status = 200) {
  const { held } = await (await request('/api/all')).json()
  const box = new Box(NOWHERE, held), changes = []
  box.heed(step => changes.push(...step), true)
  const result = await act(box)
  assert.ok(changes.length)
  const { slim } = await work('base/merge.ts')
  await request('/api/changes', { changes: changes.map(c => ({ ...c, ...slim(c.was, c.now) })) }, {}, status)
  return result
}
async function yes(request, id, status = 200) {
  const { agree } = await work('hands/answer.ts')
  await page(request, box => assert.equal(agree(box, box.one('deed', id)), 'done'), status)
}
test('shop employee sells at the real till and a manager approves the refund', async t => {
  const { peopleTables, addBuyer } = await work('customers/who.ts')
  const { sources } = await work('customers/intake.ts')
  const { openDrawer, sell, giveBack } = await work('till/acts.ts')
  const { tillsOf } = await work('till/drawer.ts')
  const { goodsOf, lineFor } = await work('till/goods.ts')
  const shop = new Box(NOWHERE, bare())
  setUp(shop, JSON.parse(readFileSync(new URL('settings-printing.json', import.meta.url))))
  shop.put('person', person('staff', ['junior']))
  shop.put('person', person('lead', ['manager']))
  const os = await server(t, shop), staff = await enter(os, 'staff'), lead = await enter(os, 'lead')
  const privateData = /:(?:7321|4679)\b|Giá vốn|Lãi|"margin"|:"cost"|"cost":(?!\[)/
  const check = async () => {
    const data = await (await staff('/api/all')).json()
    assert.doesNotMatch(JSON.stringify(data), privateData)
    assert.equal(data.held.row.find(r => r.id === 'stock.blue').values.price, 12000)
    return data.held
  }
  await check()
  assert.match(await (await lead('/api/all')).text(), /7321/)
  const buyer = await page(staff, box => {
    assert.equal(peopleTables(box)[0].id, 'buyers')
    return addBuyer(box, { name: 'Mây Trắng', source: sources(box)[0] })
  })
  const drawer = await page(staff, box => openDrawer(box, tillsOf(box.one('house', 'house'))[0], 0))
  const sale = await page(staff, box => {
    const line = lineFor(goodsOf(box)[0])
    assert.equal(line.price, 12000)
    const result = sell(box, { id: newId(), row: buyer.id, who: 'Mây Trắng', lines: [line] }, [{ way: 'cash', amount: line.price }], drawer)
    assert.equal(result.state, 'over', String(result))
    return result
  })
  const sold = await check()
  assert.equal(sold.order[0].row, buyer.id)
  assert.equal(sold.payment[0].order, sale.id)
  assert.equal(sold.payment[0].amount, 12000)
  await page(staff, box => assert.equal(giveBack(box, sale.id, [{ line: sale.lines[0].id, count: 1 }], drawer, { why: 'Đổi giấy' }), undefined), 202)
  assert.equal(os.box.all('payment').length, 1)
  const pending = (await (await lead('/api/all')).json()).held.deed.find(d => d.state === 'asks')
  // This return carries no counter receipt, so it is held like any other that goes back.
  assert.deepEqual(pending.gates, ['refund', 'reversal'])
  await yes(lead, pending.id)
  assert.equal(os.box.one('deed', pending.id).said.by, 'lead')
  const paid = (await check()).payment
  assert.equal(paid.length, 2)
  assert.equal(paid.find(p => p.dir === 'back').amount, 12000)
})

async function settingsAgent(os) {
  const owner = await enter(os, 'me')
  const { key } = await (await owner('/api/keys', { agent: 'ownerbot' })).json()
  const send = async (settings, once) => {
    const response = await owner('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'set_up', arguments: { settings, once } } }, { authorization: 'Bearer ' + key, 'content-type': 'application/json' })
    return (await response.json()).result
  }
  const proposal = async once => (await (await owner('/api/all')).json()).held.deed.find(d => d.once === once)
  return { owner, send, proposal }
}
test('live settings replies hide private conflicts and the owner can approve a changed file', async t => {
  const box = business(), row = box.one('row', 'campaigns.kite')
  box.patch('row', row.id, { values: { ...row.values, terms: 'Hand-only marker' } })
  const os = await server(t, box), { owner, send, proposal } = await settingsAgent(os)
  const invalid = structuredClone(file)
  delete invalid.business.currency
  invalid.tables[0].stages[1].approveBy = ['absent']
  const wrong = await send(invalid, 'invalid')
  assert.match(wrong.content[0].text, /business.currency/)
  assert.match(wrong.content[0].text, /approveBy/)
  assert.equal(os.box.all('deed').length, 0)
  const bad = structuredClone(file), good = structuredClone(file)
  bad.tables[0].rows[0].values.terms = 'Proposal marker'
  good.tables[0].rows[0].values.fee = 98001
  good.business.name = 'New Orchard'
  const clash = await send(bad, 'clash'), ok = await send(good, 'ok'), unchanged = await send(file, 'same')
  assert.deepEqual(clash, ok)
  assert.deepEqual(unchanged, ok)
  assert.match(ok.content[0].text, /owner/)
  assert.doesNotMatch(JSON.stringify(ok), /marker|98001|fee|terms|up to date/)
  const conflict = await proposal('clash')
  assert.equal(conflict.told, 'Business settings')
  assert.equal(conflict.called, undefined)
  assert.doesNotMatch(JSON.stringify(os.box.all('notice')), /marker|98001|both places|up to date/)
  assert.match(conflict.settingsRequest.report, /Hand-only marker.*Proposal marker/)
  assert.equal(conflict.changes.length, 0)
  assert.match((await proposal('same')).settingsRequest.report, /up to date/)
  const pending = await proposal('ok')
  assert.equal(pending.to, 'owner')
  assert.equal(os.box.one('row', row.id).values.fee, 83721)
  const without = async () => {
    const junior = await enter(os, 'helper')
    const answer = await (await junior('/api/all')).text()
    hidden(answer)
    assert.doesNotMatch(answer, /Hand-only marker|Proposal marker|settingsRequest|98001|both places|up to date/)
    for (const d of os.box.all('deed')) assert.doesNotMatch(JSON.stringify(asSeen(os.box, 'ownerbot', 'deed', d)), /marker|settingsRequest|98001|both places|up to date/)
  }
  await without()
  await yes(owner, pending.id)
  const changed = os.box.one('row', row.id)
  assert.equal(changed.values.fee, 98001)
  assert.equal(changed.values.terms, 'Hand-only marker')
  assert.deepEqual(os.box.one('house', 'house').settings, good)
  await without()
})
test('a settings yes rechecks the live business even after the owner has opened the request', async t => {
  const os = await server(t), { owner, send, proposal } = await settingsAgent(os)
  const next = structuredClone(file)
  next.business.name = 'New Orchard'
  next.tables[0].rows[0].values.fee = 98001
  await send(next, 'stale')
  const request = await proposal('stale')
  const { agree } = await work('hands/answer.ts')
  const tab = new Box(NOWHERE, (await (await owner('/api/all')).json()).held), changes = []
  tab.heed(step => changes.push(...step), true)
  assert.equal(agree(tab, request), 'done')
  await page(owner, box => {
    const row = box.one('row', 'campaigns.kite')
    box.patch('row', row.id, { values: { ...row.values, fee: 47111 } })
  })
  const refused = await owner('/api/changes', { changes }, {}, 409)
  assert.match((await refused.json()).why, /fee.*47111.*98001/)
  assert.equal(os.box.one('row', 'campaigns.kite').values.fee, 47111)
  assert.deepEqual(os.box.one('house', 'house').settings, file)
  assert.equal(os.box.one('deed', request.id).state, 'asks')
})

test('an owner can accept a new stock line from a live shop update without duplicating it', async t => {
  const shop = new Box(NOWHERE, bare()), input = JSON.parse(readFileSync(new URL('settings-printing.json', import.meta.url)))
  setUp(shop, input)
  shop.put('person', person('ownerbot', ['junior'], { agent: true, boss: 'me' }))
  const os = await server(t, shop), { owner, send, proposal } = await settingsAgent(os)
  input.tables[1].rows.push({ id: 'pink', values: { paper: 'Giấy hồng', count: 80, price: 15000, cost: 9400 } })
  input.rules.caps.junior = 800
  await send(input, 'pink')
  const pending = await proposal('pink')
  assert.equal(pending.state, 'asks')
  assert.equal(os.box.one('row', 'stock.pink'), undefined)
  await yes(owner, pending.id)
  assert.equal(os.box.one('row', 'stock.pink').values.count.n, 80)
  assert.equal(os.box.one('house', 'house').till.selling.caps.junior, 800)
  await send(input, 'pink-again')
  assert.equal((await proposal('pink-again')).changes.length, 0)
  assert.equal(os.box.all('row').filter(r => r.id === 'stock.pink').length, 1)
})

const printing = () => JSON.parse(readFileSync(new URL('settings-printing.json', import.meta.url)))
function shopOf(input = printing()) {
  const box = new Box(NOWHERE, bare())
  setUp(box, input)
  box.put('person', person('staff', ['junior']))
  box.put('person', person('lead', ['manager']))
  return box
}
const post = (request, changes, status = 200) => request('/api/changes', { changes }, {}, status)
test('role removal keeps history, batches, purchases, supplier lists and helper replies private', async t => {
  const box = shopOf(), base = { by: 'me', at: 1 }
  box.put('table', { ...box.one('table','buyers'), id: 'vendors', name: 'Vendors', fields: [{ id: 'name', type: 'text', name: 'Name' }] })
  for (const role of box.all('role')) box.patch('role', role.id, { tables: { ...role.tables, vendors: { sees: 'all' } } })
  box.put('batch', { ...base, id: 'lot', row: 'stock.blue', code: 'L1', came: '2026-01-01', cents: 7421, total: 74210, from: 'Supplier X', receipt: { n: 10, cents: 7421, edits: [] } })
  box.put('buy', { ...base, id: 'buy1', number: 'B1', day: '2026-01-01', currency: 'VND', state: 'in', who: 'Supplier X', from: 'vendors.vendor', lines: [{ id: 'l', words: 'Blue', stock: 'stock.blue', count: 10, price: 6553 }], steps: [] })
  box.put('row', { ...base, id: 'vendors.vendor', table: 'vendors', values: { name: 'Supplier X' }, made: 1, order: 2 })
  box.put('supply', { ...base, id: 'list1', name: 'Supplier X', seller: 'vendors.vendor', way: 'file', currency: 'VND', lines: [], reads: [], changes: [] })
  for (const boss of ['staff', 'me']) box.put('person', person(boss + 'bot', [], { agent: true, boss }))
  const os = await server(t, box), owner = await enter(os, 'me'), staff = await enter(os, 'staff')
  const original = os.box.one('row', 'stock.blue')
  await os.write('me', [change('row', original, { ...original, values: { ...original.values, cost: 7421 } }, 'me', Date.now())])
  const privateValues = /\b(?:7321|7421|74210|6553)\b|Supplier X|Giá vốn|Giá nhập|\bMargin:/
  const visible = await (await owner('/api/all')).text()
  for (const marker of ['7421','6553','Supplier X']) assert.ok(visible.includes(marker))
  assert.match(await (await owner('/api/steps/stock.blue')).text(), /7421/)
  const verify = async () => {
    for (const path of ['/api/all','/api/steps/stock.blue','/api/k/batch','/api/k/buy','/api/k/supply']) {
      const text = await (await staff(path)).text()
      assert.doesNotMatch(text, privateValues, path)
      if (path === '/api/all') assert.ok(text.includes('stock.blue') && text.includes('buy1') && text.includes('L1'))
    }
  }
  await verify()
  const p = os.box.one('person','staff')
  await post(owner, [change('person', p, { ...p, roles: [] }, 'me', Date.now())])
  await verify()
  const fresh = await follow(staff, () => os.write('me', [change('batch', null, { ...box.one('batch', 'lot'), id: 'nextlot' }, 'me', Date.now())]), 'nextlot')
  assert.doesNotMatch(fresh, privateValues)
  for (const agent of ['staffbot', 'mebot']) {
    const { key } = await (await owner('/api/keys', { agent })).json()
    const reply = await (await owner('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open', arguments: { what: 'row/stock.blue' } } }, { authorization: 'Bearer ' + key, 'content-type': 'application/json' })).text()
    assert.match(reply, /Giấy xanh/)
    assert.doesNotMatch(reply, privateValues)
  }
})
test('the server strips private changes and summaries from deeds shown without roles', () => {
  const box = business(), row = box.one('row','campaigns.kite')
  const deed = { id: 'd', by: 'unassigned', tool: 'step', state: 'asks', at: 1, told: 'Moonberry', changes: [change('row', row, { ...row, values: { ...row.values, fee: 18763 } }, 'me', 1)] }
  hidden(asSeen(box, 'unassigned', 'deed', deed))
  assert.match(JSON.stringify(asSeen(box, 'me', 'deed', deed)), /18763/)
})
test('only the owner changes field readers, even on new and public columns', async t => {
  const input = printing()
  input.roles[0].builds = true
  const box = shopOf(input)
  box.put('person', person('free', []))
  const os = await server(t, box), before = os.box.one('table','buyers'), after = { ...before, fields: before.fields.map(f => f.id === 'phone' ? { ...f, seenBy: ['manager'] } : f) }
  for (const id of ['free','staff','me']) {
    const user = await enter(os,id)
    await post(user, [change('table', before, after, id, Date.now())], id === 'me' ? 200 : 403)
  }
  assert.deepEqual(os.box.one('table','buyers').fields[1].seenBy, ['manager'])
  const staff = await enter(os,'staff')
  const t0 = { ...before, id: 'new_table', name: 'New', fields: after.fields, by: 'staff' }
  await post(staff, [change('table', null, t0, 'staff', Date.now())], 403)
})
test('role combinations cannot delegate a private field, a larger cap or an approval', async t => {
  const s = printing()
  s.approvals = [{ id: 'review', on: 'refund', approveBy: ['reviewer'] }]
  s.roles[0].tables.stock.money = 'read'
  for (const id of ['giver','viewer','higher','reviewer','peer']) s.roles.push({ ...structuredClone(s.roles[0]), id, name: id, gives: id === 'giver' })
  s.tables[1].fields[3].seenBy.push('viewer')
  s.rules.caps = { ...s.rules.caps, giver: 1000, higher: 1001 }
  const box = shopOf(s)
  box.put('person', person('giver', ['giver']))
  box.put('person', person('peer', ['junior'], { boss: 'giver' }))
  const os = await server(t,box), giver = await enter(os,'giver')
  for (const role of ['viewer','higher','reviewer','peer']) {
    const p = os.box.one('person','peer')
    await post(giver, [change('person', p, { ...p, roles: ['junior',role] }, 'giver', Date.now())], role === 'peer' ? 200 : 403)
  }
  assert.deepEqual(os.box.one('person','peer').roles, ['junior','peer'])
})
test('only an owner can grant approving roles, and the owner may answer', async t => {
  const s = printing()
  s.approvals = s.approvals.filter(g => g.on === 'refund')
  s.roles[1].gives = true
  const box = shopOf(s)
  box.put('person', person('second', ['manager']))
  box.put('person', person('clerk', ['junior'], { boss: 'lead' }))
  box.put('order', orderAt('one', 12000, 'VND', 'lead'))
  box.put('payment', { id: 'paid', order: 'one', amount: 12000, currency: 'VND', dir: 'in', way: 'cash', for: 'rest', by: 'lead', at: 1 })
  const os = await server(t, box), manager = await enter(os,'lead'), owner = await enter(os,'me')
  const refund = { id: 'back', order: 'one', amount: 1000, currency: 'VND', dir: 'back', way: 'cash', for: 'part', by: 'lead', at: Date.now(), why: 'Return' }
  await post(manager, [change('payment', null, refund, 'lead', Date.now())], 202)
  const deed = os.box.all('deed').find(d => d.state === 'asks'), clerk = os.box.one('person','clerk')
  await post(manager, [change('person', clerk, { ...clerk, roles: ['junior','manager'] }, 'lead', Date.now())], 403)
  assert.equal(maySay(os.box, os.box.one('gate','refund'), 'clerk', 'lead'), false)
  assert.equal(os.box.one('deed', deed.id).state, 'asks')
  await yes(owner, deed.id)
  assert.equal(os.box.one('payment','back').amount, 1000)
})
function orderAt(id, price, currency = 'VND', by = 'staff') {
  const at = Date.now()
  return { id, number: 'O-' + id, who: 'Walk-in', lines: [{ id: newId(), stock: 'stock.blue', words: 'Blue', price, count: 1, tax: '0' }], currency, state: 'confirmed', steps: [{ id: newId(), to: 'confirmed', by, at }], by, at }
}
test('till pricing checks the cap first or records refused agreed prices for owners', async t => {
  for (const policy of ['downToCost','countTowardCap']) {
    const s = printing()
    s.rules.agreedPrices = policy
    const os = await server(t,shopOf(s)), request = await enter(os,'staff'), owner = await enter(os,'me')
    const sale = async (price, status) => post(request, [change('order', null, orderAt(newId(),price), 'staff', Date.now())], status)
    await sale(10800, 200)
    const low = (await (await sale(7320, 403)).json()).why
    assert.doesNotMatch(low,/7321/)
    if (policy === 'downToCost') {
      await sale(7321, 200)
      await sale(7100, 403)
      const notices = async req => (await (await req('/api/all')).json()).held.notice.filter(n => n.words.includes('Giấy xanh'))
      const audit = await notices(owner)
      assert.equal(audit.length, 2)
      assert.match(audit[0].words, /staff.*Giấy xanh.*7320/)
      assert.doesNotMatch(JSON.stringify(audit), /7321/)
      assert.deepEqual(await notices(request), [])
    } else assert.equal((await (await sale(10799, 403)).json()).why, low)
  }
})
for (const [currency, over] of [['VND',100000],['GBP',2500]]) test('refund limit includes earlier, waiting and same-request money in ' + currency, async t => {
  const s = printing()
  s.business.currency = currency
  s.packs.vietnam = currency === 'VND'
  s.approvals[0].over = over
  const box = shopOf(s)
  for (const order of ['one','two']) {
    box.put('order', orderAt(order, over * 10, currency))
    box.put('payment', { id: 'paid-' + order, order, amount: over * 10, currency, dir: 'in', way: 'cash', for: 'rest', by: 'staff', at: 1 })
  }
  const os = await server(t,box), staff = await enter(os,'staff')
  const back = (order, amount) => change('payment', null, { id: newId(), order, amount, currency, dir: 'back', way: 'cash', for: 'part', by: 'staff', at: Date.now(), why: 'Return' }, 'staff', Date.now())
  // Up to the limit nobody wrote a sentence for it. What goes back takes a second person all the same.
  await post(staff, [back('one',over - 10),back('one',10)], 202)
  const small = os.box.all('deed').find(d => d.state === 'asks')
  assert.deepEqual(small.gates, ['reversal'])
  await yes(await enter(os,'lead'), small.id)
  await post(staff, [back('one',1)], 202)
  await post(staff, [back('two',over - 1),back('two',2)], 202)
  await post(staff, [back('two',5)], 202)
  assert.deepEqual(os.box.all('deed').filter(d => d.state === 'asks').map(d => d.gates), Array(3).fill(['refund', 'reversal']))
  assert.equal(os.box.all('payment').filter(p => p.dir === 'back').reduce((sum,p) => sum + p.amount, 0),over)
})
test('removing a private column changes readers and an unassigned staff member cannot remove it', async t => {
  const { changesReaders } = await work('roles/rights.ts')
  const box = shopOf()
  box.put('person', person('unassigned', []))
  const os = await server(t, box), request = await enter(os,'unassigned')
  const table = os.box.one('table','stock')
  const without = id => ({ ...table, fields: table.fields.filter(f => f.id !== id) })
  assert.equal(changesReaders(table, without('cost')), true)
  assert.equal(changesReaders(table, without('price')), false)
  await post(request, [change('table', table, without('cost'), 'unassigned', Date.now())], 403)
  assert.deepEqual(os.box.one('table','stock').fields.find(f => f.id === 'cost').seenBy, ['manager'])
})
test('a helper without its own role is bounded by its boss and by public columns', () => {
  const box = shopOf()
  const row = box.one('row', 'stock.blue')
  for (const boss of ['me','staff','lead']) {
    const bot = 'bot_' + boss
    box.put('person', person(bot, [], { agent: true, boss }))
    const own = asSeen(box, bot, 'row', row).values
    assert.equal(own.price, 12000)
    assert.equal(own.cost, undefined)
    const their = asSeen(box, boss, 'row', row).values
    for (const k of Object.keys(own)) assert.deepEqual(own[k], their[k])
  }
  box.put('person', person('free', []))
  box.patch('role', 'junior', { tables: { stock: { sees: 'all', columns: { price: 'hidden' } } } })
  assert.equal(asSeen(box, 'free', 'row', row).values.price, undefined)
  assert.equal(sees(box, 'free', 'table', box.one('table', 'buyers')), false)
})

test('personal denials follow sign-in across roles, history, batches, purchases, reports and helpers', async t => {
  const box = shopOf(), email = 'counter@example.invalid', phone = '0000000000'
  box.patch('person','lead',{ email, phone })
  box.put('person', person('former', ['manager'], { email: '  COUNTER@EXAMPLE.INVALID ', left: 1 }))
  box.put('person', person('peer', ['manager'], { phone }))
  box.put('person', person('helper', ['manager'], { agent: true, boss: 'lead' }))
  box.put('person', person('ownerbot', [], { agent: true, boss: 'me' }))
  box.put('batch', { id: 'lot', row: 'stock.blue', code: 'L1', came: '2026-01-01', cents: 7421, total: 74210, receipt: { n: 10, cents: 7421, edits: [] }, by: 'me', at: 1 })
  box.put('buy', { id: 'purchase', number: 'B1', day: '2026-01-01', currency: 'VND', state: 'in', who: 'Supplier', lines: [{ id: 'l', words: 'Blue', stock: 'stock.blue', count: 10, price: 6553 }], steps: [], by: 'me', at: 1 })
  const os = await server(t, box), { owner, send, proposal } = await settingsAgent(os), lead = await enter(os, 'lead')
  const row = os.box.one('row', 'stock.blue')
  await os.write('me', [change('row', row, { ...row, values: { ...row.values, cost: 7421 } }, 'me', Date.now())])
  const privateData = /\b(?:7321|7421|74210|6553)\b|Giá vốn|Giá nhập|\bMargin:|stock\.cost/
  // A person's own record says what is closed to them, so that their pages say "closed" and add up no zeros. Once, and by name only: anywhere else it is a leak.
  const own = '"exception":{"deny":["stock.cost"],"rights":["cuts","orders.change","tables.buyers.add"],"screens":["money"]}'
  const theirs = text => { assert.ok(text.includes(own), 'their own record says what is closed to them'); return text.replace(own, '') }
  assert.match(await (await lead('/api/steps/stock.blue')).text(), /7421/)
  const s = printing()
  s.exceptions = [{ id: 'former', deny: ['stock.cost'], rights: ['cuts','orders.change','tables.buyers.add'], screens: ['money'] }]
  await send(s, 'withhold')
  const pending = await proposal('withhold')
  assert.match(pending.settingsRequest.report, /closed staff record/)
  assert.match(await (await lead('/api/all')).text(), /7421/)
  const reset = await follow(lead, () => yes(owner, pending.id), 'event: all')
  assert.doesNotMatch(theirs(reset), privateData)
  const verify = async () => {
    for (const path of ['/api/all','/api/steps/stock.blue','/api/k/batch','/api/k/buy']) {
      const text = await (await lead(path)).text()
      assert.doesNotMatch(path === '/api/all' ? theirs(text) : text, privateData, path)
      if (path === '/api/all') {
        assert.match(text, /stock.blue/)
        const { held } = JSON.parse(text)
        assert.ok(!held.table.find(t => t.id === 'stock').fields.some(f => f.id === 'margin'))
        const { pagesOf } = await work('roles/pages.ts'), view = new Box(NOWHERE, held)
        assert.equal(pagesOf(view, view.one('person','lead')).has('money'), false)
      }
    }
  }
  await verify()
  assert.match(await (await (await enter(os, 'peer'))('/api/all')).text(), /7421/)
  const { key } = await (await owner('/api/keys', { agent: 'helper' })).json()
  const answer = await (await owner('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open', arguments: { what: 'row/stock.blue' } } }, { authorization: 'Bearer ' + key, 'content-type': 'application/json' })).text()
  assert.match(answer, /Giấy xanh/)
  assert.doesNotMatch(answer, privateData)
  const { rightsOf } = await work('roles/really.ts'), { allowance } = await work('order-rules/selling.ts')
  const rights = id => new Map(rightsOf(os.box, os.box.one('person',id)).map(r => [r.id,r]))
  for (const id of ['former','lead']) {
    const report = rights(id)
    assert.deepEqual(report.get('table stock').exception, ['deny stock.cost'])
    assert.ok(report.get('table stock').hidden.includes('margin'))
    assert.equal(report.get('also costs').sees, 'none')
    assert.equal(report.get('part orders').change, false)
    assert.equal(report.get('table buyers').add, false)
    assert.equal(report.get('page money').sees, 'none')
    assert.equal(report.get('also cuts').sees, 'none')
  }
  assert.equal(allowance(os.box,'lead').limit, 0)
  assert.equal(allowance(os.box,'helper').limit, 0)
  assert.equal(allowance(os.box,'peer').limit, 2000)
  const later = { ...os.box.one('role','manager'), id: 'later', name: 'Later' }
  const table = os.box.one('table','stock')
  await post(owner,[change('role',null,later,'me',Date.now()), change('table',table,{ ...table, fields: table.fields.map(f => f.id === 'cost' ? { ...f, seenBy: ['manager','later'] } : f) },'me',Date.now())])
  const p = os.box.one('person','lead')
  await post(owner,[change('person',p,{ ...p, roles: ['junior','manager','later'] },'me',Date.now())])
  await verify()
})

test('only an owner sets or lifts exceptions, and an email or promotion cannot shed a denial', async t => {
  const box = shopOf(), os = await server(t, box), owner = await enter(os, 'me'), staff = await enter(os,'staff')
  const edit = (request, by, id, patch, status = 200) => {
    const was = asSeen(os.box, by, 'person', os.box.one('person',id))
    return post(request, [change('person',was,{ ...was, ...patch },by,Date.now())],status)
  }
  const exception = { deny: ['stock.cost'] }
  await edit(staff,'staff','staff',{ exception: { read: ['stock.cost'] } },403)
  await edit(staff,'staff','lead',{ exception },403)
  await edit(owner,'me','staff',{ email: 'a@example.invalid', exception })
  await edit(staff,'staff','staff',{ exception: { deny: [] } },403) // They may read what is closed to them, and not open it.
  assert.deepEqual(os.box.one('person','staff').exception, exception)
  await edit(owner,'me','lead',{ email: 'A@example.invalid' })
  const lead = await enter(os,'lead')
  await edit(lead,'lead','lead',{ email: 'b@example.invalid' },403)
  for (const id of ['staff','lead']) {
    const answer = await edit(owner,'me',id,{ access: 'owner' },403)
    assert.match(await answer.text(), /Lift the personal denial/)
  }
  await edit(owner,'me','lead',{ email: 'new@example.invalid', access: 'owner' },403)
  await edit(owner,'me','staff',{ exception: { deny: [] } })
  await edit(owner,'me','lead',{ access: 'owner' })
  assert.equal(os.box.one('person','lead').access, 'owner')
  await edit(owner,'me','staff',{ exception },403)
})

test('a denied capability is not restored by another role or by the till allowance', async t => {
  const box = shopOf(), s = printing()
  box.patch('person','lead',{ roles: ['manager','junior'] })
  box.patch('role','manager',{ opens: [...s.roles[1].opens, 'goods'], builds: true, gives: true, passes: true, apps: true })
  box.patch('house','house',{ apps: { on: true, from: [] } })
  const { canSetFacts } = await work('goods/specs.ts')
  const { mayConnect } = await work('apps/names.ts'), { mayPass } = await work('trade/ahead.ts')
  const { pageOn } = await work('roles/pages.ts'), { rightsOf } = await work('roles/really.ts')
  const lead = () => box.one('person','lead')
  assert.equal(canSetFacts(box,lead()), true)
  assert.ok(mayConnect(box,lead()) && mayPass(box,lead()) && pageOn(box,'till',lead()))
  s.exceptions = [{ id: 'lead', rights: ['builds','gives','cuts','apps','passes','orders.add','tables.buyers.add'], screens: ['till'] }]
  setUp(box,s)
  assert.equal(canSetFacts(box,lead()), false)
  assert.equal(mayConnect(box,lead()), false)
  assert.equal(mayPass(box,lead()), false)
  assert.equal(pageOn(box,'till',lead()), false)
  for (const r of rightsOf(box,lead()).filter(r => r.of === 'also' && ['builds','gives','cuts'].includes(r.also))) assert.equal(r.sees,'none')
  const os = await server(t,box), request = await enter(os,'lead')
  await post(request, [change('order',null,orderAt('test',12000,'VND','lead'),'lead',Date.now())],403)
  const { addBuyer, faceOf } = await work('customers/who.ts'), { sources } = await work('customers/intake.ts')
  await page(request, on => addBuyer(on, { name: 'Sample', source: sources(on)[0] }), 403)
})

test('quote submissions and refused acceptances leave private owner notices', async t => {
  const { sentOnce } = await work('trade/versions.ts')
  const s = printing()
  s.rules.agreedPrices = 'downToCost'
  const box = shopOf(s)
  const quote = (id, price, step) => {
    const draft = { ...orderAt(id,price), state: 'draft', steps: [], quote: { step, at: 1 } }
    if (step !== 'new') Object.assign(draft.quote, sentOnce(draft,'staff',1,'2026-01-01'))
    return draft
  }
  for (const [id,price] of [['new',7010],['sent',7020],['allowed',7321]]) box.put('order', quote(id,price,id === 'new' ? 'new' : 'sent'))
  const os = await server(t,box), staff = await enter(os,'staff'), owner = await enter(os,'me')
  const move = async (id, to, status) => {
    const was = os.box.one('order',id), next = { ...was, quote: { ...was.quote, step: to, ...(to === 'sent' ? sentOnce(was,'staff',2,'2026-01-01') : {}) } }
    const reply = await post(staff,[change('order',was,next,'staff',Date.now())], status)
    if (status === 403) {
      assert.doesNotMatch(await reply.text(), /7321/)
      assert.deepEqual(os.box.one('order',id), was)
    }
  }
  const notes = async req => (await (await req('/api/all')).json()).held.notice.filter(n => n.words.includes('Giấy xanh'))
  await move('sent','yes',403)
  assert.equal((await notes(owner)).length,1)
  await move('new','sent',200)
  await move('allowed','yes',200)
  const audit = await notes(owner)
  assert.equal(audit.length,2)
  for (const amount of [7010,7020]) assert.ok(audit.some(n => n.words.includes('staff') && n.words.includes(String(amount))))
  assert.doesNotMatch(JSON.stringify(audit), /7321/)
  assert.deepEqual(await notes(staff),[])
})

test('owner helpers retain public work while unassigned staff get a clear role message', async () => {
  const { mayWrite } = await work('server/sight.ts'), { no } = await work('roles/refused.ts')
  for (const s of [printing(),file]) {
    const box = shopOf(s)
    box.put('person', person('bot', [], { agent: true, boss: 'me' }))
    box.put('person', person('unassigned', []))
    const order = orderAt('plain',12000,s.business.currency,'bot')
    assert.equal(sees(box,'bot','order',order),true)
    assert.equal(mayWrite(box,'bot',{ of: 'order', was: null, now: order }),true)
    assert.equal(sees(box,'unassigned','order',order),false)
    const why = no(box,box.one('person','unassigned'),{ why: 'part', name: 'orders', does: 'add' })
    assert.match(why,/^(Without a role you cannot add to orders\. Ask the owner for one\.|Bạn chưa có vai trò nên chưa thể thêm vào đơn hàng\. Hãy nhờ chủ cấp vai trò\.)$/)
    assert.doesNotMatch(why,/“”/)
    const row = box.all('row')[0]
    assert.doesNotMatch(JSON.stringify(asSeen(box,'bot','row',row)),/7321|83721|Moonberry/)
  }
})

test('supplier bill names stay private while a customer who also supplies stays visible', async t => {
  const s = printing()
  s.roles[1].hideSuppliers = true
  const box = shopOf(s), base = { at: 1, by: 'me' }
  const row = { ...base, id: 'buyers.both', table: 'buyers', made: 1, order: 1, values: { name: 'Public customer' } }
  box.put('row',row)
  box.put('order',{ ...orderAt('buyer',12000), row: row.id })
  box.put('row',{ ...row, id: 'only', values: { name: 'Pure supplier' } })
  box.put('supply',{ ...base, id: 'source', seller: 'only', lines: [] })
  box.put('buy',{ ...base, id: 'b', number: 'P1', day: '2026-01-01', currency: 'VND', steps: [], from: row.id, who: 'Seller company', lines: [], state: 'in' })
  const bill = { ...base, id: 'payment', number: 'B1', sent: '2026-01-01', due: '2026-01-02', paid: '2026-01-02', tax: '0', way: 'out', who: 'Seller company', row: row.id, currency: 'VND', state: 'paid', lines: [{ id: 'purchase-line', buy: 'b', words: 'Paper', price: 100, count: 1 }] }
  box.put('bill',bill)
  box.put('bill',{ ...bill, id: 'customer', way: 'in', who: 'Public customer' })
  const os = await server(t,box), lead = await enter(os,'lead')
  const { held } = await (await lead('/api/all')).json()
  const outgoing = held.bill.find(b => b.id === 'payment')
  assert.ok(outgoing && !('who' in outgoing) && !('row' in outgoing))
  assert.equal(held.bill.find(b => b.id === 'customer').row, row.id)
  assert.equal(held.row.find(r => r.id === row.id)?.values.name,'Public customer')
  assert.doesNotMatch(JSON.stringify(held),/Seller company|Pure supplier/)
})

test('owner helper without a role receives neither unmarked stock costs nor supplier names or bill prices', () => {
  const s = printing()
  delete s.tables[1].fields.find(f => f.id === 'cost').seenBy
  delete s.roles[0].tables.stock.money
  const box = shopOf(s)
  box.put('person',person('aide',[],{ agent: true, boss: 'me' }))
  const shown = (kind, item) => sees(box,'aide',kind,item) && asSeen(box,'aide',kind,item)
  const stock = shown('row',box.one('row','stock.blue'))
  assert.equal(stock.values.price,12000)
  assert.equal(stock.values.cost,undefined)
  const vendor = { id: 'v', table: 'vendors', values: { name: 'Private maker' }, by:'me', at:1 }
  box.put('table',{ ...box.one('table','buyers'), id:'vendors' })
  box.put('row',vendor)
  box.put('buy',{ id: 'b', from:'v', lines:[], by:'me', at:1 })
  assert.equal(shown('row',vendor),false)
  const bill = { id: 'b1', by: 'me', at: 1, way: 'out', who: 'Private maker', row: 'v', lines: [{ id:'part', buy:'b', price:655300, count:1 }] }
  assert.doesNotMatch(JSON.stringify(shown('bill',bill)),/655300|Private maker/)
})

test('one rejected sale records both lines in one private note', async t => {
  const s = printing()
  s.rules.agreedPrices = 'downToCost'
  const os = await server(t,shopOf(s)), staff = await enter(os,'staff'), order = orderAt('two',7000)
  order.lines.push({ ...order.lines[0], id: newId(), price: 7100 })
  await post(staff,[change('order',null,order,'staff',1)],403)
  const notes = os.box.all('notice').filter(n => n.words.includes('Giấy xanh'))
  assert.equal(notes.length,1)
  assert.match(notes[0].words,/7000.*7100/)
  assert.equal(os.box.one('order',order.id),undefined)
})

test('each below-cost talk version gets a note even before sending', async t => {
  const { sentOnce } = await work('trade/versions.ts')
  const s = printing()
  s.rules.agreedPrices = 'downToCost'
  const os = await server(t,shopOf(s)), staff = await enter(os,'staff')
  for (const price of [7000,7100]) {
    const was = os.box.one('order','talk') ?? null
    const now = was ? { ...was, lines: was.lines.map(l => ({ ...l, price })) } : { ...orderAt('talk',price), state: 'draft', steps: [], quote: { step:'talk', at:1 } }
    now.quote = { ...now.quote, ...sentOnce(now,'staff',Date.now(),'2026-01-01') }
    await post(staff,[change('order',was,now,'staff',1)])
    assert.equal(os.box.all('notice').filter(n => n.words.includes('Giấy xanh') && n.words.includes(String(price))).length,1)
  }
})

test('shared approvals page works without yes in the role opening list', async t => {
  const { pageOn } = await work('roles/pages.ts')
  const s = structuredClone(file)
  s.roles[1].opens = s.roles[1].opens.filter(k => k !== 'yes')
  const box = shopOf(s)
  assert.ok(pageOn(box,'yes',box.one('person','lead')))
  const gate = box.all('gate')[0]
  assert.ok(sees(box,'lead','gate',gate))
  assert.equal(sees(box,'lead','gate',{ ...gate, tests:[{ field:'terms', is:'filled' }] }),false)
  const os = await server(t,box), staff = await enter(os,'staff'), lead = await enter(os,'lead')
  await page(staff, tab => {
    const row = tab.one('row','campaigns.sun')
    tab.patch('row',row.id,{ values: { ...row.values, stage:'released' } })
  },202)
  await yes(lead,os.box.all('deed').find(d => d.state === 'asks').id)
  assert.equal(os.box.one('row','campaigns.sun').values.stage,'released')
})

test('staff convert only the exact approved quote, including approvals saved before the update', async t => {
  const { step, decideQuote } = await work('order-rules/quotes.ts'), { sentOnce } = await work('trade/versions.ts')
  const { newOrder } = await work('order-rules/new.ts'), { goodsOf, lineFor } = await work('till/goods.ts')
  const s = printing()
  s.rules.agreedPrices = 'downToCost'
  const box = shopOf(s)
  box.patch('person','staff',{ boss:'lead' })
  const draft = (tab,id,price,off) => ({ ...newOrder(tab,{ who:'Buyer', lines:[{ ...lineFor(goodsOf(tab)[0]), price }], ...(off ? { off:{ cents:off } } : {}), discountReason:'repeat', quote:{ step:'new', at:1 } }), id })
  const old = { ...draft(box,'old',7000), by:'staff' }
  old.quote = { step:'sent', at:1, ...sentOnce(old,'staff',1,'2026-01-01'), reviews:[{ n:1, by:'me', at:2, approved:true }] }
  box.put('order',old)
  const os = await server(t,box), staff = await enter(os,'staff'), owner = await enter(os,'me'), lead = await enter(os,'lead')
  const convert = async id => {
    await page(staff,tab => assert.equal(step(tab,id,'yes'),undefined))
    assert.equal(os.box.one('order',id).state,'confirmed')
  }
  await convert('old')
  for (const [id,price,off,judge] of [['low',7000,0,owner],['discount',12000,1800,lead],['edited',7000,0,owner]]) {
    await page(staff,tab => tab.put('order',draft(tab,id,price,off)))
    await page(staff,tab => assert.equal(step(tab,id,'sent'),undefined))
    const sent = os.box.one('order',id)
    assert.equal(sent.quote.versions.length,1)
    if (id === 'low') {
      const review = { n:1, by:'lead', at:2, approved:true }
      await post(lead,[change('order',sent,{ ...sent, quote:{ ...sent.quote, reviews:[review] } },'lead',2)],403)
    }
    await page(judge,tab => assert.equal(decideQuote(tab,id,true),undefined))
    if (id !== 'edited') { await convert(id); continue }
    const approved = os.box.one('order',id), lines = approved.lines.map(l => ({ ...l, price:6900 }))
    await post(staff,[change('order',approved,{ ...approved, lines, quote:{ ...approved.quote, step:'yes' } },'staff',3)],403)
    await page(staff,tab => tab.patch('order',id,{ lines }))
    await page(staff,tab => assert.equal(step(tab,id,'sent'),undefined))
    const newer = os.box.one('order',id)
    assert.equal(newer.quote.versions.length,2)
    await post(staff,[change('order',newer,{ ...newer, quote:{ ...newer.quote, step:'yes' } },'staff',4)],403)
    await page(owner,tab => assert.equal(decideQuote(tab,id,true),undefined))
    await convert(id)
  }
})

function sellers(options = {}) {
  const s = printing(), table = s.tables[0], role = s.roles[0]
  table.fields.push({ id: 'assigned', name: 'Seller', type: 'person' }, { id: 'contact', name: 'Contact', type: 'person' })
  if (options !== false) table.assignment = { field: 'assigned', ...options }
  role.tables.buyers.sees = role.parts.orders.sees = 'own'
  role.parts.bills = { sees: 'own' }
  const box = shopOf(s)
  box.put('person', person('next', ['junior'], { name: 'Second seller' }))
  box.put('person', person('bot', ['junior'], { agent: true, boss: 'staff' }))
  return box
}
const customer = (assigned, id = 'buyer') => ({ id, table: 'buyers', by: 'staff', maker: 'staff', at: 1, made: 1, order: 1,
  values: { name: 'Amberbird', contact: ['staff'], ...(assigned ? { assigned: [assigned] } : {}) } })
const assign = (row, id, by) => change('row', row, { ...row, values: { ...row.values, assigned: [id] } }, by, Date.now())
const can = (box, who, kind, id) => sees(box, who, kind, box.one(kind, id))

test('creator ownership follows the manager, legacy tables still count the maker', () => {
  const box = business(), creator = { ...customer(), table: 'creators', maker: 'other', values: { title: 'Amberbird', manager: 'producer' } }
  assert.ok(sees(box,'proxy','row',creator))
  assert.equal(sees(box,'other','row',creator), false)
  const legacy = sellers(false)
  assert.ok(sees(legacy,'staff','row',customer('next')))
  assert.equal(sees(sellers(),'staff','row',customer('next')), false)
})

function linked(box) {
  box.put('row', customer('staff'))
  box.put('order', { ...orderAt('direct', 12000, 'VND', 'lead'), row: 'buyer', whose: 'staff', who: 'Amberbird' })
  box.put('order', { ...orderAt('written', 12000), row: 'buyer' })
  const bill = { id: 'invoice', row: 'buyer', by: 'staff', at: 1, way: 'in', who: 'Amberbird', number: 'B2', state: 'draft', currency: 'VND', lines: [] }
  box.put('bill',bill)
  box.put('bill',{ ...bill, id: 'indirect', row: undefined, order: 'direct' })
  return box
}
test('handover removes the old customer, orders and bills from live results, search, history and helper answers', async t => {
  const os = await server(t, linked(sellers())), lead = await enter(os,'lead'), staff = await enter(os,'staff'), next = await enter(os,'next')
  const { key } = await (await (await enter(os,'me'))('/api/keys',{ agent: 'bot' })).json()
  const ask = () => staff('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'rows', arguments: { table: 'Khách hàng' } } }, { authorization: 'Bearer ' + key, 'content-type': 'application/json' }).then(r => r.text())
  const check = async (request, visible) => {
    for (const path of ['/api/k/row','/api/k/order','/api/k/bill','/api/find?q=Amberbird','/api/all']) {
      const data = await (await request(path)).text()
      assert.equal(data.includes('Amberbird'), visible, path)
    }
  }
  await check(staff,true)
  await check(next,false)
  assert.match(await ask(), /row\/buyer/)
  const live = await follow(staff, () => post(lead, [assign(os.box.one('row','buyer'),'next','lead')]), 'all')
  assert.doesNotMatch(live, /Amberbird/)
  await check(staff,false)
  await check(next,true)
  assert.doesNotMatch(await ask(), /row\/buyer/)
  assert.deepEqual(await (await staff('/api/steps/buyer')).json(), [])
  assert.ok((await (await next('/api/steps/buyer')).json()).length)
  for (const id of ['invoice','indirect']) {
    assert.equal(can(os.box,'staff','bill',id),false)
    assert.ok(can(os.box,'next','bill',id))
  }
  assert.ok(can(os.box,'staff','order','written'))
  assert.ok(can(os.box,'next','order','written'))
  assert.equal(can(os.box,'staff','order','direct'),false)
})

test('only the configured links follow, and order writers retain their sale', () => {
  for (const follows of [[], ['bills'], ['orders']]) {
    const box = linked(sellers({ follows }))
    box.patch('row','buyer',customer('next'))
    assert.equal(can(box,'next','order','direct'), follows.includes('orders'))
    assert.equal(can(box,'next','bill','invoice'), follows.includes('bills'))
    assert.equal(can(box,'staff','order','written'), true)
  }
})

test('closed pool and departed staff keep their ids until a permitted self-claim', async t => {
  for (const unassigned of [false,true]) {
    const box = sellers({ unassigned }), row = customer('staff')
    box.put('row',row)
    box.put('row',customer(undefined,'free'))
    box.patch('person','staff',{ left: 1 })
    const os = await server(t,box), next = await enter(os,'next')
    for (const id of ['buyer','free']) {
      assert.equal(can(os.box,'next','row',id),unassigned)
      assert.ok(can(os.box,'lead','row',id))
    }
    assert.deepEqual(os.box.one('row','buyer').values.assigned,['staff'])
    await post(next,[assign(row,'lead','next')],unassigned ? 403 : 404)
    await post(next,[assign(row,'next','next')],unassigned ? 200 : 404)
  }
})

test('only owner, all or explicit handoff may reassign, and a personal denial wins', async t => {
  for (const reassign of [false,true]) {
    const box = sellers({ reassign, unassigned: true }), row = customer('staff')
    box.put('row',row)
    box.put('row',customer(undefined,'free'))
    box.patch('person','next',{ exception: { rights: ['tables.buyers.change'], deny: ['buyers.contact'] } })
    const os = await server(t,box), staff = await enter(os,'staff'), next = await enter(os,'next'), owner = await enter(os,'me'), lead = await enter(os,'lead')
    const give = (who,to) => assign(os.box.one('row','buyer'),to,who)
    await post(staff,[give('staff','next')],reassign ? 200 : 403)
    if (!reassign) await post(lead,[give('lead','next')])
    assert.equal(asSeen(os.box,'next','row',os.box.one('row','buyer')).values.contact,undefined)
    await post(next,[give('next','staff')],403)
    await post(next,[assign(os.box.one('row','free'),'next','next')],403)
    await post(owner,[give('me','staff')])
    await post(staff,[assign(os.box.one('row','free'),'next','staff')],403)
    assert.deepEqual(os.box.one('row','buyer').values.assigned,['staff'])
  }
})

test('claiming a free row permits only assignment even with read-only table access', async t => {
  const box = sellers({ unassigned: true }), row = customer()
  box.put('row',row)
  const role = box.one('role','junior')
  box.patch('role','junior',{ tables: { ...role.tables, buyers: { sees: 'own' } } })
  const os = await server(t,box), next = await enter(os,'next')
  const extra = assign(row,'next','next')
  extra.now.values.name = 'Unwanted edit'
  await post(next,[extra],403)
  await post(next,[assign(row,'next','next')])
  const changed = os.box.one('row','buyer')
  assert.equal(changed.values.name,'Amberbird')
  assert.deepEqual(changed.values.assigned,['next'])
})

test('handover at 20000 customers and 60000 orders saves in under 300 ms', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'assignment-')), keep = sqliteKeep(folder)
  let os
  t.after(async () => { await (os ?? keep).close(); rmSync(folder, { recursive: true, force: true }) })
  const seed = sellers({ unassigned: true }), order = orderAt('base', 12000, 'VND', 'lead')
  // Seed before opening. The timed path is the signed-in SQLite save with two
  // paged subscribers. Forty thousand orders belong to the same customer.
  await keep.beside(run => {
    const put = (kind, item) => run('INSERT INTO items (kind,id,value) VALUES (?,?,?)',kind,item.id,JSON.stringify(item))
    for (const kind of KINDS) for (const item of seed.all(kind)) put(kind,item)
    for (let i = 0; i < 20000; i++) {
      const id = 'c' + i
      put('row',{ ...customer(undefined,id), maker: 'lead', by: 'lead', values: { name: 'Buyer ' + i, ...(i ? { assigned: [i === 1 ? 'staff' : 'lead'] } : {}) } })
    }
    for (let i = 0; i < 60000; i++) put('order',{ ...order, id: 'o' + i, number: 'Sale ' + i, row: 'c' + (i >= 20000 ? 1 : i) })
  })
  os = await serve({ keep, first: () => assert.fail('missing fixture') })
  const lead = await enter(os,'lead'), staff = await enter(os,'staff'), next = await enter(os,'next')
  const readers = []
  try {
    for (const request of [staff,next]) readers.push((await request('/api/follow?scoped=1')).body.getReader())
    const move = assign(os.box.one('row','c1'),'next','lead')
    const start = performance.now()
    await post(lead,[move])
    const ms = performance.now() - start
    t.diagnostic('SQLite reassignment with 40,001 linked orders took ' + ms.toFixed(1) + ' ms')
    assert.ok(ms < 300, ms + ' ms')
    for (const id of ['o1','o20000','o59999']) {
      assert.equal(can(os.box,'staff','order',id),false)
      assert.ok(can(os.box,'next','order',id))
    }
    assert.ok(can(os.box,'staff','order','o0'))
    assert.equal(can(os.box,'staff','order','o2'),false)
    // SQLite prepares the relationship indexes at open. No full-text search is needed here.
    assert.ok(keep.big.linksReady())
    const page = await (await staff('/api/k/order?limit=1')).json()
    assert.equal(page.rows[0]?.id,'o0')
  } finally { for (const reader of readers) await reader.cancel() }
})

function payables() {
  const s = printing()
  s.roles[1].hideSuppliers = true
  const box = shopOf(s), manager = box.one('role','manager')
  box.put('role',{ ...manager, id:'clerk', name:'Clerk', tables:{ ...manager.tables, stock:{ sees:'all', money:'hidden', columns:{ price:'read' } } } })
  box.put('person',person('clerk',['clerk']))
  box.put('person',person('aide',[],{ agent:true, boss:'me' }))
  const bill = { id:'hand', number:'Paper42', sent:'2026-01-01', due:'2026-01-02', tax:'0', way:'out', who:'Inkflower', address:'Private address', currency:'VND', state:'sent', by:'me', at:1, lines:[{ id:'x', words:'Paper', price:655300, count:1 }] }
  box.put('bill',bill)
  box.put('bill',{ ...bill, id:'linked', number:'Sheet73', lines:[{ ...bill.lines[0], buy:'b' }] })
  return box
}
test('outgoing bills hide typed suppliers even when the viewer can see prices', async t => {
  const os = await server(t,payables()), lead = await enter(os,'lead')
  for (const path of ['/api/all','/api/k/bill','/api/find?q=Inkflower']) assert.doesNotMatch(await (await lead(path)).text(), /Inkflower|Private address/)
  const bill = (await (await lead('/api/all')).json()).held.bill.find(b => b.id === 'hand')
  assert.equal(bill.lines[0].price,655300)
  assert.equal(os.box.one('bill','hand').who,'Inkflower')
})
test('hidden bills have no amount in either day badge, the money list or a payment request', async t => {
  const { eyesOf, sumIn } = await work('today/board.ts'), { billKnown } = await work('proof/known.ts')
  const { moneyAsks } = await work('money/asks.ts'), { SUMS } = await work('daily/morning.ts')
  const { runsOf } = await work('cash/runs.ts'), { payables: debts } = await work('cash/payables.ts')
  const os = await server(t,payables())
  for (const [who, expected] of [['me',1310600],['clerk',undefined],['lead',1310600]]) {
    const request = await enter(os,who)
    const boot = await (await request('/api/boot')).json()
    const box = new Box(NOWHERE,(await (await request('/api/all')).json()).held)
    for (const badges of [boot.overview.badges,eyesOf(box,Date.now())]) {
      const badge = badges.find(b => b.id === 'bills')
      assert.equal(badge.many,2)
      assert.equal(badge.cents,expected)
    }
    assert.equal(SUMS.bills(box,Date.now()).cents,expected)
    assert.equal(runsOf(box).length,expected ? 2 : 0)
    assert.equal(debts(box,'2026-02-01').length,expected ? 1 : 0)
    if (who === 'clerk') {
      for (const bill of box.all('bill')) {
        assert.equal(bill.amountHidden,true)
        assert.ok(billKnown(bill).missing)
        assert.equal(sumIn(box,bill.id),undefined)
      }
      assert.deepEqual(moneyAsks(box,'vi'),[])
    }
  }
  const owner = await enter(os,'me')
  await owner('/api/looks',{person:'clerk',parts:true})
  const viewed = await (await owner('/api/boot')).json()
  const badge = viewed.overview.badges.find(b => b.id === 'bills')
  assert.equal(badge.many,2)
  assert.equal(badge.cents,undefined)
})
test('a projected hidden amount cannot be stored, even by an owner', async t => {
  const os = await server(t,payables()), owner = await enter(os,'me'), bill = os.box.one('bill','hand')
  await post(owner,[change('bill',bill,{ ...bill, amountHidden:true },'me',2)],403)
  assert.ok(!('amountHidden' in os.box.one('bill','hand')))
})
test('helper open and find say the bill amount is hidden and rows and customer debts exclude it', async t => {
  const { hiddenAmount } = await work('proof/known.ts')
  assert.equal(hiddenAmount('en'),'Amount hidden from you')
  const os = await server(t,payables()), owner = await enter(os,'me')
  const { key } = await (await owner('/api/keys',{ agent:'aide' })).json()
  const ask = async (name,args) => (await (await owner('/mcp',{ jsonrpc:'2.0', id:1, method:'tools/call', params:{ name, arguments:args } },{ authorization:'Bearer '+key, 'content-type':'application/json' })).json()).result.content[0].text
  for (const value of [await ask('open',{ what:'bill/linked' }),await ask('open',{ what:'bill/hand' }),await ask('find',{ words:'Sheet73' })]) {
    assert.match(value,/Số tiền được ẩn/)
    assert.doesNotMatch(value,/Before tax|all 0|655300|Inkflower/)
  }
  for (const value of [await ask('open',{ what:'debts' }),await ask('rows',{ table:'Khách hàng' })]) assert.doesNotMatch(value,/655300|Inkflower|Sheet73|Paper42/)
})

test('customer intake uses the configured seller even after another person column', async t => {
  const { addBuyer, faceOf } = await work('customers/who.ts'), { sources } = await work('customers/intake.ts')
  const box = sellers(), table = box.one('table','buyers')
  box.patch('table','buyers',{ fields: [...table.fields.slice(0,-2), ...table.fields.slice(-2).reverse()] })
  const os = await server(t,box), staff = await enter(os,'staff')
  const tab = new Box(NOWHERE,(await (await staff('/api/all')).json()).held)
  assert.equal(faceOf(tab.one('table','buyers')).person.id,'assigned')
  const row = addBuyer(tab,{ name: 'Sunbird', source: sources(tab)[0] },'new-buyer')
  assert.deepEqual(row.values.assigned,['staff'])
  assert.equal(row.values.contact,undefined)
  await post(staff,[change('row',null,row,'staff',row.at)])
  assert.deepEqual(os.box.one('row',row.id).values.assigned,['staff'])
})

test('an unknown assignment cannot be saved or treated as unassigned', async t => {
  const box = sellers({ unassigned: true }), row = customer('staff')
  box.put('row',row)
  const os = await server(t,box), owner = await enter(os,'me')
  for (const assigned of [['unknown'],['staff','unknown']]) {
    const edited = { ...row, values: { ...row.values, assigned } }
    assert.equal(sees(os.box,'next','row',edited),false)
    await post(owner,[change('row',row,edited,'me',2)],403)
  }
  assert.deepEqual(os.box.one('row','buyer').values.assigned,['staff'])
})

test('simultaneous claims have one winner and a 409 with only the visible name', async t => {
  const { slim } = await work('base/merge.ts')
  const box = sellers({ unassigned: true }), row = customer()
  box.put('row',row)
  box.put('person',person('blocked',['junior'],{ exception: { rights: ['tables.buyers.change'] } }))
  const os = await server(t,box), users = ['staff','next']
  const requests = await Promise.all(users.map(who => enter(os,who)))
  const answers = await Promise.all(requests.map((request,i) => {
    const edit = assign(row,users[i],users[i])
    return post(request,[{ ...edit, ...slim(edit.was,edit.now) }],[200,409])
  }))
  assert.deepEqual(answers.map(r => r.status).sort(),[200,409])
  const first = answers.findIndex(r => r.status === 200), winner = users[first]
  assert.deepEqual(os.box.one('row','buyer').values.assigned,[winner])
  const words = await answers[1-first].text()
  assert.ok(words.includes(os.box.one('person',winner).name),words)
  assert.doesNotMatch(words,/Amberbird|contact|assigned|@/)
  await post(await enter(os,'blocked'),[assign(row,'blocked','blocked')],404)
})

test('claim conflict falls back to an unnamed winner and ordinary inaccessible edits still return 404', async t => {
  const box = sellers({ unassigned: true }), row = customer()
  box.patch('house','house',{ lang: 'en' })
  box.patch('person','staff',{ name: '' })
  box.put('row',row)
  box.put('row',customer('staff','private'))
  const os = await server(t,box), staff = await enter(os,'staff'), next = await enter(os,'next')
  await post(staff,[assign(row,'staff','staff')])
  const answer = await post(next,[assign(row,'next','next')],409)
  assert.match(await answer.text(),/Somebody else has just taken this one/)
  await post(next,[assign(customer(undefined,'private'),'next','next')],404)
  await post(next,[assign(row,'lead','next')],404)
})

test('three helpers inherit role limits, denials and changes to any link, and a loop cannot expose private columns', async t => {
  const { pagesOf, closedTo } = await work('roles/pages.ts'), { allowance } = await work('order-rules/selling.ts')
  const box = shopOf()
  for (const [id,boss] of [['first','staff'],['second','first'],['third','second']]) {
    box.put('person',person(id,['manager'],{agent:true,boss}))
  }
  const os = await server(t,box), book = os.box, owner = await enter(os,'me')
  const { key } = await (await owner('/api/keys',{agent:'third'})).json()
  const ask = async () => (await owner('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'open',arguments:{what:'row/stock.blue'}}},
    {cookie:'',authorization:'Bearer '+key,'content-type':'application/json'})).text()
  const cost = who => asSeen(book,who,'row',book.one('row','stock.blue')).values.cost
  const third = book.one('person','third')
  const { whoseRights } = await work('server/moved.ts'), { hushed } = await work('trade/hush.ts')
  const reversed = {one:book.one.bind(book),all:kind=>[...book.all(kind)].reverse()}
  assert.ok(whoseRights(reversed,[{of:'person',item:'staff',was:{},now:{exception:{deny:['stock.cost']}}}]).has('third'))
  book.patch('house','house',{groups:[{id:'hidden',hush:['manager']}]})
  assert.ok(hushed(book,third).has('hidden'))
  for (const id of ['staff','first','second','third']) assert.equal(cost(id),undefined,id)
  assert.equal(pagesOf(book,third).has('money'),false)
  assert.doesNotMatch(await ask(),/7321|Giá vốn/)
  const patch = async (id,changes) => { book.patch('person',id,changes); await book.settled() }
  await patch('staff',{roles:['manager']})
  assert.equal(cost('third'),7321)
  assert.match(await ask(),/7[.,]?321|Giá vốn/)
  await patch('staff',{exception:{deny:['stock.cost'],screens:['money'],rights:['cuts']}})
  assert.equal(cost('third'),undefined)
  assert.doesNotMatch(await ask(),/7[.,]?321|Giá vốn/)
  assert.equal(pagesOf(book,third).has('money'),false)
  assert.ok(closedTo(book,third).has('money'))
  const { rightsOf } = await work('roles/really.ts')
  assert.equal(rightsOf(book,third).find(r => r.id === 'page money').sees,'none')
  assert.equal(allowance(book,'third').limit,0)
  await patch('first',{boss:'lead'})
  assert.equal(cost('third'),7321)
  await patch('second',{roles:['junior']})
  assert.equal(cost('third'),undefined)
  await patch('second',{roles:['manager']})
  await patch('first',{boss:'third'})
  assert.equal(can(book,'third','row','stock.blue'),false)
  assert.equal(pagesOf(book,third).size,0)
  assert.doesNotMatch(await ask(),/7[.,]?321|Giá vốn/)
})

test('only the owner may lift or apply a denial and even the owner must retain a closed staff record with a denial', async () => {
  const { exceptionStop } = await work('roles/exceptions.ts')
  const box = shopOf(), lead = box.one('person','lead'), staff = box.one('person','staff')
  const denied = {...staff,left:1,exception:{deny:['stock.cost']}}
  box.put('person',denied)
  assert.match(exceptionStop(box,lead,staff,denied),/Only the owner/)
  assert.match(exceptionStop(box,lead,denied,staff),/Only the owner/)
  assert.match(exceptionStop(box,box.one('person','me'),denied,null),/Keep this staff record/)
})

function conversations(unassigned = false) {
  const box = sellers({unassigned}), role = box.one('role','junior')
  box.patch('role','junior',{parts:{...role.parts,customers:{...role.parts.customers,sees:'own'},files:{sees:'all'}}})
  box.put('row',customer('staff'))
  box.put('thread',{id:'talk',wire:'pretend',who:{name:'Bluebell',phone:'000112233'},state:'open',row:'buyer',whose:'staff',at:1,made:1})
  box.put('turn',{id:'word',thread:'talk',way:'in',words:'Secret tulip',at:1,by:'',files:['attachment']})
  box.put('file',{id:'attachment',name:'Tulip.pdf',of:'thread/talk',by:'staff',at:1})
  box.put('notice',{id:'notice',to:'staff',by:'me',at:1,on:{of:'thread',id:'talk'},words:'Tulip notice'})
  return box
}

test('handover cuts off old and incoming conversation, files, notice, search and writes for the seller and helper',async t=>{
  const { opens } = await work('server/sight.ts')
  const os=await server(t,conversations()), old=await enter(os,'staff'), lead=await enter(os,'lead'), next=await enter(os,'next')
  const read=async request=>(await request('/api/all')).text()
  assert.match(await read(old),/Secret tulip/)
  assert.ok(opens(os.box,'staff','attachment'))
  const live=await follow(old,()=>post(lead,[assign(os.box.one('row','buyer'),'next','lead')]),'event: all')
  const privateText=/tulip|bluebell|000112233/i
  assert.doesNotMatch(live,privateText)
  const add={id:'followup',way:'note',thread:'talk',by:'next',words:'Tulip again',at:Date.now()}
  await post(next,[change('turn',null,add,'next',Date.now())])
  assert.match(await read(next),/Tulip again/)
  assert.doesNotMatch(await read(old),privateText)
  assert.doesNotMatch(await (await old('/api/find?q=Tulip')).text(),privateText)
  for (const id of ['staff','bot']) {
    assert.equal(can(os.box,id,'thread','talk'),false)
    assert.equal(opens(os.box,id,'attachment'),false)
  }
  const attempt={...add,id:'attempt',by:'staff'}
  await post(old,[change('turn',null,attempt,'staff',Date.now())],404)
  assert.equal(os.box.one('turn','attempt'),undefined)
})

test('the customer pool controls conversations, including free, desk and unlinked cases',()=>{
  for(const unassigned of [true,false]) {
    const box=conversations(unassigned)
    box.put('row',customer())
    assert.equal(can(box,'staff','thread','talk'),unassigned)
    assert.equal(can(box,'next','turn','word'),unassigned)
    box.patch('thread','talk',{row:undefined})
    assert.ok(can(box,'staff','thread','talk'))
    assert.equal(can(box,'next','thread','talk'),false)
    box.put('row',customer('lead'))
    box.put('desk',{id:'inbox',lead:'staff',knows:['next']})
    box.patch('thread','talk',{row:'buyer',desk:'inbox'})
    for (const id of ['staff','next']) assert.ok(can(box,id,'thread','talk'))
  }
})

test('all readers compete for a free customer, stale pages lose and a current owner may move it',async t=>{
  const box=sellers({unassigned:true}), row=customer()
  box.put('person',person('other',['manager']))
  box.put('row',row)
  const os=await server(t,box), lead=await enter(os,'lead'), other=await enter(os,'other'), owner=await enter(os,'me')
  const results=await Promise.all([[lead,'lead'],[other,'other']].map(([ask,id])=>post(ask,[assign(row,id,id)],[200,409])))
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  const current=os.box.one('row','buyer')
  await post(owner,[assign(row,'next','me')],409)
  await post(owner,[assign(current,'next','me')])
  assert.deepEqual(os.box.one('row','buyer').values.assigned,['next'])
})

test('team leads and both named sellers keep the customer, order and bill without opening it to outsiders',async t=>{
  const box=linked(sellers())
  box.patch('person','staff',{team:'West'})
  box.patch('house','house',{teams:[{id:'team',name:'West',lead:'head'}]})
  for(const id of ['head','outside']) box.put('person',person(id,['junior']))
  const os=await server(t,box), owner=await enter(os,'me'), row=os.box.one('row','buyer')
  await post(owner,[change('row',row,{...row,values:{...row.values,assigned:['staff','next']}},'me',Date.now())])
  for(const id of ['staff','head','next','outside']) {
    for (const [kind,item] of [['row','buyer'],['order','direct'],['bill','invoice']]) assert.equal(can(os.box,id,kind,item),id!=='outside',id+' '+kind)
  }
})

test('closed pool asks for a seller, and undo to a departed seller frees the row and tells the owner',async t=>{
  const box=sellers(), row=customer('former')
  box.patch('house','house',{lang:'en'})
  box.put('person',person('former',['junior'],{left:1}))
  box.put('row',row)
  const os=await server(t,box), owner=await enter(os,'me')
  const made={...customer(undefined,'blank'),by:'me',maker:'me'}
  assert.match(await (await post(owner,[change('row',null,made,'me',Date.now())],403)).text(),/Choose a seller/)
  await post(owner,[assign(row,'next','me')])
  await post(owner,[assign(os.box.one('row','buyer'),'former','me')])
  assert.deepEqual(os.box.one('row','buyer').values.assigned,[])
  assert.ok(os.box.all('notice').some(n=>n.to==='me'&&n.on?.id==='buyer'&&/has left.*unassigned/.test(n.words)))
})

test('merged customer undo details stay out of snapshots, history, search and helper answers',async t=>{
  const box=sellers(), row=customer('staff','old')
  const gave={phone:{was:'09009876',now:'09009876 / 123'},email:{was:'hidden@example.invalid'},address:{was:'Blue Harbor'}}
  box.put('row',customer('next','live'))
  box.put('row',row)
  const os=await server(t,box), staff=await enter(os,'staff'), owner=await enter(os,'me')
  os.box.patch('row','old',{bin:Date.now(),joined:{to:'live',by:'me',at:1,moved:[],gave}})
  await os.box.settled()
  const secret=/09009876|hidden@example.invalid|Blue Harbor/
  assert.match(await (await owner('/api/all')).text(),secret)
  for(const url of ['/api/all','/api/k/row','/api/steps/old','/api/find?q=09009876']) assert.doesNotMatch(await (await staff(url)).text(),secret)
  assert.equal(asSeen(os.box,'bot','row',os.box.one('row','old')).joined,undefined)
  const {key}=await (await owner('/api/keys',{agent:'bot'})).json()
  const response=await owner('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'open',arguments:{what:'row/old'}}},{cookie:'',authorization:'Bearer '+key,'content-type':'application/json'})
  assert.doesNotMatch(await response.text(),secret)
})

test('handover resends linked orders even when the old seller retains the customer table, and a setting edit resends too',async t=>{
  const box=linked(sellers()), role=box.one('role','junior')
  box.patch('role','junior',{tables:{...role.tables,buyers:{sees:'all'}}})
  const os=await server(t,box), owner=await enter(os,'me'), staff=await enter(os,'staff')
  assert.ok(can(os.box,'staff','order','direct'))
  const live=await follow(staff,()=>post(owner,[assign(os.box.one('row','buyer'),'next','me')]),'event: all')
  assert.ok(can(os.box,'staff','row','buyer'))
  assert.equal(can(os.box,'staff','order','direct'),false)
  assert.doesNotMatch(live,/"id":"direct"/)
  const table=os.box.one('table','buyers')
  const next={...table,assignment:false}
  const { slim }=await work('base/merge.ts')
  const edit={...change('table',table,next,'me',Date.now()),...slim(table,next)}
  const reset=await follow(staff,()=>post(owner,[edit]),'event: all')
  assert.match(reset,/"id":"direct"/)
})

test('claim conflict cannot name an unseen winner or disclose an unseen assignment field',async()=>{
  const { visibleName }=await work('server/sight.ts')
  const box=sellers()
  box.put('person',person('visitor',[],{access:'guest'}))
  assert.equal(visibleName(box,'visitor','staff'),undefined)
  assert.equal(visibleName(box,'next','staff'),'staff')
  box.patch('person','staff',{exception:{deny:['buyers.assigned']}})
  const table=asSeen(box,'staff','table',box.one('table','buyers'))
  assert.ok(!table.fields.some(f=>f.id==='assigned'))
  assert.equal(Object.hasOwn(table,'assignment'),false)
})

// Compare the retained SQLite list and actual response fields with the small
// in-memory rules. Warm each list before edits so a stale cache cannot pass.
const { seenList, readBigPage } = await work('server/big-query.ts')
async function parity(t, seed) {
  const os = await server(t, seed), { box, big } = os
  assert.ok(big.linksReady())
  function compare(who, kind, expected, as) {
    const me = box.one('person',who), target = as ?? who
    const look = { box, here:box, me, as:as && box.one('person',as) }
    const small = JSON.parse(JSON.stringify(seed.all(kind).filter(one => sees(seed,who,kind,one) && sees(seed,target,kind,one))
      .map(one => asSeen(seed,target,kind,one)).sort((a,b) => a.id < b.id ? -1 : 1)))
    const where = [who,as,kind].filter(Boolean).join(' ')
    if (expected) for (const [id,allowed] of Object.entries(expected)) assert.equal(small.some(one=>one.id===id),allowed,where+' '+id)
    const page = readBigPage({ big, ...look, shut:false, kind, snap:{at:big.logN(),overlay:new Map()}, offset:0, limit:100, key:'test', token:()=>assert.fail('unexpected extra page') })
    assert.deepEqual(JSON.parse(JSON.stringify(page.rows)),small,where+' page')
    assert.equal(page.total,small.length,where+' total')
    for (const shows of [undefined,'plain']) {
      const list=seenList(big,{...look,shows},kind)
      assert.ok(list,where+' must stay indexed')
      assert.deepEqual(list.ids,small.map(one=>one.id),where+' ids')
      if (shows) assert.deepEqual(JSON.parse(JSON.stringify(list.ids.map(id=>list.shown.get(id)))),small,where+' fields')
    }
    return page.rows
  }
  async function edit(kind,id,part) {
    for (const b of [seed,box]) b.patch(kind,id,part)
    await box.settled()
  }
  return {compare,edit,os}
}

function pricedCustomers(options) {
  const box=linked(sellers(options))
  const base={ by:'lead', at:1, way:'cash', amount:8200, currency:'VND' }
  box.put('payment',{...base,id:'sale-pay',order:'direct'})
  box.put('payment',{...base,id:'bill-pay',bill:'invoice'})
  return box
}
function papers(compare,who,allowed) {
  compare(who,'row',{buyer:allowed})
  compare(who,'order',{direct:allowed})
  compare(who,'bill',{invoice:allowed,indirect:allowed})
  compare(who,'payment',{'sale-pay':allowed,'bill-pay':allowed})
}

test('paged free customers include orders and payments without a seller id anywhere',async t=>{
  const seed=pricedCustomers({unassigned:true})
  seed.patch('row','buyer',{maker:'lead',by:'lead',values:{name:'Amberbird'}})
  seed.patch('order','direct',{whose:'lead'})
  seed.put('person',person('gone',['junior'],{left:1}))
  const {compare,edit}=await parity(t,seed)
  papers(compare,'next',true)
  await edit('row','buyer',{values:{assigned:['gone']}})
  papers(compare,'next',true)
  await edit('row','buyer',{values:{assigned:['bogus']}})
  papers(compare,'next',false)
})
test('paged handover removes old seller and refreshes direct bill payments for the new one',async t=>{
  const seed=pricedCustomers(), {compare,edit}=await parity(t,seed)
  papers(compare,'staff',true)
  papers(compare,'next',false)
  await edit('row','buyer',{values:{...seed.one('row','buyer').values,assigned:['next']}})
  papers(compare,'staff',false)
  papers(compare,'next',true)
  compare('staff','order',{written:true})
})
test('paged shared sellers see the same linked records and exclude an outsider',async t=>{
  const seed=pricedCustomers()
  seed.patch('row','buyer',{values:{assigned:['staff','next']}})
  seed.put('person',person('outside',['junior']))
  const {compare}=await parity(t,seed)
  for(const who of ['staff','next','outside']) papers(compare,who,who!=='outside')
})
test('paged team lead follows changes of team',async t=>{
  const seed=pricedCustomers()
  seed.patch('person','staff',{team:'West'})
  seed.patch('house','house',{teams:[{id:'team',name:'West',lead:'head'}]})
  seed.put('person',person('head',['junior']))
  const {compare,edit}=await parity(t,seed)
  papers(compare,'head',true)
  await edit('person','staff',{team:''})
  papers(compare,'head',false)
})
for (const who of ['bot','second']) test('paged helper follows the seller through '+who,async t=>{
  const seed=pricedCustomers()
  seed.put('person',person('second',['manager'],{agent:true,boss:'bot'}))
  const {compare,edit}=await parity(t,seed)
  papers(compare,who,true)
  await edit('row','buyer',{values:{assigned:['next']}})
  papers(compare,who,false)
})
test('paged hidden costs and names match the private fields in the small book',async t=>{
  const seed=payables()
  seed.put('person',person('helper',['manager'],{agent:true,boss:'clerk'}))
  seed.put('person',person('second',['manager'],{agent:true,boss:'helper'}))
  const {compare}=await parity(t,seed)
  for (const who of ['clerk','helper','second']) {
    for(const kind of ['bill','row']) {
      const rows=compare(who,kind,kind==='bill'?{hand:true}:{'stock.blue':true})
      assert.doesNotMatch(JSON.stringify(rows),/655300|Inkflower|7321/)
      compare('me',kind,undefined,who)
    }
  }
})
test('paged pure suppliers become customers only while an order links to them',async t=>{
  const seed=payables()
  seed.put('row',customer('staff'))
  seed.put('supply',{id:'s',seller:'buyer',name:'Inkflower',way:'file',currency:'VND',lines:[],reads:[],changes:[],by:'me',at:1})
  seed.put('order',orderAt('sale',12000))
  const {compare,edit,os}=await parity(t,seed)
  const read=os.big.allOf
  os.big.allOf=function(kind){assert.notEqual(kind,'order','supplier check must use the order index');return read.call(this,kind)}
  try {
    compare('clerk','row',{buyer:false})
    await edit('order','sale',{row:'buyer'})
    compare('clerk','row',{buyer:true})
    await edit('order','sale',{row:undefined})
    compare('clerk','row',{buyer:false})
  } finally {os.big.allOf=read}
})

test('paged history includes free orders and payments only while still allowed',async t=>{
  const { standingAt, stretchOf }=await work('then/stretch.ts')
  const { seenThen }=await work('server/then.ts'), { stoodAt }=await work('server/past.ts')
  const seed=pricedCustomers({unassigned:true})
  seed.patch('row','buyer',{values:{name:'Amberbird'}})
  const {box,big,keep}=await server(t,seed), who='next', hour=big.logN()
  const live=new Box(NOWHERE,{person:box.all('person'),house:box.all('house')})
  live.me=who
  async function check(allowed) {
    const {log}=await keep.after(hour,1000)
    const small=standingAt(live,seenThen(box,stretchOf(all(box),log,hour,hour,0),who))
    const large=standingAt(live,await stoodAt({box,big,who,seat:who,shut:false,settled:()=>true,most:1000,tooMany:()=>Error('too many'),since:0},live,hour))
    for (const [kind,id] of [['order','direct'],['payment','sale-pay'],['payment','bill-pay']]) {
      assert.equal(!!small.one(kind,id),allowed,id)
      assert.deepEqual(large.one(kind,id),small.one(kind,id),id)
    }
  }
  await check(true)
  box.patch('row','buyer',{values:{name:'Amberbird',assigned:['staff']}})
  await box.settled()
  assert.ok(big.logN()>hour)
  await check(false)
})

async function helperCall(owner,agent) {
  const {key}=await (await owner('/api/keys',{agent})).json()
  return async (name,args)=>{
    const answer=await (await owner('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}},
      {cookie:'',authorization:'Bearer '+key,'content-type':'application/json'})).json()
    assert.ok(answer.result && !answer.result.isError,name)
    return answer.result.content.map(part=>part.text).join('\n')
  }
}
test('paged helper answers mask names and phones through both levels and lose access on handover',async t=>{
  const seed=pricedCustomers()
  seed.put('person',person('second',['manager'],{agent:true,boss:'bot'}))
  seed.patch('row','buyer',{values:{name:'Đinh Zuyaph',phone:'0911222333',assigned:['staff']}})
  const {lentTo}=await work('masks/kept.ts')
  const os=await server(t,seed), owner=await enter(os,'me'), names=lentTo(os.box).book
  const calls=[await helperCall(owner,'bot'),await helperCall(owner,'second')]
  assert.equal(names.count.made,0)
  await Promise.all(calls.map(async (ask,index)=>{
    const agent=['bot','second'][index]
    for (const [name,args] of [['rows',{table:'Khách hàng'}],['open',{what:'row/buyer'}],['find',{words:'Zuyaph'}]]) {
      const text=await ask(name,args)
      assert.doesNotMatch(text,/Đinh|Zuyaph|0911222333/)
      assert.match(text,/\[NAME_/,agent+' '+name)
      if(name!=='open') assert.match(text,/row\/buyer/)
    }
  }))
  assert.equal(names.count.made,1)
  await post(await enter(os,'lead'),[assign(os.box.one('row','buyer'),'next','lead')])
  for (const ask of calls) assert.doesNotMatch(await ask('rows',{table:'Khách hàng'}),/row\/buyer/)
})
test('paged helper bill search and opening keep the number and omit hidden costs and suppliers',async t=>{
  const seed=payables()
  seed.put('person',person('helper',['manager'],{agent:true,boss:'clerk'}))
  const os=await server(t,seed), ask=await helperCall(await enter(os,'me'),'helper')
  for (const [name,args] of [['find',{words:'Paper42'}],['open',{what:'bill/hand'}]]) {
    const text=await ask(name,args)
    assert.match(text,/Paper42/)
    assert.doesNotMatch(text,/undefined|Inkflower|Private address|655.?300/)
  }
})
