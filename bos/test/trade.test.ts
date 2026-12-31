// What we know about a trade arrives by itself in a new business: its records, stages and roles, and what it pays for today.
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { newOs, tradeOf } from '../bin/new-os.mjs'
import { DOES, does, fromFile, meant, paysPage, rulesPage, tradeFile, trades } from '../bin/trade.mjs'
import { bare } from '../workspace/src/bare.ts'
import { textOf } from '../workspace/src/docs/write.ts'
import { KEPT, withReady } from '../workspace/src/ready/open.ts'
import { faultsIn } from '../workspace/src/server/sound.ts'

const KIT = resolve(fileURLToPath(new URL('../..', import.meta.url))), DIR = join(KIT, 'node_modules/.cache', `trade-${process.pid}`)
afterAll(() => rmSync(DIR, { recursive: true, force: true }))
/** What we know of each trade lies beside this package, in our own repo, where the package has its module.json. A release has neither. */
const ours = existsSync(join(KIT, 'module.json'))

const SPEC = {
  name: 'Made Up Kites', tagline: 'Nobody’s real shop', look: 'clay', locale: { language: 'en', currency: 'GBP' }, authorities: ['Whether it is safe to fly'], today: { due: [{ object: 'hire', field: 'back_on' }] },
  roles: [{ id: 'owner', name: 'Owner', describe: 'Sets prices.' }, { id: 'desk', name: 'Desk', describe: 'Hands kites out.' }],
  objects: [
    { id: 'kite', name: 'Kite', plural: 'Kites', icon: 'tag', title: 'label', fields: [{ id: 'day', name: 'Price a day', type: 'money' }, { id: 'label', name: 'Kite', type: 'text' }, { id: 'cost', name: 'What we paid', type: 'money', sensitive: ['owner'] }, { id: 'gain', name: 'Gain', type: 'money', calc: 'day - cost' }] },
    { id: 'hire', name: 'Hire', plural: 'Hires', icon: 'key', title: 'who', fields: [{ id: 'who', name: 'Who', type: 'text' }, { id: 'kite', name: 'Kite', type: 'ref', ref: 'kite' }, { id: 'days', name: 'Days', type: 'int' }, { id: 'back_on', name: 'Back on', type: 'date' }, { id: 'due', name: 'To pay', type: 'money', calc: 'days * kite.day' }, { id: 'wind', name: 'Wind', type: 'enum', options: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] }],
      stages: { states: [{ id: 'asked', name: 'Asked', kind: 'start' }, { id: 'signed', name: 'Signed', kind: 'open' }, { id: 'back', name: 'Back', kind: 'done' }, { id: 'gone', name: 'Called off', kind: 'dropped' }], transitions: [{ from: 'asked', to: 'signed', name: 'Hand it out', approval: { roles: ['owner'], reason: 'No deposit was taken.' } }] } },
  ],
  seed: { kite: [{ ref: 'red', label: 'Red delta', day: 1250, cost: 9000 }], hire: [{ ref: 'h1', who: 'Ann', kite: '@red', days: 2, back_on: '+3d', wind: 'low', stage: 'signed' }] },
}
const STACK = { name: 'Kite shops', page: 'https://hub.test/industries/kites', only_this_trade: [{ id: 'kites-wind', n: 'Wind forecasts', top: [{ n: 'Gusty' }] }], every_business_like_it: [{ id: 'calendar-booking', n: 'Calendar and booking', status: 'now', top: [{ n: 'Calendly' }], best: { id: 'cal-com', n: 'Cal.com' } }, { id: 'accounting', n: 'Accounting', status: 'partly', top: [{ n: 'Xero' }], best: { id: 'bigcapital', n: 'Bigcapital' } }], sold_for_it: [{ n: 'KiteDesk' }] }
const lay = async (kept: unknown, rows = true) => { KEPT.set('kites', kept as never); return withReady(bare({ name: 'Kites' }), 'kites', { rows }) }

