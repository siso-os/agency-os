import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as wait } from 'node:timers/promises'

export function items(data) {
  const db = new DatabaseSync(join(data, 'business.db'), { readOnly: true })
  try {
    return db.prepare('SELECT kind, value FROM items ORDER BY kind, id').all().map(({ kind, value }) => [kind, JSON.parse(value)])
  } finally { db.close() }
}

const of = (records, type) => records.filter(([kind]) => kind === type).map(([, value]) => value)
function compare(data, expected) {
  const actual = items(data)
  // First boot records the list of pages known to the owner. The tour stamps the owner's first visit.
  for (const [kind, record] of actual) {
    if (kind === 'house' && !('knows' in of(expected, 'house')[0])) delete record.knows
    if (kind === 'person' && record.id === 'me' && !of(expected, 'person').find(p => p.id === 'me')?.toured) delete record.toured
  }
  assert.deepEqual(actual, expected)
}

async function settings(page, go, data, { id, label, colour, off, switchName }) {
  await go('settings/house')
  const name = page.locator('textarea[aria-label=Name]')
  await name.fill(label + ' test')
  await name.press('Enter')
  await go('settings/look')
  await page.locator('button[data-look=' + colour + ']').click()
  await go('settings/people')
  await page.locator('.ws-setting select:enabled').last().selectOption('guest')
  await go('settings/places')
  const toggle = page.getByRole('switch', { name: switchName, exact: true })
  assert.ok(await toggle.isChecked())
  await toggle.click()
  const grid = view => view.kind === 'grid'
  const table = of(items(data), 'table').find(t => t.views.some(grid))
  await go('tables/' + table.id + '/' + table.views.find(grid).id)
  await page.getByRole('button', { name: 'Add a field' }).click()
  await page.locator('.ws-field-form input').first().fill(label + ' note')
  await page.locator('.ws-field-form button[type=submit]').click()
  await go(id)
  await page.getByText(label + ' 0', { exact: true }).waitFor()
  const records = items(data), [house] = of(records, 'house')
  assert.equal(house.name, label + ' test')
  assert.equal(house.look, colour)
  assert.ok(of(records, 'person').some(person => person.access === 'guest'))
  assert.equal(of(records, 'table').find(t => t.id === table.id).fields.at(-1).name, label + ' note')
  assert.ok(!house.places.includes(off) && house.places.includes(id) && house.places.includes('weekplan'))
}

async function fill(data, pg, id, rows) {
  if (pg) {
    await pg.admin.query('INSERT INTO ' + id + ' SELECT * FROM json_to_recordset($1) AS r(id integer,note text)', [JSON.stringify(rows)])
  } else {
    const db = new DatabaseSync(join(data, id + '.db'))
    try {
      db.exec('BEGIN')
      const insert = db.prepare('INSERT INTO ' + id + ' VALUES (?,?)')
      for (const row of rows) insert.run(row.id, row.note)
      db.exec('COMMIT')
    } finally { db.close() }
  }
}

async function walk(page, go, { id, label, switchName }, expected) {
  await go(id)
  await page.getByText(label + ' 320', { exact: true }).waitFor()
  await go('weekplan')
  await page.getByText('Week plan for ' + label).waitFor()
  await go('settings/places')
  const toggle = name => page.getByRole('switch', { name, exact: true })
  assert.equal(await toggle(switchName).isChecked(), false)
  assert.equal(await toggle('Calendar').isDisabled(), true)
  assert.equal(await toggle('Week plan').isChecked(), true)
  const routes = [...of(expected, 'house')[0].places.filter(r => r !== 'calendar'), 'settings']
  for (const route of routes) {
    const old = await page.locator('.ws-main').innerText()
    await go(route)
    await page.waitForFunction(previous => {
      const text = document.querySelector('.ws-main')?.innerText.trim()
      return text && text !== previous && !text.startsWith('Loading')
    }, old)
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
    assert.doesNotMatch(await page.locator('.ws-main').innerText(), /something went wrong|this page could not|try again later/i, route)
  }
  console.log(label, routes.length, 'enabled pages')
}

export async function run(browser, app, client, pg, expected) {
  const { id, label } = client
  const data = join(app, 'data', pg ? 'pg' : 'sqlite')
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = String(socket.address().port)
  socket.close()
  const url = 'http://127.0.0.1:' + port
  const page = await browser.newPage({ reducedMotion: 'reduce' }), errors = []
  page.on('pageerror', error => errors.push([page.url(), error.message]))
  page.on('console', msg => { if (msg.type() === 'error') errors.push([page.url(), msg.text()]) })
  const server = spawn(process.execPath, ['dist-server/start.js', 'demo'], {
    cwd: app, stdio: ['ignore', 'ignore', 'inherit'],
    env: { PATH: process.env.PATH, PORT: port, DATA: data, HOST: '127.0.0.1',
      ...(pg && { PGHOST: pg.admin.options.host, PGUSER: id, PGDATABASE: 'postgres' }) },
  })
  const stopped = once(server, 'exit')
  try {
    for (let i = 0; i < 300 && !(await fetch(url).catch(() => false)); i++) {
      assert.equal(server.exitCode, null, 'server did not start')
      await wait(100)
    }
    const go = async route => { await page.goto(url + '/#/' + route); await page.locator('.ws-main').waitFor() }
    const rows = Array.from({ length: 320 }, (_, n) => ({ id: n + 1, note: label + ' ' + n + ' – ' + (n * 17) }))
    if (!expected) {
      await settings(page, go, data, client)
      await fill(data, pg, id, rows)
    } else {
      await walk(page, go, client, expected)
      compare(data, expected)
    }
    const answer = await page.request.get(url + '/api/own/' + id + '/list')
    assert.equal(answer.status(), 200)
    assert.deepEqual(await answer.json(), rows)
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
    server.kill()
    await stopped
  }
  console.log(client.trade, pg ? 'PostgreSQL' : 'SQLite', '320 records, no console errors')
  return items(data)
}
