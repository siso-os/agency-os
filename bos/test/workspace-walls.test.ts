// Small walls. What is somebody else's answers as if it were not there; a frame is believed from its own address only; whoever is signed in is
// not slowed by a stranger at the same address; and a page for one role is in nobody else's lists, links, search or hands.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Checklist, Doc, Goal, Held, Kind, Kinds, Login, Role, Room, Row, Table } from '../workspace/src/base/model.ts'
import { isNamed, roleIn } from '../workspace/src/base/seen.ts'
import { levelOf, setLevel } from '../workspace/src/docs/share.ts'
import { dayIn } from '../workspace/src/calendar/times.ts'
import { newHatch } from '../workspace/src/hatch/hatch.ts'
import { WITH } from '../workspace/src/server/with.ts'
import { AT, Browser, came, edit, named, open, shutAll, team } from './workspace-ways-kit.ts'

beforeEach(() => { setLocale('en') })
afterEach(shutAll)
const made = { by: 'ann', at: 1, made: 1, order: 1 }
const LEDGER: Role = { id: 'ledger', name: 'Ledger', icon: 'Book:info', order: 1, opens: ['docs', 'tables', 'mine'], parts: { docs: { sees: 'all', add: true, change: true } }, tables: {}, rest: { sees: 'own', add: true, change: true }, by: 'ann', at: 1 }
const write = (text: string, more: unknown[] = []) => [{ id: `b-${text.length}`, type: 'paragraph', props: {}, content: [{ type: 'text', text, styles: {} }, ...more], children: [] }]
const TASKS = { id: 'todo', name: 'Tasks', icon: 'list', fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'who', name: 'Who', type: 'person' }], views: [], ...made } as unknown as Table
const THEIRS: { [K in Kind]?: Kinds[K] } = {
  row: { id: 'gift', table: 'todo', values: { name: 'Buy a gift for Cy', who: ['bob'] }, ...made, by: 'bob' } as unknown as Row,
  doc: { ...made, id: 'plan', parent: null, title: 'What we pay', body: write('Nine hundred'), only: ['ann', 'bob'] } as Doc,
  list: { ...made, id: 'round', name: 'Safe count', icon: 'x', steps: [], who: ['bob'], only: ['ann', 'bob'], start: '2026-01-01' } as unknown as Checklist,
  goal: { ...made, id: 'aim', name: 'Profit', ask: { of: 'money', figure: 'in' }, from: '2026-01-01', start: 0, to: 5, who: 'ann' } as unknown as Goal,
  room: { id: 'den', name: 'Owners', kind: 'room', people: ['ann', 'bob'], closed: true, order: 1, read: {} } as Room,
  login: { id: 'bank', name: 'Bank', kind: 'bank', url: 'https://bank.example', user: 'x', who: ['bob'], by: 'ann', at: 1 } as Login,
}
/** Cy has a role that opens only their own rows. */
const first = (more: Partial<Held> = {}) => (): Held => { const base = team(); return { ...base, role: [LEDGER], person: base.person!.map((one) => (one.id === 'cy' ? { ...one, roles: ['ledger'] } : one)), table: [...(base.table ?? []), TASKS], ...Object.fromEntries(Object.entries(THEIRS).map(([kind, one]) => [kind, [one]])), ...more } }

