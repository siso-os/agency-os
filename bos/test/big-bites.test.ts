// Work that goes through a long list says where it can be left for a moment (base/bites.ts), and on the server saves are let in there
// (server/their-box.ts). What comes out has to be what comes out in one go, for whom it was asked, with the rights they have at the end.
import { afterAll, describe, expect, it } from 'vitest'
import { throughFound, letsFind, lets, toTheEnd, worked, type Bites } from '../workspace/src/base/bites.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Box as BoxType } from '../workspace/src/base/box.ts'
import { Box } from '../workspace/src/base/box.ts'
import { fold } from '../workspace/src/base/fold.ts'
import { KINDS, type Kind } from '../workspace/src/base/model.ts'
import { trial } from '../workspace/src/hands/trial.ts'
import { bigBoxBacking, isBigKind } from '../workspace/src/server/big-tables.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { bitesFor, findsIn, heldUp, itStands, patiently, theirDoor } from '../workspace/src/server/their-box.ts'
import { CHANGES, tidyWorlds, world, type World } from './big-world-kit.ts'

afterAll(tidyWorlds)
const WHO = ['olga', 'p-manager', 'p-sales', 'plain', 'own', 'lead', 'mixed2', 'guest', 'bot', 'bot-owner', 'bot-manager', 'bot-seller', 'bot-plain']
const settled = () => true
const boxOf = (w: World) => Object.assign(Object.create(null), { ...w.box, linked: (of: Kind, field: string, value: string) => (isBigKind(of) ? bigBoxBacking(w.big).linked!(of, field, value) : undefined), between: () => undefined }) as BoxType
function seat(w: World, who: string) {
  const real = boxOf(w), held = Object.fromEntries(KINDS.filter((of) => !isBigKind(of)).map((of) => [of, w.box.all(of).filter((one) => sees(w.box, who, of, one)).map((one) => asSeen(w.box, who, of, one))])), box = new Box(memorySource(), held as never)
  box.attachBacking(theirDoor({ box: real, big: w.big, who, settled })); box.me = who; lets(box, bitesFor(real, who, settled)); letsFind(box, findsIn(w.big, settled))
  return box
}
const busy = (ms: number) => { const until = performance.now() + ms; while (performance.now() < until); }

describe('work in bites', () => {
  it('runs to its end at once where nobody lets anybody in', () => {
    let n = 0
    expect(worked({}, 'a sum', function* (): Bites<number> { for (; n < 5; n++) yield; return n })).toBe(5)
  })

  it('lets others in, is done once, and what needed it begins again', async () => {
    const w = await world(11, 40), box = seat(w, 'olga')
    let begun = 0, steps = 0, others = 0, done = false
    const other = () => { if (!done) { others += 1; setImmediate(other) } }
    setImmediate(other)
    const said = await patiently(() => { begun += 1; return worked(box, 'slow', function* (): Bites<number> { for (const _ of box.all('order')) { steps += 1; busy(3); yield } return box.all('order').length }) })
    done = true
    expect(said).toBe(w.big.allOf('order').length)
    expect(steps).toBe(said)
    expect(begun).toBeLessThan(4)
    expect(others).toBeGreaterThan(said / 5)
    await w.keep.close?.()
  }, 60_000)

  it('is worked out again when somebody’s rights changed meanwhile, and never answers with the old ones', async () => {
    const w = await world(12, 60), box = seat(w, 'p-sales')
    let first = true
    const count = () => patiently(() => worked(box, 'mine', function* (): Bites<string[]> {
      const ids = box.all('order').map((one) => one.id)
      yield
      if (first) { first = false; const me = w.box.one('person', 'p-sales')!; void w.save(['person', 'p-sales', { ...me, left: 1 } as never]) ; busy(8) }
      for (let n = 0; n < 5; n++) yield
      return ids
    }))
    expect(w.box.all('order').some((one) => sees(w.box, 'p-sales', 'order', one))).toBe(true)
    expect(await count()).toEqual([])
    await w.keep.close?.()
  }, 60_000)

  it('gives a mistake to whoever asked, and runs at once when something stands already', async () => {
    const w = await world(13, 20), box = seat(w, 'olga'), wrong = new Error('no such thing')
    let told = 0
    await expect(patiently(() => { try { return worked(box, 'wrong', function* (): Bites<number> { yield; throw wrong }) } catch (error) { if (error === wrong) told += 1; throw error } })).rejects.toBe(wrong)
    expect(told).toBe(1)
    let begun = 0
    expect(await patiently(() => { begun += 1; itStands(); return worked(box, 'after', function* (): Bites<number> { yield; return 7 }) })).toBe(7)
    expect(begun).toBe(1)
    await w.keep.close?.()
  }, 60_000)

  it('a trial works in bites too, on its own, until something is changed in it', async () => {
    const w = await world(14, 60), box = seat(w, 'olga'), before = heldUp.n
    const many = (on: BoxType) => worked(on, 'how many', function* (): Bites<number> { const all = on.all('order'); yield; return all.length })
    const every: Parameters<typeof trial>[2] = () => true, none: Parameters<typeof trial>[2] = (_box, _me, of) => of !== 'order'
    const got = await patiently(() => {
      const plain = trial(box, 'olga').on, less = trial(box, 'olga', every, { ...box.one('person', 'olga')!, roles: [] }, (_of, one) => one).on, fewer = trial(box, 'olga', none).on
      return [many(box), many(plain), many(less), many(fewer)]
    })
    const all = w.big.allOf('order').length
    expect(got).toEqual([all, all, all, 0])
    const [was, now] = await patiently(() => { const { on } = trial(box, 'olga'), one = on.all('order')[0]!, had = many(on); on.put('order', { ...one, id: 'tried-one' }); return [had, many(on)] })
    expect([was, now]).toEqual([all, all + 1])
    expect(heldUp.n).toBe(before)
    await w.keep.close?.()
  }, 60_000)

  it('the index of words never misses what somebody sees, and says nothing of short words', async () => {
    const w = await world(15, 120)
    for (let n = 0; n < 10; n++) { const puts = w.pick(CHANGES.slice(0, 12))[1](w); if (puts.length) await w.save(...puts) }
    await w.big.ready()
    let looked = 0
    for (const who of WHO) {
      const box = seat(w, who), find = findsIn(w.big, settled)
      for (const kind of ['order', 'bill'] as const) {
        const list = await patiently(() => box.all(kind) as readonly { id: string; who?: string; number?: string; lines?: { words: string }[] }[])
        for (const one of list) for (const word of new Set(fold([one.who, one.number, ...(one.lines ?? []).map((each) => each.words)].join(' ')).split(/\s+/).flatMap((each) => [each, each.slice(1), each.slice(0, 3)]))) {
          const ids = find(kind, [word])
          if ([...word].length < 3) expect(ids).toBeUndefined()
          else if (ids) { looked += 1; expect(ids.includes(one.id)).toBe(true) }
        }
        const word = fold(list[0]?.number ?? 'none'), found = await patiently(() => { const ids: string[] = []; toTheEnd(throughFound(box, kind, [word], (one) => { ids.push(one.id) })); return ids })
        // In the order of the whole list, and nothing that they do not see.
        expect(found).toEqual(list.map((one) => one.id).filter((id) => found.includes(id)))
      }
    }
    expect(looked).toBeGreaterThan(100)
    await w.keep.close?.()
  }, 60_000)
})
