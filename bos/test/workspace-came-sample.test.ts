// The made-up shop says where its orders came from: enough to look at, in both languages, and all of it adds up.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Held, Kind } from '../workspace/src/base/model.ts'
import { broughtBy, VIEWS } from '../workspace/src/came/brought.ts'
import { sourcesOf } from '../workspace/src/came/source.ts'
import type { World } from '../workspace/src/base/line.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

const world = (held: Held): World => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
describe.each(['en', 'vi'] as const)('the made-up shop in %s', (lang) => {
  let held: Held; const now = Date.now()
  beforeAll(async () => { held = (await shop({ now, house: { lang } })) as Held }, 60_000)
  it('has adverts that paid and adverts that did not, and says what it does not know', () => {
    const here = world(held), asked = { facts: earnedOf(here, { costs: true }).facts, orders: held.order!, adverts: held.advert!, route: (id: string | undefined) => here.one('route', id), from: sourcesOf(here).of, since: dayKey(now - 27 * 86_400_000), until: dayKey(now), currency: 'USD', costs: true }
    for (const view of VIEWS) { const { lines, all } = broughtBy(asked, view), sum = (of: 'net' | 'spent' | 'left') => lines.reduce((n, one) => n + (one[of] ?? 0), 0); expect([view, sum('net'), sum('spent'), sum('left')]).toEqual([view, all.net, all.spent, all.left]) }
    const { lines, all, unknown } = broughtBy(asked, 'advert'), runs = lines.filter((one) => one.id.startsWith('advert/'))
    if (process.env.SHOWS) console.log(lines.map((one) => `${one.id} ${one.orders} ${one.net} ${one.spent ?? '-'} ${one.left}`).join('\n'))
    expect(runs.some((one) => one.left! > 0)).toBe(true); expect(runs.some((one) => one.left! < 0)).toBe(true); expect(unknown).toBeGreaterThan(all.net * .05); expect(unknown).toBeLessThan(all.net * .5)
  })
  it('has a link for each thing, pressed on most days', () => { expect(held.route!.length).toBeGreaterThan(5); expect(new Set(held.route!.map((one) => one.code)).size).toBe(held.route!.length); for (const one of held.route!) expect(Object.keys(one.taps!).length).toBeGreaterThan(10) })
})
