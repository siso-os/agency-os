// The made-up agency (`sample/agency`): it stands on its own feet in both languages, and everything a module lays in it points at something that is there.
import { expect, it, vi } from 'vitest'
import { KINDS, type Duty, type Held, type Kind } from '../workspace/src/base/model.ts'
import { dayIn, zoneOf } from '../workspace/src/calendar/times.ts'
import { fallsOn } from '../workspace/src/checks/rounds.ts'
import { lateIn, standOf } from '../workspace/src/flow/run.ts'
import { billSum } from '../workspace/src/money/sums.ts'
import { isOn } from '../workspace/src/own/block.ts'
import { countMonth, lookGroups, monthOf, sumDue } from '../workspace/src/pay/run.ts'
import { askedFrom, settledOf, shownIn } from '../workspace/src/proof/papers.ts'
import { readers, hasRead } from '../workspace/src/docs/pages.ts'
import { courseOf, monthOn, periodOf } from '../workspace/src/profit/period.ts'
import { piecesOf, statementOf } from '../workspace/src/profit/statement.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import type { World } from '../workspace/src/base/line.ts'

const worldOf = (held: Held): World => ({
  all: (of: Kind) => (held[of] ?? []) as never,
  one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never,
})

for (const lang of ['en', 'vi'] as const) it(`opens in ${lang}: one owner, a lead for each department, nobody twice, and no word of the other language's list`, () => {
  const held = agency({ lang }), people = held.person!, ids = new Set(people.map((one) => one.id))
  expect(ids.size).toBe(people.length); expect(people.filter((one) => one.access === 'owner')).toHaveLength(1)
  expect(people.filter((one) => one.boss && !ids.has(one.boss))).toEqual([])
  for (const room of held.room!) expect(room.people.filter((one) => !ids.has(one)), room.id).toEqual([])
  for (const one of held.message!) expect([ids.has(one.by), held.room!.some((room) => room.id === one.room)]).toEqual([true, true])
  for (const kind of KINDS) { const all = (held as Record<string, { id: string }[]>)[kind] ?? []; expect(new Set(all.map((one) => one.id)).size, kind).toBe(all.length) }
  const house = held.house![0]!
  expect(house.me).toBe('iris')

  // Shop pages off; agency pages on, its money among them: who owes, the cash book and the bank
  for (const id of ['marketing', 'adverts', 'till', 'goods', 'stock', 'haravan']) expect(isOn(house, id), id).toBe(false)
  for (const id of ['debts', 'cash', 'bank', 'pay', 'daily', 'flow', 'ways', 'docs', 'checks', 'outside', 'files', 'profit', 'orders']) expect(isOn(house, id), id).toBe(true)

  // Seven guides (one with open amend, at least one unread) and six non-way docs with covers
  const docs = held.doc ?? []
  const guides = docs.filter((one) => one.way !== undefined && !one.bin && !one.shelf)
  const pages = docs.filter((one) => one.way === undefined && !one.bin && !one.shelf)
  expect(guides).toHaveLength(7)
  expect(pages).toHaveLength(6)
  for (const one of pages) expect(one.cover, one.id).toBeTruthy()
  expect((held.amend ?? []).filter((one) => one.state === 'open')).toHaveLength(1)
  expect(guides.some((one) => readers(people, one).some((who) => !hasRead(one, who.id)))).toBe(true)

  // Four checklists that repeat and the one a signed client starts, two flows with four active cases (one stuck), outside open with three asked bookings, sixteen files in four folders (including Made to order)
  expect((held.list ?? []).filter((one) => !one.bin)).toHaveLength(5)
  expect((held.flow ?? []).filter((one) => !one.bin)).toHaveLength(2)
  expect((held.case ?? []).filter((one) => standOf(one).state === 'on')).toHaveLength(4)
  expect((held.case ?? []).filter((one) => standOf(one).state === 'on' && lateIn(one, Date.now()))).toHaveLength(1)
  expect(held.site?.find((one) => one.id === 'front')?.on).toBe(true)
  expect(held.site?.find((one) => one.id === 'book')?.on).toBe(true)
  expect((held.visit ?? []).filter((one) => one.state === 'asked')).toHaveLength(3)
  expect(held.folder ?? []).toHaveLength(4)
  const visibleFiles = (held.file ?? []).filter((one) => !one.bin && !one.of)
  const inFolders = visibleFiles.filter((one) => one.folder)
  expect(visibleFiles).toHaveLength(16)
  expect(inFolders).toHaveLength(16)
  for (const folder of held.folder!) expect(inFolders.filter((one) => one.folder === folder.id), folder.id).toHaveLength(4)
})