describe('a trade file starts the kit', () => {
  it('lays down its records, links, sums and stages, and every example row', async () => {
    const { kept } = fromFile(SPEC), held = await lay(kept), hires = held.table!.find((one) => one.name === 'Hires')!, kites = held.table!.find((one) => one.name === 'Kites')!, field = (name: string) => hires.fields.find((one) => one.name === name)!
    expect(faultsIn(held)).toEqual([]); expect(field('Kite')).toMatchObject({ type: 'link', to: kites.id }); expect(field('To pay')).toMatchObject({ type: 'sum', sum: '{Days} * {Kite.Price a day}' }); expect(field('Back on').due).toBe(true)
    // Green is finished: “Signed” is on the way here, whatever the word usually means.
    expect(field('Stage').options!.map((one) => [one.label, one.tone])).toEqual([['Asked', 'neutral'], ['Signed', 'info'], ['Back', 'ok'], ['Called off', 'crit']])
    expect(hires.views.map((one) => one.kind)).toEqual(['grid', 'board', 'calendar'])
    const [red] = held.row!.filter((one) => one.table === kites.id), [ann] = held.row!.filter((one) => one.table === hires.id)
    expect(red!.values[kites.fields.find((one) => one.name === 'Price a day')!.id]).toBe(12.5); expect(ann!.values[field('Kite').id]).toEqual([red!.id])
  })
  it('keeps out what only some may see, and what is worked out from it, and says so on a page', () => {
    const { kept, left } = fromFile(SPEC), said = JSON.stringify(kept.tables), page = rulesPage(SPEC, left, 'en').words
    expect(said).not.toContain('What we paid'); expect(said).not.toContain('Gain'); expect(said).not.toContain('9000'); expect(JSON.stringify(kept)).not.toContain('Nobody’s real shop')
    for (const line of ['**Kites**: What we paid (Owner)', '**Kites**: Gain', '**Desk**: Hands kites out.', '**Hire, Hand it out**: Owner. No deposit was taken.', 'Whether it is safe to fly', 'does not hold anybody to them yet']) expect(page).toContain(line)
  })
  it('stops at an example that does not fit its own field', () => {
    for (const [field, value] of [['kite', '@blue'], ['wind', 'gale'], ['back_on', 'soon'], ['stage', 'lost']]) { const spec = structuredClone(SPEC); Object.assign(spec.seed.hire[0]!, { [field!]: value }); expect(() => fromFile(spec)).toThrow(`Hire, example h1`) }
  })
  it.runIf(ours)('holds for every trade file we have', async () => {
    const all = Object.keys(trades()).filter((id) => tradeFile(id)); expect(all.length).toBeGreaterThan(5)
    for (const id of all) { const { kept } = fromFile(tradeFile(id)), held = await lay(kept); expect([id, faultsIn(held)]).toEqual([id, []]); expect(held.table!.length).toBe(kept.tables.length + 1) }
  })
})
describe('the ready-made businesses a trade starts from', () => {
  it.runIf(ours)('hold with their example rows', async () => {
    const all = [...new Set(Object.values(trades() as Record<string, { as?: string }>).map((one) => one.as).filter((as) => as !== undefined))]; expect(all.length).toBeGreaterThan(5)
    for (const as of all) expect([as, faultsIn(await withReady(bare({ name: 'Kites' }), as, { rows: true }))]).toEqual([as, []])
  })
})
describe('what a trade pays for today', () => {
  it('counts only what the parts of this app do', () => {
    const page = paysPage(STACK), without = (gone: string) => paysPage(STACK, { has: (path: string) => path !== gone })
    expect(page).toMatchObject({ does: 1, of: 2 }); expect(page.words.indexOf('Calendly')).toBeLessThan(page.words.indexOf('keep what you have')); expect(page.words.indexOf('Xero')).toBeGreaterThan(page.words.indexOf('keep what you have'))
    expect(without('booking/book.ts').does).toBe(0); expect(paysPage(STACK, { places: ['home', 'calendar'] }).does).toBe(0); expect(paysPage(STACK, { places: ['home', 'calendar', 'outside'] }).does).toBe(1)
    expect(page.words).not.toContain('KiteDesk'); expect(paysPage(STACK, { sold: true }).words).toContain('KiteDesk')
    for (const job of Object.keys(DOES)) expect([job, !!does(job)]).toEqual([job, true])
  })
  it.runIf(ours)('knows a trade by our name for it, by a ready-made business and by the Hub’s', () => {
    expect(meant('Law firm').id).toBe('law-firms'); expect(meant('gym').id).toBe('gyms-fitness'); expect(meant('nail-salon')).toEqual({ id: 'nail-salon', hub: 'nail-salon', guess: true })
  })
})
describe('new-os.mjs --trade', () => {
  const ask = async (path: string) => (path === 'industries/legal' || path === 'industries/kite-shop' || path === 'industries/gyms' ? STACK : null)
  it.runIf(ours)('writes both into the app, and the app opens with them', async () => {
    const asked = { name: 'Quay Law', trade: 'law-firms' }, brought = await tradeOf(asked, { ask }); newOs(join(DIR, 'law'), { ...asked, ...brought })
    const at = (path: string) => readFileSync(join(DIR, 'law', path), 'utf8'); expect(JSON.parse(at('src/ready/all/law-firms.json')).tables.length).toBe(tradeFile('law-firms').objects.length)
    expect(at('src/first.ts')).toContain('"law-firms", { rows: false'); expect(at('src/first.ts')).toContain('withTrade(await opened())')
    const { withTrade } = await import(/* @vite-ignore */ join(DIR, 'law/src/trade.ts')) as { withTrade: (held: ReturnType<typeof bare>) => ReturnType<typeof bare> }, held = withTrade(bare({ name: 'Quay Law' }))
    expect(held.doc!.map((one) => one.title)).toEqual(['Start here', 'Who does what here', 'What this trade pays for today']); expect(textOf(held.doc![2]!.body)).toContain('Calendly'); expect(faultsIn(held)).toEqual([])
  })
  it.runIf(ours)('works for a ready-made business and for any trade of the Hub, and leaves the others alone', async () => {
    expect((await tradeOf({ as: 'gym' }, { ask })).pages).toHaveLength(1); expect(await tradeOf({ as: 'cleaning' }, { ask })).toEqual({}); expect(await tradeOf({ name: 'Plain' }, { ask })).toEqual({})
    const kites = await tradeOf({ like: 'kite-shop' }, { ask }); expect(kites).toMatchObject({ trade: 'kite-shop', like: undefined }); expect(kites.as).toBeUndefined()
    await expect(tradeOf({ trade: 'submarine' }, { ask })).rejects.toThrow('nothing for it'); await expect(tradeOf({ trade: 'saas-base-stack' }, { ask })).rejects.toThrow('--trade')
  })
  it.runIf(ours)('still makes the business when the Hub is down, and says what is missing', async () => {
    const down = vi.fn(async () => { throw new Error('gone') }), brought = await tradeOf({ trade: 'law-firms' }, { ask: down })
    expect(down).toHaveBeenCalled(); expect(brought.kept).toBeTruthy(); expect(brought.pages).toHaveLength(1); expect(brought.told.join()).toContain('NOT what it pays for'); expect(existsSync(DIR)).toBe(true)
  })
})
