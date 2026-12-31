// origin: siso build. The made-up home shop has life on every page: everybody has something to do, somebody is in, and all of it points at what is there.
import { beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Start } from '../workspace/src/base/model.ts'
import { mentionsOf, textOf } from '../workspace/src/docs/write.ts'
import { answerTo } from '../workspace/src/numbers/facts.ts'
import { standingOf } from '../workspace/src/numbers/goals.ts'
import { shown } from '../workspace/src/sample/shop/goods.ts'
import { live, roundsNow, stateOf } from '../workspace/src/checks/rounds.ts'
import { heapsOf, workOf } from '../workspace/src/mine/work.ts'
import { waitsGive } from '../workspace/src/rota/word.ts'
import { shop, shopYear, type ShopAsked } from '../workspace/src/sample/shop/open.ts'
import { dayOf, midnight, type Year } from '../workspace/src/sample/shop/year.ts'
import { itemsOf } from '../workspace/src/stock/shelf.ts'
import { minutesOf, mondayOf } from '../workspace/src/time/hours.ts'

const DAYS: [string, ShopAsked][] = [['a weekday afternoon, dollars', { now: new Date(2026, 5, 16, 15, 20).getTime() }], ['a Sunday, đồng', { now: new Date(2027, 1, 14, 11).getTime(), house: { currency: 'VND', lang: 'vi' } }], ['before opening on the first, pounds', { now: new Date(2026, 11, 1, 6, 30).getTime(), house: { currency: 'GBP' }, seed: 12 }]]
const same = (all: string[]) => all.filter((one, n) => all.indexOf(one) !== n)

