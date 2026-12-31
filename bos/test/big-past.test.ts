// The past of a large business is worked out in bites (server/past.ts), and has to be word for word what it was in one go: for everybody, over
// anything that happened since, and while others go on saving.
import { afterAll, describe, expect, it } from 'vitest'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import { KINDS, type Change, type Held } from '../workspace/src/base/model.ts'
import { stoodAt, type Asks } from '../workspace/src/server/past.ts'
import { saidThen, toldIn } from '../workspace/src/masks/left.ts'
import { seenThen } from '../workspace/src/server/then.ts'
import { patiently } from '../workspace/src/server/their-box.ts'
import { standingAt, stretchOf } from '../workspace/src/then/stretch.ts'
import { CHANGES, tidyWorlds, world, type World } from './big-world-kit.ts'

afterAll(tidyWorlds)
const PEOPLE = ['olga', 'p-manager', 'p-sales', 'own', 'lead', 'plain', 'guest', 'gone', 'chief', 'bot-owner', 'bot-manager', 'bot-seller', 'bot']
const whole = (w: World) => Object.fromEntries(KINDS.filter((of) => of !== 'past').map((of) => [of, w.box.all(of)])) as Held
const live = (w: World, who: string) => { const one = new Box(memorySource(), { person: w.box.all('person'), house: w.box.all('house') } as Held); one.me = who; return one }
const said = (box: Box) => Object.fromEntries(KINDS.map((of) => [of, [...box.all(of)].map((one) => JSON.stringify(one)).sort()]))
const logOf = async (w: World, from: number) => (await w.keep.after(from, 100_000)).log.filter((one) => one.of !== 'past') as Change[]
const inOneGo = async (w: World, who: string, hour: number, from = hour - 3) => said(standingAt(live(w, who), seenThen(w.box, stretchOf(whole(w), await logOf(w, from), from, hour, 0), who)))
const asks = (w: World, who: string, more: Partial<Asks> = {}): Asks => ({ box: w.box as Box, big: w.big, who, seat: who, shut: false, settled: () => true, most: 60_000, tooMany: () => new Error('too much'), since: 0, ...more })
const inBites = async (w: World, who: string, hour: number, more?: Partial<Asks>) => said(standingAt(live(w, who), await stoodAt(asks(w, who, more), live(w, who), hour)))

describe('the past in bites', () => {
  it.each([3, 7])('is what it was in one go, for everybody, over whatever happened since (%i)', async (seed) => {
    const w = await world(seed, 60), marks: number[] = [w.big.logN()]
    for (let round = 0; round < 3; round++) { for (const [, puts] of CHANGES) { const some = puts(w); if (some.length) await w.save(...some) } marks.push(w.big.logN()) }
    let seen = 0, hidden = 0
    for (const who of PEOPLE) for (const hour of marks) {
      const got = await inBites(w, who, hour)
      expect(got).toEqual(await inOneGo(w, who, hour))
      seen += got.order!.length; hidden += w.big.count('order') - got.order!.length
    }
    expect(seen).toBeGreaterThan(100); expect(hidden).toBeGreaterThan(100)
    await w.keep.close?.()
  }, 60_000)

  it('is of the moment it began, whatever is saved meanwhile, and of the rights at its end', async () => {
    const w = await world(5, 1_500), hour = w.big.logN(); await w.save(...CHANGES[2]![1](w))
    const before = await inOneGo(w, 'p-manager', hour)
    let going = true, saves = 0
    const others = (async () => { while (going) { const some = CHANGES[saves++ % 6]![1](w); if (some.length) await w.save(...some); await new Promise((done) => { setImmediate(done) }) } })()
    const got = await inBites(w, 'p-manager', hour)
    going = false; await others
    expect(saves).toBeGreaterThan(3); expect(got).toEqual(before)
    // Whoever leaves in the middle gets nothing of it.
    const me = w.box.one('person', 'p-sales')!, asked = inBites(w, 'p-sales', hour)
    await w.save(['person', 'p-sales', { ...me, left: '2026-12-01' } as never])
    expect((await asked).order).toEqual([])
    await w.keep.close?.()
  }, 60_000)

  it('is of the rights of the moment it is told, whenever in it they were taken away', async () => {
    const w = await world(6, 600), hour = w.big.logN(); await w.save(...CHANGES[2]![1](w))
    const role = w.box.one('role', 'r-manager')! as unknown as { id: string }, less = { ...role, rest: { sees: 'none' }, parts: { orders: { sees: 'none' }, bills: { sees: 'none' }, customers: { sees: 'none' } } }
    const full = await inBites(w, 'p-manager', hour); await w.save(['role', role.id, less as never]); const small = await inBites(w, 'p-manager', hour); await w.save(['role', role.id, role as never])
    expect(full.order!.length).toBeGreaterThan(small.order!.length)
    let more = 0, taken = 0
    for (let after = 0; after < 40; after += 1) {
      let done = false; const asked = inBites(w, 'p-manager', hour).then((one) => { done = true; return one })
      for (let n = 0; n < after; n += 1) await new Promise((next) => { setImmediate(next) })
      if (done) { await asked; break }
      await w.save(['role', role.id, less as never]); const early = done, got = await asked
      if (!early) { taken += 1; more += Number(got.order!.length > small.order!.length) }
      await w.save(['role', role.id, role as never])
    }
    expect(taken).toBeGreaterThan(1); expect(more).toBe(0); await w.keep.close?.()
  }, 60_000)

  it('says who stood there and is gone by now, without going through all of it again', async () => {
    const w = await world(8, 200); await w.save(['row', 'zhid', { id: 'zhid', table: 'people', by: 'olga', maker: 'olga', at: 1, values: { name: 'Đinh Bảo Khuê', phone: '0911222333', rep: 'olga' } } as never]); const hour = w.big.logN(); await w.save(['row', 'zhid', null])
    const past = standingAt(live(w, 'olga'), await stoodAt(asks(w, 'olga'), live(w, 'olga'), hour)), were = toldIn(past)
    expect(were?.known.names.map(({ name }) => name)).toEqual(['Đinh Bảo Khuê']); expect(saidThen(past)).toBe(were); await w.keep.close?.()
  }, 60_000)

  it('is made once for one question, and refused when too much has happened', async () => {
    const w = await world(9, 40), hour = w.big.logN(); for (const [, puts] of CHANGES.slice(0, 4)) await w.save(...puts(w))
    let begun = 0
    await patiently(async () => { const one = stoodAt(asks(w, 'olga'), live(w, 'olga'), hour), two = stoodAt(asks(w, 'olga'), live(w, 'olga'), hour); begun += 1; expect(await one).toBe(await two) })
    expect(begun).toBe(1)
    await expect(stoodAt(asks(w, 'olga', { most: 2 }), live(w, 'olga'), hour)).rejects.toThrow('too much')
    await w.keep.close?.()
  }, 60_000)
})
