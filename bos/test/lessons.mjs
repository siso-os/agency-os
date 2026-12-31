// What real use taught us about signing people in and what they may do, asked of the Agency OS kit's own server. The lessons are read from
// Code Hub's own list, and its check runs this file, so a new lesson fails there until somebody has asked it of the kit. Nothing is installed.
//   node --test packages/siso-blocks/bos/test/lessons.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { lay, work } from '../bin/lay.mjs'

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')), hub = read('../../../code-hub/parts.json')

const AT = 'https://team.test', DAY = 86_400_000
const person = (id, access) => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access })
const change = (of, was, now) => ({ changes: [{ id: crypto.randomUUID(), of, item: (now ?? was).id, was, now, by: 'whoever', at: 1 }] })

/** A salon with Ann and Olga who own it, Bob who works there and Gus who is a guest, and a browser for whoever asks. */
async function salon(t) {
  const { held } = await lay(read('../workspace/src/ready/all/salon.json'), { house: { name: 'Juno', zone: 'UTC' } })
  const ann = held.person[0].id; held.site[0].on = true
  held.person.push(person('olga', 'owner'), person('bob', 'member'), person('gus', 'guest'))
  held.room = [...held.room ?? [], { id: 'pair', name: 'pair', kind: 'direct', people: [ann, 'bob'], order: 1, read: {} }]
  held.message = [...held.message ?? [], { id: 'said', room: 'pair', by: ann, at: 5, words: 'between the two of us', marks: {} }]
  held.bill = [...held.bill ?? [], { id: 'bill', way: 'in', number: '1', who: 'Quay', lines: [], tax: '0', currency: 'GBP', sent: '2026-01-01', due: '2026-01-02', state: 'draft', by: ann, at: 1 }]
  const { serve } = await work('server/server.ts'), { sqliteKeep } = await work('server/keep.ts'), dir = mkdtempSync(join(tmpdir(), 'bos-lessons-')), keep = sqliteKeep(dir), os = await serve({ keep, first: () => held, address: AT })
  t.after(async () => { await os.close(); rmSync(dir, { recursive: true, force: true }) })
  const browser = (from = '10.0.0.1') => { let cookie = ''; return async (method, path, body) => { const got = await os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) }), from), set = got.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]; return got } }
  const link = async (who) => (await os.link(who)).split('/').at(-1)
  const enter = async (who) => { const ask = browser(), got = await ask('POST', '/api/door', { link: await link(who) }); assert.equal(got.status, 200); return Object.assign(ask, { set: got.headers.get('set-cookie') }) }
  return { os, held, ann, browser, link, enter }
}
const inside = async (ask) => (await ask('GET', '/api/all')).status === 200