describe.each(DAYS)('the people of the shop on %s', (_, asked) => {
  const now = asked.now!
  let box: Box, start: Start, year: Year
  beforeAll(async () => { ({ year } = await shopYear(asked)); start = await shop(asked); box = new Box(memorySource(), start) })
  // Whoever has left, and whoever starts next week, has nothing on their list yet.
  const people = () => start.person!.filter((one) => !one.agent && !one.left && !(one.since && one.since > dayOf(now)))

  it('tells of a shift that waits for a yes only whoever has that yes', () => {
    const told = start.notice!.filter((one) => one.on?.of === 'duty'); expect(told.length).toBeGreaterThan(0)
    for (const one of told) { const duty = box.one('duty', one.on!.id)!; expect(duty.give?.taker).toBe(one.by); expect(waitsGive(box, duty)).toContain(one.to) }
  })
  it('gives each of them four to seven things to do: some late, some today, some after that', () => {
    for (const one of people()) {
      const work = workOf(box, one.id, now).filter((each) => each.of === 'row'), heaps = heapsOf(work, dayOf(now)), has = (heap: 'late' | 'today' | 'week' | 'later') => heaps.get(heap)!.length
      expect([one.id, work.length >= 4 && work.length <= 7, has('late') > 0, has('today') > 0, has('week') + has('later') > 0]).toEqual([one.id, true, true, true, true])
      expect(same(work.map((each) => each.title))).toEqual([])
    }
    const tasks = start.row!.filter((one) => one.table === 'tasks'), names = tasks.map((one) => String(one.values.name)).join('\n'); expect(names).not.toMatch(/undefined|NaN|\[object/)
    // Whoever is asked whether to keep a thing can be sure that nobody has bought it.
    const idle = tasks.find((one) => /three months|Ba tháng/.test(String(one.values.name))); if (idle) { const [thing] = mentionsOf(idle.body!); expect(start.order!.some((one) => one.at > midnight(now, -90) && one.state !== 'draft' && one.lines.some((line) => `row:${line.stock}` === thing))).toBe(false) }
    for (const one of tasks) for (const to of mentionsOf(one.body ?? [])) expect(box.one('row', to.slice(4))).toBeTruthy()
    for (const [number] of names.matchAll(/\bP\d{6}\b/g)) expect(start.buy!.some((one) => one.number === number) || year.purchases.some((one) => one.number === number)).toBe(true)
  })
  it('puts somebody on every shift but one, and nobody on two at once', () => {
    const open = start.duty!.filter((one) => !one.who); expect(open).toHaveLength(1); expect(open[0]!.start).toBeGreaterThan(now); expect(start.duty!.filter((one) => one.give)).toHaveLength(1)
    expect(same(start.duty!.map((one) => one.id))).toEqual([])
    for (const one of start.duty!) { expect(one.end).toBeGreaterThan(one.start); expect(box.one('post', one.post)).toBeTruthy(); expect(one.at).toBeLessThanOrEqual(now); if (one.who) { expect(box.one('post', one.post)!.who).toContain(one.who); expect(start.duty!.filter((other) => other !== one && other.who === one.who && other.start < one.end && other.end > one.start)).toEqual([]) } }
    for (const off of start.leave!.filter((one) => one.state === 'yes')) expect(start.duty!.filter((one) => one.who === off.who && dayOf(one.start) >= off.from && dayOf(one.start) <= off.until)).toEqual([])
  })
  it('keeps hours that hold what they sold, packed and handed over', () => {
    const from = midnight(mondayOf(now), -21), running = start.shift!.filter((one) => one.end === undefined); expect(running.length).toBeGreaterThan(0)
    for (const one of start.shift!) { expect(one.start).toBeLessThan(now); if (one.end !== undefined) { expect(one.end).toBeGreaterThan(one.start); expect(one.end).toBeLessThanOrEqual(now) } expect(!one.on || !!box.one('row', one.on)).toBe(true); expect([one.id, start.shift!.filter((other) => other !== one && other.who === one.who && other.start < (one.end ?? now) && (other.end ?? now) > one.start).map((other) => other.id)]).toEqual([one.id, []]) }
    const crew = new Set(['lena', 'tomas', 'ayla', 'duc', 'finn', 'rosa', 'mai', 'kofi'])
    for (const order of year.held.order) for (const step of order.steps) if (step.at >= from && crew.has(step.by) && (step.to === 'ready' || step.to === 'over')) expect([order.number, step.to, step.by, start.shift!.some((one) => one.who === step.by && one.start <= step.at && (one.end ?? now) >= step.at)]).toEqual([order.number, step.to, step.by, true])
    const last = dayOf(midnight(mondayOf(now), -7)); for (const week of start.week!.filter((one) => one.id !== `tomas ${last}`)) { const from = new Date(`${week.monday}T00:00`).getTime(); expect(week.minutes).toBe(minutesOf(start.shift!.filter((one) => one.who === week.who), from, midnight(from, 7), now)) }
    expect(start.week!.filter((one) => one.monday === last).every((one) => one.minutes > 20 * 60 && one.minutes < 60 * 60)).toBe(true); expect(start.leave!.filter((one) => one.state === 'asked')).toHaveLength(1)
  })
  it('has lists in use: ticked today or last time, one left undone, and the drawer they counted', () => {
    expect(live(box).length).toBeGreaterThan(5); const yesterday = dayOf(midnight(now, -1)), names = new Set(people().map((one) => one.id))
    for (const one of start.round!) { expect(one.at).toBeLessThanOrEqual(now); if (one.done) { expect(one.done).toBeLessThanOrEqual(now); expect(names.has(one.by!)).toBe(true) } for (const [step, answer] of Object.entries(one.answers)) { expect(one.steps.some((each) => each.id === step)).toBe(true); expect(answer.at).toBeLessThanOrEqual(now) } }
    for (const one of start.round!.filter((each) => each.list.startsWith('l-close') && each.done)) {
      const till = box.one('house', 'house')!.till!.names![one.list.endsWith('2') ? 1 : 0]!, drawer = start.drawer!.find((each) => each.till === till && dayOf(each.at) === one.day); if (!drawer?.closed) continue
      expect([one.id, one.answers.s1!.value, one.by]).toEqual([one.id, shown(drawer.closed.count, box.one('house', 'house')!.currency), drawer.by]); expect(start.shift!.some((each) => each.who === one.by && dayOf(each.start) === one.day)).toBe(true)
    }
    expect(start.round!.filter((one) => stateOf(one, now) === 'missed')).toEqual([]); if (new Date(now).getDay() > 1) expect(start.round!.filter((one) => one.day === yesterday).length).toBeGreaterThan(0)
    if (new Date(now).getDay() % 6 && new Date(now).getHours() > 9) expect(roundsNow(box, now).some(({ round }) => !!round.done)).toBe(true)
  })
  it('has rules that ran, and agents that stay inside what they may spend', () => {
    // The shop's own six, and the Monday drum its owner hired on a Friday (deck/demo.ts).
    expect(start.rule!.filter((one) => one.on)).toHaveLength(7); expect(start.rule!.filter((one) => one.on && one.id.startsWith('deck-'))).toHaveLength(1)
    for (const rule of start.rule!) { const ran = start.ran!.filter((one) => one.rule === rule.id); expect([rule.id, ran.length > 0]).toEqual([rule.id, rule.on]); expect(ran.every((one) => one.at <= now && (!one.on || !!box.one(one.on.of, one.on.id)))).toBe(true); expect(same(ran.map((one) => one.id))).toEqual([]) }
    const month = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1).getTime()
    for (const agent of start.person!.filter((one) => one.agent)) { const own = start.job!.filter((one) => one.agent === agent.id), cost = own.filter((one) => one.at >= month).reduce((n, one) => n + one.cost, 0); expect([agent.id, own.length > 0, cost < agent.budget!]).toEqual([agent.id, true, true]) }
    const buy = start.job!.find((one) => one.id === 'j-low')!; expect(buy.lines[1]!.words).toMatch(new RegExp(`^${itemsOf(box, box.one('table', 'products')!, undefined, dayOf(now)).filter((one) => one.order).length} `))
    for (const job of start.job!) { expect(job.at).toBeLessThanOrEqual(now); expect(job.lines.every((line) => line.at <= now && !/undefined|NaN/.test(line.words))).toBe(true); if (job.on) expect(box.one(job.on.of, job.on.id)).toBeTruthy() }
  })
  it('keeps files that are what they say, and pages that lead somewhere', () => {
    expect(start.folder).toHaveLength(3); expect(start.file!.length).toBeGreaterThanOrEqual(8)
    for (const file of start.file!) { expect(!file.folder || !!box.one('folder', file.folder)).toBe(true); expect(file.at).toBeLessThanOrEqual(now); const text = decodeURIComponent(file.url!.slice(file.url!.indexOf(',') + 1)); expect([file.name, new TextEncoder().encode(text).length]).toEqual([file.name, file.size]); expect(text).not.toMatch(/undefined|NaN/); if (file.type === 'application/pdf') expect(text.slice(Number(/startxref\n(\d+)/.exec(text)![1]), 9999)).toMatch(/^xref/) }
    expect(start.doc!.length).toBeGreaterThanOrEqual(6)
    for (const doc of start.doc!) { expect(doc.cover ?? '').not.toBe('harbour'); expect(textOf(doc.body)).not.toMatch(/undefined|NaN/); for (const to of mentionsOf(doc.body)) { const [of, id] = to.split(':') as ['person' | 'row' | 'doc', string]; expect([to, !!box.one(of, id)]).toEqual([to, true]) } }
    expect(start.board).toHaveLength(2); expect(start.board!.every((one) => Object.keys(one.drawn).length > 10)).toBe(true)
    for (const { what } of start.part!) { if ('table' in what) expect(box.one('table', what.table)).toBeTruthy(); if (what.is === 'round') expect(box.one('list', what.list)).toBeTruthy(); if (what.is === 'talk') expect(box.one('room', what.room)).toBeTruthy(); if (what.is === 'number') expect(answerTo(box, what.ask, now)).toBeTruthy() }
    for (const one of start.thanks!) { expect(one.at).toBeLessThanOrEqual(now); expect([one.by, ...one.to, ...Object.keys(one.glad ?? {})].every((who) => !!box.one('person', who))).toBe(true); expect(one.glad?.[one.by] || one.to.includes(one.by)).toBeFalsy() }
  })
  it('has numbers that say something: messages over the weeks, customers by kind, and what each kind may wait with paying', () => {
    for (const card of start.card!) expect([card.id, (answerTo(box, card.ask, now)?.facts.length ?? 0) > 0]).toEqual([card.id, true])
    const ask = (figure: string) => start.card!.find((one) => one.ask.figure === figure)!.ask, wrote = answerTo(box, ask('wrote'), now)!; expect(wrote.dots.filter((one) => one.value).length).toBeGreaterThan(7)
    const wait = answerTo(box, ask('days'), now)!; expect(wait.dots).toHaveLength(3); for (const one of wait.dots) { expect(one.value).toBeGreaterThanOrEqual(14); expect(one.value).toBeLessThanOrEqual(45) }
    for (const goal of start.goal!) expect(standingOf(box, goal, now)).toBeTruthy(); expect(standingOf(box, start.goal![0]!, now)!.value).toBeLessThan(start.goal![0]!.to)
    for (const one of start.turn!) expect(box.one('thread', one.thread)).toBeTruthy(); expect(start.turn!.every((one) => one.at <= now)).toBe(true)
  })
})