describe('what is another person’s', () => {
  it('answers a change, a word on it and a look back as if it were not there', async () => {
    const os = await open(undefined, { first: first() }), cy = await came(os, 'cy'), held = JSON.stringify((await cy.say<{ held: Held }>('GET', '/api/all')).held)
    for (const secret of ['Buy a gift', 'What we pay', 'Safe count', 'Profit', '"Owners"', 'bank.example']) expect(held, secret).not.toContain(secret)
    const told = ({ status, why }: { status: number; why?: string }) => ({ status, why })
    for (const [kind, one] of Object.entries(THEIRS) as [Kind, { id: string }][]) {
      // One sentence for all of them, and it does not say which of the two it is.
      const not = { status: 404, why: 'That is not here, or it is not for you.' }, turn = (item: object) => (kind === 'row' ? { ...item, order: 9 } : { ...item, name: 'x', title: 'x' }) as never
      expect(told(await cy.put(edit(kind, one as never, turn(one)))), `${kind} changed`).toEqual(not)
      expect(told(await cy.put(edit(kind, one as never, null))), `${kind} thrown away`).toEqual(not)
      const steps = async (id: string) => { const { status, ...rest } = await cy.say('GET', `/api/steps/${encodeURIComponent(`${kind}/${id}`)}`); return [status, JSON.stringify(rest)] }
      expect(await steps(one.id), `${kind}, what happened to it`).toEqual(await steps('never-was'))
      if (kind !== 'row' && kind !== 'doc') continue
      const remark = (id: string) => edit('remark', null, { id: `r-${id}`, on: { of: kind, id }, by: 'cy', at: 2, words: 'Hm' } as never)
      expect(told(await cy.put(remark(one.id))), `a word on the ${kind}`).toEqual(told(await cy.put(remark('never-was'))))
    }
    expect((await cy.say('GET', '/api/past/plan')).status).toBe((await cy.say('GET', '/api/past/never-was')).status)
    // And whoever may, may.
    const bob = await came(os, 'bob'), was = os.box.one('doc', 'plan')!; expect((await bob.put(edit('doc', was, { ...was, title: 'Pay' }))).status).toBe(200)
  })
})

