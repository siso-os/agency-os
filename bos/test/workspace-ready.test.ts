import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { GROUNDS, LOOKS } from '../src/index.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { GLYPH_NAMES } from '../workspace/src/base/glyph-names.ts'
import type { Deed, Person } from '../workspace/src/base/model.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { foresee } from '../workspace/src/hands/foresee.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { testsOf } from '../workspace/src/hands/names.ts'
import { setUp } from '../workspace/src/hands/shape.ts'
import { answerTo } from '../workspace/src/numbers/facts.ts'
import { fits } from '../workspace/src/numbers/fit.ts'
import { standingOf } from '../workspace/src/numbers/goals.ts'
import { titleOf } from '../workspace/src/numbers/names.ts'
import { siteOf } from '../workspace/src/doors/keys.ts'
import { nearest } from '../workspace/src/ready/find.ts'
import { horizon, READY } from '../workspace/src/ready/list.ts'
import { begin, openKept, saidFor, standing, withReady, wouldLay } from '../workspace/src/ready/open.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'
import { readScreen } from '../workspace/src/screens/read.ts'
import { partsOf, saysPart } from '../workspace/src/screens/say.ts'
import { isDone, say } from '../workspace/src/fields/values.ts'
import { buyersOf, peopleTables } from '../workspace/src/customers/who.ts'
import { peopleTables as inboxPeopleTables } from '../workspace/src/inbox/who.tsx'

const DAY = 86_400_000, fresh = (more: Person[] = []) => { const held = bare({ name: 'Mine', currency: 'GBP' }, { name: 'Ada Bright' }); return new Box(memorySource(), { ...held, person: [...held.person!, ...more] }) }
const penny = { id: 'penny', name: 'Penny', role: '', team: '', email: '', agent: true, may: { setup: 'alone', delete: 'alone', rows: 'alone' } } as Person