it('plans a rota somebody could work, whatever day and hour it is opened: nobody on twice, rest between two shifts, the desk always held', () => {
  const HOUR = 3_600_000; vi.useFakeTimers()
  try {
    for (let day = 0; day < 7; day++) for (const hour of [3, 11, 17, 23]) {
      const now = new Date(2026, 11, 21 + day, hour, 10).getTime(); vi.setSystemTime(now)
      const held = agency({ lang: 'en' }), duty = held.duty!.toSorted((x, z) => x.start - z.start), when = new Date(now).toString().slice(0, 21), wrong: string[] = [], last = new Map<string, Duty>()
      for (const one of duty) { const before = last.get(one.who!); if (before && one.who !== 'iris' && one.start - before.end < 10 * HOUR) wrong.push(`${before.id} then ${one.id}`); last.set(one.who!, one) }
      expect(wrong, when).toEqual([])
      expect(duty.filter((one) => one.post === 'ag-desk' && one.who !== 'iris' && one.start <= now && one.end > now).length, when).toBeGreaterThan(0)
      expect(duty.filter((one) => one.give?.taker).length, when).toBe(1)
      expect((held.shift ?? []).filter((one) => one.start > now || (one.end ?? now) > now), when).toEqual([])
    }
  } finally { vi.useRealTimers() }
})