describe('a word from a frame', () => {
  it('is believed only when its address was asked for first', () => {
    const root = join(import.meta.dirname, '../..'), files: string[] = [], walk = (at: string) => { for (const name of readdirSync(at)) { if (name === 'node_modules' || name.startsWith('dist') || name.startsWith('.')) continue; const path = join(at, name); if (statSync(path).isDirectory()) walk(path); else if (/\.(tsx?|mjs)$/.test(name)) files.push(path) } }
    for (const part of ['bos/workspace/src', 'chat/web']) walk(join(root, part))
    // Only the monorepo includes the showroom. Check every shipped frame in either tree.
    if (existsSync(join(root, 'showroom/src'))) walk(join(root, 'showroom/src'))
    const deaf = files.flatMap((path) => readFileSync(path, 'utf8').split('\n').flatMap((line) => (/(?:^|[^.\w])(?:window\.|self\.)?addEventListener\(['"]message['"]|window\.onmessage/.test(line) && !/origin\s*===?\s*|origin\s*!==?\s*/.test(line) ? [`${path.slice(root.length)}: ${line.trim().slice(0, 120)}`] : [])))
    expect(files.length).toBeGreaterThan(500); expect(deaf).toEqual([])
  })
})

describe('how much one may ask', () => {
  it('is shared by strangers at one address, and whoever is signed in there has their own', async () => {
    const os = await open(), today = dayIn(Date.now(), os.box.one('house', 'house')!.zone), hatch = { ...newHatch('in', { of: 'row', id: 'x' }, 'Mia', today, '', 'ann', 1) }; os.box.put('hatch', hatch); await os.box.settled()
    const at = '198.51.100.11', bob = await came(os, 'bob', at), see = (one: Browser) => one.ask('GET', `/o/${hatch.key}`).then((got) => got.status), strangers = [new Browser(os, at), new Browser(os, at)]
    let n = 0; while (n < 500 && (await see(strangers[n % 2]!)) === 200) n += 1
    expect(n, 'two strangers, one budget').toBe(400); expect(await see(new Browser(os, at))).toBe(429)
    expect(await see(bob)).toBe(200); expect((await bob.ask('GET', '/api/all')).status).toBe(200); expect(await see(new Browser(os, '198.51.100.12'))).toBe(200)
    // Making up a cookie gives nobody a budget of their own.
    const sly = new Browser(os, at); sly.jar.set('ws', 'x'.repeat(43)); expect(await see(sly)).toBe(429)
  })
  it('ends for one person without ending for the next', async () => {
    const os = await open(), at = '198.51.100.11', bob = await came(os, 'bob', at), cy = await came(os, 'cy', at); let last = 200, n = 0
    while (n < 2_500 && last !== 429) { last = (await bob.ask('GET', '/api/steps/x')).status; n += 1 }
    expect(last).toBe(429); expect((await cy.ask('GET', '/api/all')).status).toBe(200)
  })
})

describe('a page for a role', () => {
  const PAGE = { ...made, id: 'prices', parent: null, title: 'What we pay suppliers', body: write('Nine hundred'), only: ['ann', roleIn('ledger')] } as Doc, INSIDE = { ...made, id: 'inner', parent: 'prices', title: 'Discounts we get', body: write('Ten in a hundred') } as Doc
  const OPEN = { ...made, id: 'hello', parent: null, title: 'Welcome', body: write('Read this: ', [{ type: 'mention', props: { of: 'doc', id: 'prices' } }]) } as Doc
  it('is there for whoever has the role, and for nobody else in a list, a search, a link or a file of it', async () => {
    const os = await open(undefined, { first: first({ doc: [PAGE, INSIDE, OPEN] }) }), cy = await came(os, 'cy'), bob = await came(os, 'bob')
    const all = async (one: Browser) => (await one.say<{ held: Held }>('GET', '/api/all')).held
    expect((await all(cy)).doc!.map((one) => one.id).sort()).toEqual(['hello', 'inner', 'prices']); expect((await all(bob)).doc!.map((one) => one.id)).toEqual(['hello'])
    expect(JSON.stringify(await all(bob)), 'the name of a page a link leads to').not.toContain('What we pay suppliers')
    expect((await bob.ask('GET', '/api/past/prices')).status).toBe(404); expect((await bob.ask('GET', '/api/paper?of=doc&id=prices')).status).toBe(404); expect((await cy.ask('GET', '/api/paper?of=doc&id=prices')).status).toBe(200)
    // The role is taken away: so is the page.
    const ann = await named(os, 'ann'), was = os.box.one('person', 'cy')!; expect((await ann.put(edit('person', was, { ...was, roles: [] }))).status).toBe(200); expect((await all(cy)).doc!.map((one) => one.id)).toEqual(['hello'])
  })
  it('is not there for an agent’s hands, by name, by address or by words', async () => {
    const os = await open(undefined, { ...WITH, first: first({ doc: [PAGE, INSIDE, OPEN] }) }), ann = await came(os, 'ann'), { key } = await ann.say<{ key: string }>('POST', '/api/keys', { agent: 'scout', name: 'x' }); expect(key).toBeTruthy()
    const call = async (name: string, given: object) => (await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } }) }), '198.51.100.21')).text()
    for (const [name, given] of [['find', { words: 'suppliers' }], ['find', { words: 'hundred' }], ['look', {}], ['open', { what: 'page/prices' }], ['open', { what: 'page/inner' }], ['open', { what: 'page/hello' }]] as const) { const said = await call(name, given); expect(said, `${name} ${JSON.stringify(given)}`).not.toMatch(/Nine hundred|Ten in a hundred|Discounts we get|What we pay suppliers/); expect(said.length).toBeGreaterThan(20) }
    expect(await call('open', { what: 'page/hello' })).toContain('Welcome')
  })
  it('is shared and unshared by a press, and nobody is left in by the way', async () => {
    const os = await open(undefined, { first: first({ doc: [{ ...PAGE, only: ['ann'] }] }) }), box = os.box, doc = () => box.one('doc', 'prices')!, who = (id: string) => box.one('person', id)!
    box.me = 'ann'; setLevel(box, doc(), roleIn('ledger'), 'read'); expect(isNamed(doc().only!, 'cy', who('cy'))).toBe(true); expect(['cy', 'bob'].map((id) => levelOf(box, doc(), who(id)))).toEqual(['read', 'none'])
    setLevel(box, doc(), 'cy', 'none'); expect(levelOf(box, doc(), who('cy'))).toBe('none'); expect(doc().only).not.toContain(roleIn('ledger'))
  })
})