const ASKED = {
  'login-staff': {
    'Give each person two counters': async (t) => {
      const { os, ann, enter } = await salon(t), owner = await enter(ann), olga = await enter('olga'), bob = await enter('bob'), one = (id) => os.box.one('person', id)
      assert.ok(await inside(bob)); assert.equal((await owner('POST', '/api/changes', change('person', one('bob'), { ...one('bob'), left: Date.now() }))).status, 200)
      assert.ok(!await inside(bob), 'Bob left and is still in')
      assert.equal((await olga('POST', '/api/invite', { person: 'gus' })).status, 200); assert.equal((await owner('POST', '/api/changes', change('person', one('olga'), { ...one('olga'), access: 'member' }))).status, 200)
      assert.equal((await olga('POST', '/api/invite', { person: 'gus' })).status, 403, 'Olga owns it no more and can still invite')
    },
    'One day was too short': async (t) => {
      const { enter } = await salon(t), bob = await enter('bob'), now = Date.now(), clock = t.mock.method(Date, 'now', () => now)
      assert.match(bob.set, new RegExp(`Max-Age=${30 * DAY / 1000}\\b`))
      for (const days of [29, 58]) { clock.mock.mockImplementation(() => now + days * DAY); assert.ok(await inside(bob), `out after ${days} days of use`) }
      clock.mock.mockImplementation(() => now + 89 * DAY); assert.ok(!await inside(bob), 'in after 31 days away')
    },
    'Count failed sign-ins per address': async (t) => {
      const { browser, link } = await salon(t), thief = browser('192.0.2.6'), tries = []
      for (let n = 0; n < 12; n++) tries.push((await thief('POST', '/api/door', { link: `guess${n}` })).status)
      assert.equal(tries.at(-1), 429, 'nobody stops the guessing'); assert.equal((await browser('192.0.2.7')('POST', '/api/door', { link: await link('bob') })).status, 200, 'the thief locked Bob out')
    },
    'No mail provider means no password reset': async (t) => {
      // It has no password. Who lost their way in asks an owner, who is handed the new link itself; nothing says a mail went out.
      const { ann, enter, browser } = await salon(t), got = await (await (await enter(ann))('POST', '/api/invite', { person: 'bob' })).json(), token = JSON.stringify(got).match(/[\w-]{43}/)?.[0]
      assert.ok(token, 'the owner is not handed the link'); assert.equal((await browser()('POST', '/api/door', { link: token })).status, 200)
    },
    'The library leaves three doors open': async (t) => {
      const { enter, link, browser } = await salon(t), thief = await enter('bob'), bob = await enter('bob'), old = await link('bob')
      for (const one of await (await bob('GET', '/api/sessions')).json()) if (!one.here) await bob('DELETE', `/api/sessions/${one.id}`)
      assert.ok(await inside(bob)); assert.ok(!await inside(thief), 'the thief is still signed in')
      await link('bob'); assert.equal((await browser()('POST', '/api/door', { link: old })).status, 410, 'the older link still opens')
    },
    'Tell it which server stands in front': async () => {
      const { onNode } = await work('server/start.ts'), from = async (address, line) => { let seen; await onNode(async (_, who) => { seen = who; return new Response(null, { status: 204 }) }, address)({ url: '/', headers: { host: 'team.test', ...(line ? { 'x-forwarded-for': line } : {}) }, socket: { remoteAddress: '127.0.0.1' }, on() {}, once() {} }, { on() {}, once() {}, setHeader() {}, writeHead() { return this }, write() {}, end() {}, flushHeaders() {} }); return seen }
      assert.equal(await from(AT, 'made up, 192.0.2.6'), '192.0.2.6', 'it does not count the address the server in front gives'); assert.equal(await from(undefined, '192.0.2.6'), '127.0.0.1', 'with nothing in front, it believes the visitor')
    },
    'Show nobody what was kept under an email address': async (t) => {
      const { os, held } = await salon(t), cut = held.offer.find((one) => one.name === 'Cut'), day = (() => { const on = new Date(Date.now() + 4 * DAY); while ([0, 6].includes(on.getUTCDay())) on.setUTCDate(on.getUTCDate() + 1); return on.toISOString().slice(0, 10) })()
      const book = async (from, hour, more) => { const form = new URLSearchParams({ at: String(Date.parse(`${day}T${hour}:00:00Z`)), email: 'mara@example.test', zone: 'UTC', ...more }); return os.fetch(new Request(`${AT}/o/${held.site[0].key}/book/${cut.id}`, { method: 'POST', headers: { origin: AT, 'x-out': '1' }, body: form }), from) }
      const mara = await book('192.0.2.1', '10', { name: 'Mara Quill', phone: '+1-555-0123', note: 'Allergic to latex' }); assert.equal(mara.status, 200)
      const other = await book('192.0.2.2', '12', { name: 'Stranger' }), said = await other.text(); assert.equal(other.status, 200)
      for (const hers of ['Quill', '0123', 'latex']) assert.ok(!said.includes(hers), `a stranger is shown "${hers}"`)
    },
    'Look whether the library is really called': async (t) => {
      const { browser } = await salon(t), stranger = browser()
      for (const [how, path] of [['GET', '/api/all'], ['POST', '/api/changes'], ['GET', '/api/follow?from=0'], ['GET', '/api/files/x'], ['GET', '/api/sessions'], ['GET', '/api/keys'], ['POST', '/api/invite'], ['POST', '/api/ask']]) assert.equal((await stranger(how, path, how === 'GET' ? undefined : {})).status, 401, path)
    },
  },
  permissions: {
    'Ask for an ability': { missing: 'The kit has three kinds of person (owner, member, guest) and no named abilities: a role from a trade file is told on a page, not kept to.' },
    'Have a check fail the build': { missing: 'There is no ability to ask for yet, so the kit compares the kind of person by name.' },
    'Being allowed to do a thing': async (t) => {
      const { ann, enter } = await salon(t), seen = async (who) => JSON.stringify((await (await (await enter(who))('GET', '/api/all')).json()).held.message ?? [])
      assert.match(await seen(ann), /between the two of us/); assert.match(await seen('bob'), /between the two of us/); assert.doesNotMatch(await seen('olga'), /between the two of us/, 'an owner reads what two others said to each other')
    },
    'Name what a client': async (t) => {
      const { os, enter } = await salon(t), gus = await enter('gus'), { held } = await (await gus('GET', '/api/all')).json(), me = os.box.one('person', 'gus')
      assert.deepEqual(held.bill ?? [], [], 'a guest sees the bills'); assert.equal((await gus('POST', '/api/changes', change('person', me, { ...me, access: 'owner' }))).status, 403, 'a guest becomes an owner'); assert.equal((await gus('POST', '/api/invite', { person: 'bob' })).status, 403)
    },
  },
}

for (const [id, asked] of Object.entries(ASKED)) {
  const { lessons } = hub.parts.find((part) => part.id === id), of = (lesson) => Object.keys(asked).filter((start) => lesson.startsWith(start))
  test(`${id}: every lesson has been asked of the kit`, () => {
    assert.deepEqual(lessons.filter((lesson) => of(lesson).length !== 1), [], 'say in lessons.mjs how the kit stands up to it')
    assert.deepEqual(Object.keys(asked).filter((start) => !lessons.some((lesson) => lesson.startsWith(start))), [], 'no such lesson any more')
  })
  for (const [start, how] of Object.entries(asked)) test(`${id}: ${start}`, typeof how === 'function' ? {} : { todo: how.missing }, typeof how === 'function' ? how : () => {})
}