it('keeps pay, money, day reports, cases, checklists, outside and files alive and consistent across seven days times four hours and month boundaries', () => {
  vi.useFakeTimers()
  try {
    const times: number[] = []
    for (let day = 0; day < 7; day++) for (const hour of [3, 11, 17, 23]) times.push(new Date(2026, 11, 21 + day, hour, 10).getTime())
    // The edges of a month as well: its first days, its middle and its last evening.
    times.push(
      new Date(2027, 0, 1, 3, 10).getTime(),
      new Date(2026, 11, 1, 11, 10).getTime(),
      new Date(2026, 11, 10, 11, 10).getTime(),
      new Date(2026, 11, 15, 11, 10).getTime(),
      new Date(2026, 11, 31, 17, 10).getTime(),
    )

    for (const now of times) {
      vi.setSystemTime(now)
      const held = agency({ lang: 'en' })
      const world = worldOf(held)
      const zone = zoneOf(world)
      const today = dayIn(now, zone)
      const thisMonth = monthOf(today)
      const lastMonth = monthOn(thisMonth, -1)
      const when = new Date(now).toString().slice(0, 21)

      // Nothing laid in the sample lies in the future that says it happened (including coach films)
      expect((held.shift ?? []).filter((one) => one.start > now || (one.end ?? now) > now), when).toEqual([])
      expect((held.daily ?? []).filter((one) => one.at > now), when).toEqual([])
      expect((held.round ?? []).filter((one) => one.at > now || (one.done ?? 0) > now), when).toEqual([])
      expect((held.case ?? []).filter((one) => one.made > now || one.at > now || one.trail.some((d) => d.at > now)), when).toEqual([])
      expect((held.visit ?? []).filter((one) => one.at > now), when).toEqual([])
      expect((held.file ?? []).filter((one) => one.at > now), when).toEqual([])
      expect((held.call ?? []).filter((one) => one.at > now), when).toEqual([])
      expect((held.payrun ?? []).filter((one) => one.at > now || (one.said?.at ?? 0) > now || (one.paid?.at ?? 0) > now), when).toEqual([])
      expect((held.bill ?? []).filter((one) => (one.id.startsWith('ag-deal-in-') || one.id.startsWith('ag-bill-pay-') || one.id.startsWith('ag-live-') || one.id.startsWith('ag-bill-op-')) && one.at > now), when).toEqual([])

      // Pay: all four prior full months agreed & paid, this month has hourly + monthly + outreach share + correction, and Pay agrees with Money
      const fullMonths = [-4, -3, -2, -1].map((offset) => monthOn(thisMonth, offset))
      const draftRun = (held.payrun ?? []).find((one) => one.month === thisMonth && one.state === 'draft')
      expect(draftRun?.once.length, when).toBe(1)

      const thisCount = countMonth(world, thisMonth, draftRun?.once ?? [], now)
      expect(thisCount.lines.some((one) => one.parts.some((p) => p.is === 'hours')), when).toBe(true)
      expect(thisCount.lines.some((one) => one.parts.some((p) => p.is === 'month')), when).toBe(true)
      expect(thisCount.lines.some((one) => one.parts.some((p) => p.is === 'share')), when).toBe(true)

      // Running-clock looks belong only to hourly staff, and grouped looks put weeks before clocks
      const hourlyIds = new Set((held.terms ?? []).filter((one) => one.is === 'hour').map((one) => one.who))
      for (const look of thisCount.looks) if (look.is === 'clock') expect(hourlyIds.has(look.who), `${when} ${look.who}`).toBe(true)
      const groups = lookGroups(thisCount.looks)
      const firstClockIdx = groups.findIndex((one) => one.is === 'clock')
      const lastWeekIdx = groups.findLastIndex((one) => one.is === 'week')
      if (firstClockIdx >= 0 && lastWeekIdx >= 0) expect(lastWeekIdx, when).toBeLessThan(firstClockIdx)

      // Exact Pay == Money equality for every covered prior full month and this month
      for (const month of fullMonths) {
        const run = (held.payrun ?? []).find((one) => one.month === month && one.state === 'yes')
        expect(run?.paid, `${when} ${month}`).toBeTruthy()
        const bill = (held.bill ?? []).find((one) => one.id === `ag-bill-pay-${month}`)
        expect(billSum(bill!).all, `${when} ${month}`).toBe(sumDue(run!.lines))
      }
      const thisPayBill = (held.bill ?? []).find((one) => one.id === `ag-bill-pay-${thisMonth}`)
      const advBill = (held.bill ?? []).find((one) => one.id === 'ag-bill-pay-adv')
      expect(billSum(thisPayBill!).all, when).toBe(sumDue(thisCount.lines))
      const totalEarnedThisMonth = thisCount.lines.reduce((n, one) => n + one.sum, 0)
      expect(billSum(thisPayBill!).all + (advBill ? billSum(advBill).all : 0), when).toBe(totalEarnedThisMonth)

      // Profit: every full month covered ends at 8-15% profit, and the dashed/solid cumulative lines on #/profit never dip below zero
      const { pieces } = piecesOf(world, undefined, undefined, undefined, today)
      for (const month of fullMonths) {
        const span = periodOf(month)!
        const prev = periodOf(monthOn(month, -1))!
        const stmt = statementOf(pieces, span, prev, periodOf(monthOn(month, -12))!)
        const margin = stmt.now.net > 0 ? stmt.now.profit / stmt.now.net : -1
        expect(margin, `${when} ${month} margin`).toBeGreaterThanOrEqual(0.08)
        expect(margin, `${when} ${month} margin`).toBeLessThanOrEqual(0.15)
        for (const pt of courseOf(pieces, span, prev, today)) {
          if (pt.now !== undefined) expect(pt.now, `${when} ${month} ${pt.at} now`).toBeGreaterThanOrEqual(0)
          expect(pt.before, `${when} ${month} ${pt.at} before`).toBeGreaterThanOrEqual(0)
        }
      }
      for (const pt of courseOf(pieces, periodOf(thisMonth)!, periodOf(lastMonth)!, today)) {
        if (pt.now !== undefined) expect(pt.now, `${when} ${thisMonth} ${pt.at} now`).toBeGreaterThanOrEqual(0)
        expect(pt.before, `${when} ${thisMonth} ${pt.at} dashed`).toBeGreaterThanOrEqual(0)
      }

      // On Dec 21-27 (mid/late month), Sami has an unagreed week and Lucas has a weekly advance
      if (Number(today.slice(8, 10)) >= 15) {
        expect(thisCount.looks.some((one) => one.is === 'week' && one.who === 'sami'), when).toBe(true)
        expect((held.week ?? []).some((one) => one.who === 'lucas' && one.payments?.some((p) => p.kind === 'advance')), when).toBe(true)
        expect(advBill, when).toBeTruthy()
      }

      // Day reports: unique words across the two weeks, varied lead hours, distinct signals per lead, weekday today missing 2 of 6 leads
      const dailies = held.daily ?? []
      expect(dailies.length, when).toBeGreaterThan(30)
      const goods = dailies.map((one) => one.good ?? '')
      expect(new Set(goods).size, when).toBe(goods.length)
      const wd = new Date(now).getDay()
      const hour = new Date(now).getHours()
      if (wd >= 1 && wd <= 5) {
        const todayDailies = dailies.filter((one) => one.day === today)
        expect(todayDailies, when).toHaveLength(4)
        // Each lead shows its own non-minute signals (calls / completed tasks)
        expect(todayDailies.filter((one) => one.saw.some((s) => s.is === 'calls' || s.is === 'rows')).length, when).toBe(4)
        // Once the workday is under way, the four sent leads have varied logged hours (not identical)
        if (hour >= 11) {
          const mins = todayDailies.map((one) => one.saw.find((s) => s.is === 'minutes')?.n ?? 0)
          expect(new Set(mins).size, `${when} today minutes ${mins.join(',')}`).toBeGreaterThanOrEqual(3)
        }
      }
      // Latest completed weekday before today (when the full lead team worked) has varied lead hours across leads
      const byDay = new Map<string, number[]>()
      for (const one of dailies) {
        if (one.day >= today) continue
        const mins = one.saw.find((s) => s.is === 'minutes')?.n ?? 0
        if (mins > 0) {
          const list = byDay.get(one.day) ?? []
          list.push(mins)
          byDay.set(one.day, list)
        }
      }
      const prevFullDay = [...byDay.entries()].filter(([, list]) => list.length >= 4).sort(([a], [z]) => (a < z ? -1 : 1)).at(-1)
      expect(prevFullDay, when).toBeTruthy()
      if (prevFullDay) {
        expect(new Set(prevFullDay[1]).size, `${when} ${prevFullDay[0]} minutes ${prevFullDay[1].join(',')}`).toBeGreaterThanOrEqual(4)
      }

      // Checklists: the four that repeat come round today, the one a signed client starts waits for it, and at least three are partially ticked (in progress)
      const lists = held.list ?? []
      expect(lists.filter((one) => one.repeat.every === 'never').map((one) => one.id), when).toEqual(['onboarding'])
      for (const list of lists) expect(fallsOn(list, today), `${when} ${list.id}`).toBe(list.id !== 'onboarding')
      const todayRounds = (held.round ?? []).filter((one) => one.day === today)
      expect(todayRounds, when).toHaveLength(4)
      expect(todayRounds.filter((one) => !one.done && Object.keys(one.answers).length > 0).length, when).toBeGreaterThanOrEqual(3)

      // Money papers: almost all paid bills carry a paper, leaving only 1-3 small bills without one (under £2,500 total). What the bank took for itself stands on its statement and needs none
      const fromPaper = askedFrom(world, today), shown = shownIn(world, today)
      const missingPapers = (held.bill ?? []).flatMap((one) => {
        if (one.state !== 'paid' || (one.paid ?? today) < fromPaper) return []
        const st = settledOf(world, one, shown)
        return st.missing ? [{ id: one.id, cents: st.cents }] : []
      })
      expect(missingPapers.length, `${when} missing papers`).toBeGreaterThanOrEqual(1)
      expect(missingPapers.length, `${when} missing papers`).toBeLessThanOrEqual(3)
      expect(missingPapers.reduce((n, one) => n + one.cents, 0), `${when} missing paper sum`).toBeLessThan(250_000)

      // Cases: 4 active, 1 late
      const active = (held.case ?? []).filter((one) => standOf(one).state === 'on')
      expect(active, when).toHaveLength(4)
      expect(active.filter((one) => lateIn(one, now)), when).toHaveLength(1)
    }

    // VND currency also holds 8-15% full-month profit with non-negative cumulative course
    const vndNow = new Date(2026, 11, 25, 14, 10).getTime()
    vi.setSystemTime(vndNow)
    const vndHeld = agency({ lang: 'vi', currency: 'VND' })
    const vndWorld = worldOf(vndHeld)
    const vndToday = dayIn(vndNow, zoneOf(vndWorld))
    const vndThis = monthOf(vndToday)
    const { pieces: vndPieces } = piecesOf(vndWorld, undefined, undefined, undefined, vndToday)
    for (const offset of [-4, -3, -2, -1]) {
      const m = monthOn(vndThis, offset)
      const stmt = statementOf(vndPieces, periodOf(m)!, periodOf(monthOn(m, -1))!, periodOf(monthOn(m, -12))!)
      const margin = stmt.now.net > 0 ? stmt.now.profit / stmt.now.net : -1
      expect(margin, `VND ${m}`).toBeGreaterThanOrEqual(0.08)
      expect(margin, `VND ${m}`).toBeLessThanOrEqual(0.15)
    }
    for (const pt of courseOf(vndPieces, periodOf(vndThis)!, periodOf(monthOn(vndThis, -1))!, vndToday)) {
      if (pt.now !== undefined) expect(pt.now, `VND ${pt.at} now`).toBeGreaterThanOrEqual(0)
      expect(pt.before, `VND ${pt.at} dashed`).toBeGreaterThanOrEqual(0)
    }
  } finally { vi.useRealTimers() }
})
