// Morning papers, reports and alarms go to one person after another (server/one-by-one.ts). They say the same as when everybody waited for all of them, and
// a save gets its turn between two people.
import { afterAll, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import { KINDS, type Held, type Kind, type Kinds } from '../workspace/src/base/model.ts'
import { runReports, type OutMail } from '../workspace/src/numbers/send.ts'
import { bring, comesNow } from '../workspace/src/paper/boy.ts'
import { bigBoxBacking, isBigKind } from '../workspace/src/server/big-tables.ts'
import { longMarks, papersRound, reportsRound } from '../workspace/src/server/one-by-one.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { heldUp, theirDoor } from '../workspace/src/server/their-box.ts'
import { tidyWorlds, world, type Any, type Put, type World } from './big-world-kit.ts'

afterAll(tidyWorlds)
const WHO = ['olga', 'p-manager', 'p-sales', 'plain', 'own', 'gone', 'lead'], NOW = Date.parse('2026-06-15T09:30:00')
const seen = (box: Box, who: string, some: readonly Kind[]): Held => Object.fromEntries(some.map((of) => [of, (box.all(of) as Kinds[Kind][]).filter((one) => sees(box, who, of, one)).map((one) => asSeen(box, who, of, one))])) as Held
const small = KINDS.filter((of) => !isBigKind(of))
/** The server's own box over the disk. */
function server(w: World) {
  const box = new Box(memorySource(), Object.fromEntries(small.map((of) => [of, w.box.all(of)])) as Held)
  box.attachBacking(bigBoxBacking(w.big)); box.whole = true; box.me = 'server'
  return box
}
const theirs = (held: Held, who: string) => { const one = new Box({ ...memorySource(), rules: true }, held); one.me = who; return one }
const old = (box: Box) => (who: string) => { const one = box.one('person', who); return !one || one.left ? null : theirs(seen(box, who, KINDS), who) }
const now = (box: Box, w: World) => (who: string) => { const one = box.one('person', who); if (!one || one.left) return null; const own = theirs(seen(box, who, small), who); own.attachBacking(theirDoor({ box, big: w.big, who, settled: () => true })); return own }
/** One turn at a time, as in the server, and who had one. */
function turns() { let last: Promise<unknown> = Promise.resolve(); const log: string[] = []; return { log, inTurn: <T,>(run: () => Promise<T>, by = 'round'): Promise<T> => { const next = last.then(() => { log.push(by); return run() }); last = next.catch(() => {}); return next } } }
const wrote = (box: Box) => box.changes.map(({ of, item, now: one }) => { const { id: _id, at: _at, ...rest } = (one ?? {}) as Any; return JSON.stringify([of, of === 'notice' && !item.startsWith('paper') ? '' : item, rest]) })

async function morning(seed: number) {
  const w = await world(seed, 80), ask = (of: string, figure: string) => ({ of, figure, only: { currency: 'VND' } })
  await w.save(['house', 'house', { ...(bare({ name: 'Made up', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'olga', name: 'Olga' }).house![0] as unknown as Any), ...(w.box.one('house', 'house') as unknown as Any), zone: 'Asia/Ho_Chi_Minh' }],
    ...WHO.map((id): Put => ['person', id, { ...(w.box.one('person', id) as unknown as Any), email: `${id}@example.test`, paper: '09:00' }]),
    ...[['d1', 'sales'], ['d2', 'money'], ['d3', 'people']].map(([id, ready]): Put => ['digest', id!, { id: id!, name: `Report ${id}`, ready, every: 'day', hour: 8, to: WHO, file: 'csv', on: true, by: 'olga', at: 1 }]),
    ...[['a1', 'orders', 'over', 0], ['a2', 'orders', 'under', 1], ['a3', 'money', 'over', 1]].map(([id, of, way, bound]): Put => ['alarm', id as string, { id: id as string, name: `Alarm ${id}`, ask: ask(of as string, 'count'), way, bound, to: WHO, mail: true, on: true, by: id === 'a2' ? 'gone' : 'olga', at: 1 }]))
  return w
}

describe('what goes out by itself, one person after another', () => {
  it.each([31, 32])('says what it said when all were kept waiting (made-up business %i)', async (seed) => {
    const w = await morning(seed), before = heldUp.n, was: OutMail[] = [], is: OutMail[] = [], had = server(w), box = server(w), marks = longMarks(), looked = new Map<string, string>()
    await runReports(had, { now: NOW, viewOf: old(had), enqueue: (mail) => { was.push(mail) } })
    for (const one of had.all('person').filter((each) => comesNow(had, each, NOW))) bring(had, one, old(had)(one.id)!, NOW)
    const { inTurn } = turns(), round = { box, inTurn, eyesOf: now(box, w) }, report = () => reportsRound({ ...round, marks, goes: true, looked, add: (mail) => { is.push(mail) } }, () => NOW)
    await report(); expect(await papersRound(round, () => NOW)).toBeGreaterThan(3)
    expect(was.length).toBeGreaterThan(6)
    expect(is).toEqual(was)
    expect(wrote(box)).toEqual(wrote(had))
    // Nothing goes twice, and an alarm is worked out again only when something under it moved.
    const many = is.length, tags = JSON.stringify([...looked]); await report()
    expect([is.length, JSON.stringify([...looked])]).toEqual([many, tags])
    marks.wrote([{ of: 'order' }]); await report()
    expect(JSON.stringify([...looked])).not.toBe(tags)
    expect(heldUp.n).toBe(before)
    await w.keep.close?.()
  }, 60_000)

  it('a save gets its turn between two people, and who left meanwhile gets nothing', async () => {
    const w = await morning(33), box = server(w), { inTurn, log } = turns(), mails: string[] = []
    let saves = 0, over = false
    const saving = (async () => { while (!over) { await inTurn(async () => { saves += 1; if (saves === 1) box.patch('person', 'lead', { left: NOW }) }, 'save'); await new Promise((done) => { setImmediate(done) }) } })()
    await reportsRound({ box, inTurn, eyesOf: now(box, w), marks: longMarks(), goes: true, looked: new Map(), add: (mail) => { mails.push(mail.to) } }, () => NOW)
    over = true; await saving
    expect(mails).toContain('olga@example.test'); expect(mails).not.toContain('lead@example.test'); expect(mails).not.toContain('gone@example.test')
    // Somebody who saves all the time is never kept back by more than what is left of one person.
    const longest = Math.max(...log.join(' ').split('save').map((part) => part.trim().split(' ').filter(Boolean).length))
    expect(saves).toBeGreaterThan(5); expect(longest).toBeLessThan(4)
    await w.keep.close?.()
  }, 60_000)

  it('a report that is stopped halfway is begun again and ticked off only at the end', async () => {
    const w = await morning(34), box = server(w), { inTurn } = turns(), once: string[] = []
    let n = 0
    const go = (stop: boolean) => reportsRound({ box, inTurn, eyesOf: now(box, w), goes: true, marks: longMarks(), looked: new Map(), add: (mail) => { if (stop && ++n === 2) throw new Error('stopped'); once.push(mail.once) } }, () => NOW)
    await expect(go(true)).rejects.toThrow('stopped')
    expect(box.one('digest', 'd1')!.last).toBeUndefined()
    await go(false)
    expect(box.one('digest', 'd1')!.last).toBeTruthy()
    expect(new Set(once).size).toBe(once.length - 1)
    await w.keep.close?.()
  }, 60_000)
})