describe('the businesses that stand ready', () => {
  it('there is a file for each and each has its file', () => { expect(readdirSync(join(import.meta.dirname, '../workspace/src/ready/all')).map((one) => one.replace('.json', '')).sort()).toEqual(READY.map((one) => one.id).sort()) })
  it('no two share a picture, and every picture, look and drawing is one we have', () => {
    expect(new Set(READY.map((one) => one.picture)).size).toBe(READY.length)
    for (const one of READY) { expect(GROUNDS.some((ground) => ground.name === one.picture), one.picture).toBe(true); expect(LOOKS as readonly string[]).toContain(one.look); for (const icon of [one.icon, ...one.tables.map(([, drawing]) => drawing.split(':')[0]!)]) expect(GLYPH_NAMES as readonly string[], `${one.id} ${icon}`).toContain(icon) }
  })
  it('uses a local landscape for each new business and keeps a picture someone picked', async () => {
    for (const one of READY) expect(GROUNDS.find((g) => g.name === horizon[one.id])?.landscape, one.id).toBe(true)
    const kept = await openKept('shop')
    for (const ground of ['mountain road', 'drawn:contour', 'morning-sail', 'data:image/webp;base64,AAAA']) {
      const box = fresh()
      box.patch('house', 'house', { ground, groundChosen: true })
      box.take(wouldLay(box, kept))
      expect(box.one('house', 'house')?.ground).toBe(ground)
    }
  })
  it.each(READY)('$id: every table, row, view and step of it holds', async (one) => {
    const box = fresh(), changes = wouldLay(box, await openKept(one.id)), kept = await openKept(one.id); box.take(changes)
    const tables = box.all('table').filter((table) => table.id !== 'tasks'); expect(tables.map((table) => table.name)).toEqual(one.tables.map(([name]) => name)); expect(box.one('house', 'house')).toMatchObject({ name: one.name, look: one.look, ground: horizon[one.id], mark: one.icon, currency: 'GBP' })
    for (const table of tables) {
      const rows = box.all('row').filter((row) => row.table === table.id); expect(rows.length, `${table.name} rows`).toBeGreaterThanOrEqual(3); expect(table.views.length).toBeGreaterThan(0)
      for (const field of table.fields.filter((each) => each.type === 'link')) for (const row of rows) for (const id of (row.values[field.id] as string[] | undefined) ?? []) expect(box.one('row', id)?.table, `${table.name} ${field.name}`).toBe(field.to)
      for (const field of table.fields.filter((each) => each.type === 'sum')) for (const row of rows) expect(say(box, table, row, field), `${table.name} ${field.name}`).not.toMatch(/NaN|Infinity|#/)
      for (const row of rows) isDone(table, row)
    }
    expect(tables.some((table) => table.fields.some((field) => field.type === 'link')), 'its tables know each other').toBe(true); expect(box.all('list').length).toBeGreaterThanOrEqual(2)
    expect(JSON.stringify(kept)).not.toMatch(/\b(gmail|outlook|instagram|google|facebook)\b/i)
  })
  it('its examples are of this week whenever that is, and a Monday stays one', async () => {
    const kept = await openKept('gym'), then = (now: number) => JSON.stringify(saidFor(fresh(), kept, { now })).match(/"\d{4}-\d{2}-\d{2}/g)!.map((one) => Date.parse(one.slice(1))), made = then(Date.parse('2026-12-23T12:00:00Z')), later = then(Date.parse('2027-08-20T09:00:00Z'))
    const by = (later[0]! - made[0]!) / DAY; expect(by % 7).toBe(0); expect(by).toBeGreaterThan(233); expect(by).toBeLessThan(247); expect(later.map((one, n) => (one - made[n]!) / DAY)).toEqual(made.map(() => by))
  })
  it('stands there to walk around in, at the same addresses each time, and nothing is here yet', async () => {
    const box = fresh(), deed = await standing(box, 'salon'), again = await standing(fresh(), 'salon'), would = foresee(box, deed)
    expect(deed.changes.map((one) => one.item)).toEqual(again.changes.map((one: Deed['changes'][number]) => one.item)); expect(would.one('table', 'ready.salon.0') ?? would.one('row', 'ready.salon.0')).toBeDefined(); expect(would.all('table').length).toBeGreaterThan(4); expect(box.all('table')).toHaveLength(1)
  })
  it('is laid down under your name, with its examples or without, and one press takes it back', async () => {
    const box = fresh(), before = JSON.stringify([box.one('house', 'house'), box.all('table'), box.all('list'), box.all('room')]), laid = await begin(box, 'gym', { name: 'Riverside', rows: false })
    expect(box.one('house', 'house')!.name).toBe('Riverside'); expect(new Set(box.all('row').map((one) => one.table))).toEqual(new Set(['tasks'])); expect(box.all('site')).toHaveLength(1); expect(box.all('table').length).toBeGreaterThan(4); box.takeBack(laid); expect([box.all('row'), box.all('site'), box.all('offer'), box.all('panel'), box.all('card'), box.all('goal')]).toEqual([[], [], [], [], [], []]); expect(JSON.stringify([box.one('house', 'house'), box.all('table'), box.all('list'), box.all('room')])).toBe(before)
  })
  it('has screens of its own, said in sentences of which every word is understood', async () => {
    for (const { id } of READY) {
      const box = fresh(), kept = await openKept(id); await begin(box, id, {}); const made = box.all('screen')
      expect(made.map((one) => one.name), id).toEqual(kept.screens!.map((one) => one.split(':')[0])); expect(made.map((one) => !!one.top), id).toEqual([true, false])
      for (const says of kept.screens!) for (const bit of readScreen(box, says).bits) expect(bit.name || bit.what, `${id}: ${bit.words}`).toBeTruthy()
      // As many things as were said: nothing was read as two, and nothing twice.
      for (const [n, one] of made.entries()) expect(partsOf(box.all('part'), one.id).length, kept.screens![n]).toBe(kept.screens![n]!.replace(/"[^"]*"/g, '').split(',').length)
    }
  })
  it('while it waits for a yes the agent goes on with it, and one yes lays down all of it', async () => {
    const box = fresh([penny]); await openKept('bikes'); const did = (name: string, given: object) => act(box, 'penny', name, given), first = did('set_up', { like: 'bikes' }), deed = first.deed!
    expect(first.text).toContain('go on with it'); expect(box.all('table')).toHaveLength(1)
    // It reads as it will be, and what is made of it joins it.
    expect(did('rows', { table: 'Hires' }).text).toContain(`As it will be, once deed/${deed} has its yes`)
    const monday = did('screen', { says: 'Monday: money in by month, late repairs, how many open hires' }); expect(monday.wrong, monday.text).toBeFalsy(); expect(monday.deed).toBe(deed); expect(monday.text).toContain('It joined'); expect(monday.text).not.toContain('New with it')
    expect(did('put_rows', { table: 'Hires', rows: [{ values: { Hire: 'Saturday, two bikes' } }] }).deed).toBe(deed); expect(did('set_up', { business: { currency: 'EUR' } }).deed).toBe(deed)
    // It can be shown where people talk, to be said yes to there.
    const shown = did('say', { to: ['Ada'], words: 'Your shop, ready to look at.', show: `deed/${deed}` }); expect(shown.wrong, shown.text).toBeFalsy(); expect(box.all('message').at(-1)!.carries).toEqual({ of: 'deed', id: deed })
    // Words are not said before their room is there, and what has nothing to do with it goes its own way.
    expect(did('say', { to: ['#Workshop'], words: 'Hello' })).toMatchObject({ wrong: true, text: expect.stringContaining('Do it when that has been said') })
    const own = did('put_rows', { table: 'Tasks', rows: [{ values: { Task: 'Order pumps' } }] }); expect(own.deed).not.toBe(deed); expect(box.all('row').map((one) => one.table)).toEqual(['tasks'])
    expect(box.all('deed').filter((one) => one.state === 'asks')).toHaveLength(1); expect(agree(box, box.one('deed', deed)!)).toBe('done')
    expect(box.all('screen').map((one) => one.name)).toEqual(['Hire desk', 'Workshop', 'Monday']); expect(box.one('house', 'house')!.currency).toBe('EUR');
    const hires = box.all('table').find((one) => one.name === 'Hires')!; expect(box.all('row').some((one) => one.table === hires.id && Object.values(one.values).includes('Saturday, two bikes'))).toBe(true)
    // Done, it is a thing of the past: what comes next stands by itself.
    expect(did('screen', { says: 'Friday: late repairs' }).deed).not.toBe(deed)
  })
  it('beside what is there already, its screens show its own tables, and laid down twice there is one of each', async () => {
    const box = new Box(memorySource(), sample({})), before = new Set(box.all('table').map((one) => one.id)), had = new Set(box.all('screen').map((one) => one.id)); await begin(box, 'studio', {})
    const made = box.all('screen').filter((one) => !had.has(one.id)); expect(made).toHaveLength(2)
    for (const one of made) for (const { what } of partsOf(box.all('part'), one.id)) if (what.is === 'rows') expect(before.has(what.table), saysPart(box, what, 'en')).toBe(false)
    const again = fresh(), said = { screens: ['Desk: my tasks, who is on'] }; for (const _ of [1, 2]) setUp(again, said, (table, given) => testsOf(again, table, given)); expect(again.all('screen')).toHaveLength(1); expect(partsOf(again.all('part'), again.all('screen')[0]!.id)).toHaveLength(2)
  })
  it('beside tables of the same name it brings its own under another, and its links follow', async () => {
    const box = new Box(memorySource(), sample({})); await begin(box, 'studio', {}); const own = box.all('table').filter((one) => one.name === 'Projects 2'); expect(own).toHaveLength(1)
    for (const table of box.all('table').slice(-6)) for (const field of table.fields) if (field.type === 'link' && /project/i.test(field.name)) expect(field.to).toBe(own[0]!.id)
  })
  it('starts without the places its trade has no use for, and leaves those of a business that is running', async () => {
    const law = await withReady(bare({ name: 'Riverside' }), 'law', { rows: true }), gym = await withReady(bare({ name: 'Riverside' }), 'gym'), shop = await withReady(bare({ name: 'Riverside' }), 'shop')
    expect(law.house![0]).toMatchObject({ places: expect.arrayContaining(['-till', '-stock', '-deliver']) }); expect(gym.house![0]).toMatchObject({ places: expect.not.arrayContaining(['-posts']) }); expect(shop.house![0]).toMatchObject({ places: [] })
    const box = new Box(memorySource(), sample()); await begin(box, 'law', { first: true }); expect(box.one('house', 'house')!.places).toEqual([])
  })
  it('a workspace can open as one', async () => { const held = await withReady(bare({ name: 'Riverside' }), 'gym', { rows: true, house: { name: 'Riverside', look: 'ink' } }); expect(held.house![0]).toMatchObject({ name: 'Riverside', look: 'ink', ground: horizon.gym }); expect(held.row!.length).toBeGreaterThan(15) })
  it('each ready business names its own customer table, never staff, mills or orders', async () => {
    const want: Record<string, string[]> = {
      bikes: ['Customers'], builders: ['Clients'], cleaning: ['Clients'], events: ['Clients'],
      groomer: ['Customers'], gym: ['Members'], law: ['Clients'], lettings: ['Tenants', 'Owners'],
      nursery: ['Customers'], restaurant: ['Guests'], roastery: ['Customers'], salon: ['Clients'],
      shop: ['Customers'], studio: ['Clients'], vans: ['Shops'], vet: ['Owners'],
    }
    expect(Object.keys(want).sort()).toEqual(READY.map((one) => one.id).sort())
    for (const { id } of READY) {
      const box = fresh(); box.take(wouldLay(box, await openKept(id)))
      expect(peopleTables(box).map((one) => one.name), `${id} customers`).toEqual(want[id])
      expect(inboxPeopleTables(box.all('table')).map((one) => one.name), `${id} inbox`).toEqual(want[id])
    }
    const shop = fresh(); shop.take(wouldLay(shop, await openKept('shop')))
    expect(buyersOf(shop)).toHaveLength(12)
  })
})
describe('what customers see of one, and how it goes', () => {
  it.each(READY)('$id: a front page that is shut, things to book, a board that answers and one goal', async ({ id, picture }) => {
    const box = fresh(); await begin(box, id, {}); const front = box.one('site', 'front')!, cards = box.all('card'), goals = box.all('goal'), book = box.all('offer')
    expect(front.on).toBe(false); expect(front.line).toBeTruthy(); expect(front.about).toBeTruthy(); expect(front.cover).toBe(GROUNDS.find((one) => one.name === (horizon[id] ?? picture))!.name)
    expect(book.length).toBeGreaterThanOrEqual(3); expect(new Set(book.map((one) => one.name)).size).toBe(book.length); for (const one of book) { expect(one.minutes).toBeGreaterThan(0); expect(one.about, one.name).toBeTruthy() }
    expect(box.all('panel')).toHaveLength(1); expect(goals).toHaveLength(1); expect(cards.length).toBeGreaterThanOrEqual(7); expect(new Set(cards.map((one) => titleOf(box, one, 'en'))).size).toBe(cards.length)
    for (const card of cards) { const answer = answerTo(box, card.ask), title = titleOf(box, card, 'en'); expect(answer?.facts.length, title).toBeGreaterThan(0); if (card.as && !card.goal) expect(fits(answer!), title).toContain(card.as) }
  })
  it.each(READY)('$id: its goal is begun and not reached, whatever day somebody looks', async ({ id }) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const shares: number[] = []
      for (let day = 0; day < 42; day += 3) { vi.setSystemTime(new Date(2026, 11, 20 + day, 11)); const box = fresh(); await begin(box, id, {}); shares.push(standingOf(box, box.all('goal')[0]!)!.share) }
      expect(Math.max(...shares)).toBeGreaterThan(0); expect(Math.max(...shares)).toBeLessThan(1)
    } finally { vi.useRealTimers() }
  })
  it('its front page can be looked at before it is yours', async () => { const box = fresh(), seen = foresee(box, await standing(box, 'gym')); expect(siteOf(seen, 'front')).toMatchObject({ kind: 'front', on: false }); expect(seen.all('panel')).toHaveLength(1); expect(box.all('site')).toHaveLength(0) })
  it('its owner finds what to do first on their list, and the page they start on wears its picture', async () => {
    const box = fresh(); await begin(box, 'gym', {}); const mine = box.all('row').filter((one) => one.table === 'tasks').map((one) => Object.values(one.values).find((value) => typeof value === 'string' && / /.test(value)))
    expect(mine).toEqual(['Look at the front page, then open it', 'Put your own in place of the examples', 'Invite the people you work with']); expect(box.one('doc', 'welcome')!.cover).toBe(box.one('house', 'house')!.ground)
  })
  it('a front page and a booking that are there stay as they are', async () => {
    const box = fresh(); await begin(box, 'gym', {}); box.patch('site', 'front', { line: 'Ours', on: true }); const had = box.all('offer').map((one) => one.id); await begin(box, 'bikes', { name: 'Again' })
    expect(box.one('site', 'front')).toMatchObject({ line: 'Ours', on: true }); expect(box.all('offer').slice(0, had.length).map((one) => one.id)).toEqual(had); expect(box.all('panel').map((one) => one.name)).toEqual(['Overview', 'Again'])
  })
})
describe('finding yours', () => {
  it.each([['we cut hair and do nails', 'salon'], ['I run a small dental clinic', 'vet'], ['gara xe', 'bikes'], ['bakery', 'roastery'], ['We are plumbers in Leeds', 'builders'], ['yoga studio', 'gym'], ['quan an', 'restaurant'], ['ecommerce', 'shop']])('%s', (words, id) => { expect(nearest(words)[0]?.id).toBe(id) })
  it('nothing asked is all of them, and nonsense is none', () => { expect(nearest('')).toHaveLength(READY.length); expect(nearest('zxqv')).toHaveLength(0) })
})
describe('an agent starts from one', () => {
  const call = (box: Box, given: object) => hands(new Request('http://x/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'set_up', arguments: given } }) }), 'penny', box).then((one) => one.json() as Promise<{ result: { isError?: boolean; content: { text: string }[] } }>)
  it('in one short call, and says only what differs', async () => {
    const box = fresh([penny]), { result } = await call(box, { like: 'gym', business: { name: 'Riverside' }, tables: [{ table: 'Members', fields: [{ name: 'Locker', type: 'number' }] }], rooms: [{ name: 'Front desk talk' }] })
    expect(result.isError, result.content[0]!.text).toBeFalsy(); const deed = box.all('deed')[0]!; expect(agreeTo(box, deed)).toBe(true)
    expect(box.one('house', 'house')!.name).toBe('Riverside'); expect(box.all('table').find((one) => one.name === 'Members')!.fields.at(-1)!.name).toBe('Locker'); expect(box.all('room').some((one) => one.name === 'Front desk talk')).toBe(true)
    // Whoever stands in its rows is the owner, never the agent.
    expect(JSON.stringify(box.all('row').map((one) => one.values))).not.toContain('penny')
  })
  it('a part of a business leaves the house as it is', async () => { const box = fresh([penny]); await call(box, { like: 'bikes', called: 'Hire desk', bare: true }); agreeTo(box, box.all('deed')[0]!); expect(box.one('house', 'house')!.name).toBe('Mine'); expect(box.all('table').length).toBeGreaterThan(3); expect(box.all('row')).toHaveLength(0) })
  it('nor does it open a shop beside it', async () => { const box = fresh([penny]); await call(box, { like: 'bikes', called: 'Hire desk', bare: true }); agreeTo(box, box.all('deed')[0]!); expect(box.all('table').length).toBeGreaterThan(3); expect([box.all('site'), box.all('offer'), box.all('panel')]).toEqual([[], [], []]) })
  it('one that is not there is told which are', () => { const told = act(fresh([penny]), 'penny', 'set_up', { like: 'spaceport' }); expect(told.wrong).toBe(true); expect(told.text).toContain('gym') })
})
function agreeTo(box: Box, deed: Deed) { return deed.state === 'done' || agree(box, deed) === 'done' }
