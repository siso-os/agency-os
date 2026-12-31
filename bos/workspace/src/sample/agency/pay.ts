// origin: siso build. Pay terms, outreach shares, weekly live-platform takings, brand jobs, operating bills, historical shifts, weeks, two paid prior months, this month so far (with one advance, one correction, and one unagreed week), and matching Money bills.
import { minorDigits } from '@siso-blocks/bos'
import type { Bill, Held, Kept, Kind, PaperAt, PayOnce, PayRun, Share, Shift, Terms, Wage, Week, WeekPayment } from '../../base/model.ts'
import { dayAfter, dayIn, fromWall, wallOf, zoneOf } from '../../calendar/times.ts'
import { countMonth, lastDay, monthOf, sumDue, sundayOf } from '../../pay/run.ts'
import { counter, idOfWeek } from '../../pay/week.ts'
import type { World } from '../../base/line.ts'
import { earnedOf, sumUp, within } from '../../profit/earned.ts'
import { monthOn } from '../../profit/period.ts'
import { mondayOn } from '../../rota/plan.ts'
import { billSum, minor } from '../../money/sums.ts'
import type { Agency } from './open.ts'

const MINUTE = 60_000, HOUR = 60 * MINUTE
type DeskLine = [who: string, cents: number, vnd: number, from: number, until: number, offDays: number[]]

/** Booking desk paid by the hour, matching rota.ts slots. */
const HOURLY: DeskLine[] = [
  ['tariq', 2250, 72_000, 22, 30, [2, 3]],
  ['mina', 1850, 58_000, 6, 14, [6, 7]],
  ['lucas', 1900, 60_000, 16, 24, [1, 2]],
  ['petra', 1900, 60_000, 16, 24, [3, 4]],
  ['sami', 1750, 55_000, 22, 30, [4, 5]],
]

/** Producers, leads, office, content, talent care, and outreach base pay by the month. */
const MONTHLY: [who: string, cents: number, vnd: number][] = [
  ['iris', 580_000, 42_000_000],
  ['bruno', 440_000, 32_000_000],
  ['yara', 390_000, 28_000_000],
  ['mateo', 460_000, 34_000_000],
  ['june', 380_000, 27_500_000],
  ['kofi', 380_000, 27_500_000],
  ['elsa', 340_000, 24_500_000],
  ['dara', 400_000, 29_000_000],
  ['viktor', 320_000, 23_000_000],
  ['nils', 290_000, 21_000_000],
  ['amina', 290_000, 21_000_000],
  ['rosa', 420_000, 30_500_000],
  ['clara', 440_000, 32_000_000],
  ['hugo', 340_000, 24_500_000],
  ['leila', 320_000, 23_000_000],
  ['oscar', 410_000, 29_500_000],
  ['grace', 330_000, 24_000_000],
]

/** Weekly payout days for Brightcast Live takings so income arrives steadily from day one. */
const PLATFORM_DAYS = [1, 8, 15, 22, 28] as const
const PLATFORM_WEIGHTS = [0.195, 0.205, 0.195, 0.21, 0.195] as const

const worldOf = (held: Held): World => {
  const maps = new Map<Kind, Map<string, unknown>>()
  return {
    all: (of: Kind) => (held[of] ?? []) as never,
    one: (of: Kind, id: string | null | undefined) => {
      let map = maps.get(of)
      if (!map) {
        map = new Map((held[of] ?? []).map((one) => [one.id, one]))
        maps.set(of, map)
      }
      return map.get(id ?? '') as never
    },
  }
}

export function payOf({ at, now, t, house, currency, people, held }: Agency): Held {
  const small = minorDigits(currency) === 0
  const money = (cents: number, vnd: number) => (small ? vnd : cents)
  const zone = zoneOf({ one: () => house } as never) || 'UTC'
  const today = dayIn(now, zone)
  const thisMonth = monthOf(today)
  const fullMonths = [-4, -3, -2, -1].map((offset) => monthOn(thisMonth, offset))
  const firstFull = fullMonths[0]!
  const lastMonth = fullMonths.at(-1)!
  const thisMonday = mondayOn(today)
  const lastMonday = dayAfter(thisMonday, -7)
  const from = `${monthOn(firstFull, -4)}-01`
  const setAt = Math.min(now - MINUTE, at(-240, 9))
  const byName = new Map(people.map((one) => [one.id, one]))
  const moment = (day: string, hour: number, minute = 0) => fromWall(wallOf(day) + hour * HOUR + minute * MINUTE, zone)

  // 1. Pay terms and hourly wages
  const terms: Terms[] = [
    ...HOURLY.map(([who, cents, vnd]): Terms => ({
      id: `ag-tm-${who}`,
      who,
      from,
      is: 'hour',
      cents: money(cents, vnd),
      ...(who === 'tariq' ? { over: { after: 40, bps: 15_000 } } : { pause: { over: 360, takes: 30 } }),
      by: 'iris',
      at: setAt,
    })),
    ...MONTHLY.map(([who, cents, vnd]): Terms => ({
      id: `ag-tm-${who}`,
      who,
      from,
      is: 'month',
      cents: money(cents, vnd),
      ...(who === 'elsa'
        ? { always: [{ id: 'ag-gear-phone', words: t('Equipment phone', 'Phụ cấp điện thoại thiết bị'), cents: money(3_000, 450_000) }] }
        : {}),
      by: 'iris',
      at: setAt,
    })),
  ]

  const wage: Wage[] = HOURLY.map(([who, cents, vnd]): Wage => ({
    id: who,
    cents: money(cents, vnd),
    by: 'iris',
    at: setAt,
  }))

  // 2. Outreach shares of what they brought in
  const share: Share[] = [
    { id: 'ag-sh-viktor', from, who: 'viktor', bps: 600, steps: [{ over: money(400_000, 120_000_000), bps: 800 }], by: 'iris', at: setAt },
    { id: 'ag-sh-dara', from, who: 'dara', bps: 500, by: 'iris', at: setAt },
    { id: 'ag-sh-amina', from, who: 'amina', bps: 500, by: 'iris', at: setAt },
    { id: 'ag-sh-nils', from, who: 'nils', bps: 500, by: 'iris', at: setAt },
  ]

  // 3. Paid incoming brand jobs brought in by Outreach across beforeMonth, lastMonth, and thisMonth so far
  const dayInMonth = (month: string, target: number, cap: string) => {
    const max = Number(lastDay(month).slice(8, 10))
    const picked = `${month}-${String(Math.max(1, Math.min(max, target))).padStart(2, '0')}`
    return picked > cap ? cap : picked
  }
  const outreachBill = (
    id: string,
    num: string,
    by: string,
    who: string,
    words: string,
    cents: number,
    vnd: number,
    sent: string,
    paid: string,
  ): Bill => ({
    id,
    way: 'in',
    number: num,
    who,
    lines: [{ id: `${id}-l1`, words, count: 1, price: money(cents, vnd) }],
    tax: '0',
    currency,
    sent,
    due: dayAfter(sent, 14),
    state: 'paid',
    paid,
    by,
    at: Math.min(now - MINUTE, moment(paid, 11, 15)),
  })

  const outreachBills: Bill[] = []
  const monthScale = [0.92, 0.96, 1.0, 1.04] as const
  const brandTemplates: [numBase: number, by: string, who: string, en: string, vi: string, cents: number, vnd: number, dayNum: number][] = [
    [1, 'viktor', 'Solstice Audio', 'Live showcase sponsorship fee', 'Phí tài trợ đêm diễn trực tiếp', 880_000, 62_000_000, 4],
    [2, 'dara', 'Lisbon Live', 'Stage showcase host package', 'Gói người dẫn sân khấu trực tiếp', 640_000, 46_000_000, 10],
    [3, 'amina', 'Monsoon Stage', 'Roster artist brand placement', 'Phí hợp tác nghệ sĩ nhãn hàng', 450_000, 32_000_000, 16],
    [4, 'nils', 'Harbor Film', 'Studio voice casting fee', 'Phí tuyển giọng thu âm', 380_000, 27_000_000, 22],
  ]
  fullMonths.forEach((month, idx) => {
    const cap = lastDay(month), scale = monthScale[idx] ?? 1, series = 100 + idx * 50
    for (const [offset, by, who, en, vi, cents, vnd, dayNum] of brandTemplates) {
      const sent = dayInMonth(month, dayNum, cap)
      const paid = dayInMonth(month, dayNum + 2, cap)
      outreachBills.push(
        outreachBill(
          `ag-deal-in-m${idx + 1}-${offset}`,
          `AG-${series + offset}`,
          by,
          who,
          t(en, vi),
          Math.round((cents * scale) / 1000) * 1000,
          Math.round((vnd * scale) / 100_000) * 100_000,
          sent,
          paid,
        ),
      )
    }
  })
  // This month so far: Viktor's deal lands on day 1 so shares exist on every day of the month; the rest land as the month unfolds.
  const currentDeals: [string, string, string, string, string, string, number, number, number][] = [
    ['ag-deal-in-c1', 'AG-305', 'viktor', 'Sol Room', 'Evening live series booking', 'Đặt lịch chuỗi đêm diễn trực tiếp', 880_000, 62_000_000, 1],
    ['ag-deal-in-c2', 'AG-306', 'dara', 'Lumiere Events', 'Showcase host placement', 'Phí cung cấp người dẫn chương trình', 640_000, 46_000_000, 6],
    ['ag-deal-in-c3', 'AG-307', 'amina', 'Berlin Room', 'Acoustic night artist booking', 'Đặt nghệ sĩ đêm nhạc acoustic', 450_000, 32_000_000, 12],
    ['ag-deal-in-c4', 'AG-308', 'nils', 'Nordic Cast', 'Studio voice talent booking', 'Đặt nghệ sĩ lồng tiếng phòng thu', 380_000, 27_000_000, 17],
  ]
  for (const [id, num, by, who, en, vi, cents, vnd, dayNum] of currentDeals) {
    const sent = `${thisMonth}-${String(dayNum).padStart(2, '0')}`
    if (sent > today) continue
    const paid = dayNum === 1 ? sent : dayInMonth(thisMonth, dayNum + 1, today)
    outreachBills.push(outreachBill(id, num, by, who, t(en, vi), cents, vnd, sent, paid))
  }

  // 4. Studio operating bills (rent, power & fibre, studio software) across every month covered
  const opBills: Bill[] = []
  const opItems: [slug: string, dayNum: number, who: string, en: string, vi: string, heapEn: string, heapVi: string, cents: number, vnd: number][] = [
    ['rent', 5, 'Lantern Yard Properties', 'Studio 1 and 2 monthly rent', 'Tiền thuê Phòng quay 1 và 2', 'Rent', 'Tiền thuê', 420_000, 30_000_000],
    ['power', 10, 'Thames Energy & Fibre', 'Studio power and fibre line', 'Điện và đường truyền phòng quay', 'Power and water', 'Điện nước', 85_000, 6_000_000],
    ['soft', 12, 'Broadcast Desk Tools', 'Live stream and editing tools', 'Phần mềm phát trực tiếp và dựng phim', 'Software', 'Phần mềm', 65_000, 4_500_000],
  ]
  for (const month of [...fullMonths, thisMonth]) {
    for (const [slug, dayNum, who, en, vi, heapEn, heapVi, cents, vnd] of opItems) {
      const day = `${month}-${String(dayNum).padStart(2, '0')}`
      if (day > today) continue
      opBills.push({
        id: `ag-bill-op-${slug}-${month}`,
        way: 'out',
        number: `OP-${month.replace('-', '')}-${slug.toUpperCase()}`,
        who,
        heap: t(heapEn, heapVi),
        lines: [{ id: 'l1', words: t(en, vi), count: 1, price: money(cents, vnd) }],
        tax: '0',
        currency,
        sent: day,
        due: day,
        state: 'paid',
        paid: day,
        by: 'bruno',
        at: Math.min(now - MINUTE, moment(day, 10, 0)),
      })
    }
  }

  // 5. Historical chat-desk shifts prior to rota.ts's clocked window (from 1st of firstFull to day before lastMonday)
  const existingShifts = held.shift ?? []
  const clocked = new Set(existingShifts.map((one) => `${one.who} ${dayIn(one.start, zone)}`))
  const earliestRota = new Map<string, number>()
  for (const one of existingShifts) {
    const prev = earliestRota.get(one.who)
    if (prev === undefined || one.start < prev) earliestRota.set(one.who, one.start)
  }
  const historyEnd = dayAfter(lastMonday, -1)
  const extraShifts: Shift[] = []
  for (const [who, , , fromHour, untilHour, offDays] of HOURLY) {
    const person = byName.get(who)
    const since = person?.since?.slice(0, 10) ?? '0000-01-01'
    const rotaFloor = earliestRota.get(who) ?? Infinity
    for (let day = `${firstFull}-01`; day <= historyEnd; day = dayAfter(day, 1)) {
      if (day < since || clocked.has(`${who} ${day}`)) continue
      const wd = new Date(wallOf(day)).getUTCDay() || 7
      if (offDays.includes(wd)) continue
      const jitter = ((who.charCodeAt(0) * 13 + Number(day.slice(8, 10)) * 7) % 9) - 4
      const start = moment(day, fromHour, jitter)
      const end = moment(day, untilHour, jitter + 2)
      if (end > now - MINUTE || end + 10 * HOUR > rotaFloor) continue
      extraShifts.push({ id: `ag-hist-${who}-${day}`, who, start, end, rest: 30 })
    }
  }

  const allShifts = [...existingShifts, ...extraShifts]
  const preBills = [...(held.bill ?? []), ...outreachBills, ...opBills]

  // 6. Recompute every completed week with the real pay engine
  const baseHeld: Held = {
    ...held,
    terms,
    share,
    wage,
    shift: allShifts,
    bill: preBills,
    week: [],
    payrun: [],
  }
  const count = counter(worldOf(baseHeld), now)
  const pairs = new Map<string, { who: string; monday: string }>()
  for (const one of allShifts) {
    if (one.end === undefined) continue
    const mon = mondayOn(dayIn(one.start, zone))
    if (mon <= lastMonday) pairs.set(idOfWeek(one.who, mon), { who: one.who, monday: mon })
  }
  for (const one of held.week ?? []) {
    if (one.monday <= lastMonday) pairs.set(one.id, { who: one.who, monday: one.monday })
  }

  // Pick one hourly person whose completed week in this month still waits for a yes (Sami).
  const pendingCandidates = [...pairs.values()]
    .filter((one) => one.who === 'sami' && sundayOf(one) >= `${thisMonth}-01`)
    .sort((a, z) => (a.monday < z.monday ? 1 : -1))
  const pendingId = pendingCandidates[0] ? idOfWeek(pendingCandidates[0].who, pendingCandidates[0].monday) : ''

  const weeks: Week[] = [...pairs.values()]
    .sort((a, z) => (a.monday < z.monday ? -1 : a.monday > z.monday ? 1 : a.who < z.who ? -1 : 1))
    .map(({ who, monday }): Week => {
      const id = idOfWeek(who, monday)
      const counted = count(who, monday)
      const boss = byName.get(who)?.boss ?? 'iris'
      const agreedAt = Math.min(now - MINUTE, moment(dayAfter(monday, 7), 10, 15))
      if (id === pendingId) {
        return {
          id,
          who,
          monday,
          state: 'sent',
          ...counted,
          at: Math.min(now - MINUTE, moment(dayAfter(monday, 7), 8, 30)),
        }
      }
      return {
        id,
        who,
        monday,
        state: 'yes',
        ...counted,
        by: boss,
        at: agreedAt,
        saw: { minutes: counted.minutes, ...(counted.pay ? { cents: counted.pay.sum } : {}) },
      }
    })

  // One advance against Lucas's latest agreed week that has pay in thisMonth
  let advanceBill: Bill | undefined
  const lucasWeek = [...weeks]
    .reverse()
    .find((one) => one.who === 'lucas' && one.state === 'yes' && (one.pay?.months[thisMonth] ?? 0) > 0)
  if (lucasWeek) {
    const openSum = lucasWeek.pay!.months[thisMonth]!
    const targetAdv = money(20_000, 6_000_000)
    const step = small ? 100_000 : 500
    const raw = Math.min(targetAdv, Math.floor(openSum / 2))
    const advCents = Math.max(step, Math.floor(raw / step) * step)
    if (advCents > 0 && advCents <= openSum) {
      const sun = sundayOf(lucasWeek)
      const afterSun = dayAfter(sun, 1)
      const advDay = afterSun <= today ? afterSun : today
      const advAt = Math.min(now - MINUTE, moment(advDay, 14, 0))
      const advLine: WeekPayment = {
        id: 'ag-wk-adv-lucas',
        kind: 'advance',
        cents: advCents,
        on: advDay,
        by: 'bruno',
        at: advAt,
        of: { [thisMonth]: advCents },
        note: t('Mid-month advance', 'Ứng lương giữa tháng'),
      }
      lucasWeek.payments = [advLine]
      advanceBill = {
        id: 'ag-bill-pay-adv',
        way: 'out',
        number: `ADV-${thisMonth}-1`,
        who: byName.get('lucas')?.name ?? 'Lucas Moreau',
        heap: t('Wages', 'Tiền lương'),
        lines: [{ id: 'l1', words: t('Pay advance', 'Ứng lương'), count: 1, price: advCents }],
        tax: '0',
        currency,
        sent: advDay,
        due: advDay,
        state: 'paid',
        paid: advDay,
        by: 'bruno',
        at: advAt,
      }
    }
  }

  // 7. Agreed & paid PayRuns for all covered prior full months (paid on the last day of each month)
  const withWeeks: Held = { ...baseHeld, week: weeks }
  // An agreed sale claim (clientwork.ts) goes onto the first pay agreed after it, so each month knows the ones before it.
  const makePaidRun = (month: string, had: PayRun[]): PayRun => {
    const counted = countMonth(worldOf({ ...withWeeks, payrun: had }), month, [], now)
    const paidOn = lastDay(month)
    const saidAt = Math.min(now - 2 * MINUTE, moment(paidOn, 15, 0))
    const paidAt = Math.min(now - MINUTE, saidAt + MINUTE)
    return {
      id: `${month}.1`,
      month,
      n: 1,
      state: 'yes',
      once: [],
      lines: counted.lines,
      by: 'bruno',
      at: Math.min(saidAt - MINUTE, moment(paidOn, 11, 0)),
      said: { by: 'iris', at: saidAt },
      paid: { on: paidOn, by: 'bruno', at: paidAt },
    }
  }
  const paidRuns = fullMonths.reduce<PayRun[]>((had, month) => [...had, makePaidRun(month, had)], [])

  // This month draft PayRun with one correction (Petra)
  const thisOnce: PayOnce[] = [
    {
      id: 'ag-once-petra',
      who: 'petra',
      words: t('Correction: Sunday night cover', 'Điều chỉnh: trực bù ca đêm Chủ nhật'),
      cents: money(4_800, 1_500_000),
    },
  ]
  const thisRun: PayRun = {
    id: `${thisMonth}.1`,
    month: thisMonth,
    n: 1,
    state: 'draft',
    once: thisOnce,
    lines: [],
    by: 'bruno',
    at: Math.min(now - MINUTE, at(0, 8, 30)),
  }

  const withRuns: Held = { ...withWeeks, payrun: [...paidRuns, thisRun] }
  const thisCount = countMonth(worldOf(withRuns), thisMonth, thisOnce, now)

  // 8. Matching Money payroll bills so Pay and Money agree to the penny
  const wagesHeap = t('Wages', 'Tiền lương')
  const payBills: Bill[] = []
  for (const run of paidRuns) {
    if (sumDue(run.lines) <= 0) continue
    const paidOn = run.paid!.on
    payBills.push({
      id: `ag-bill-pay-${run.month}`,
      way: 'out',
      number: `PAY-${run.month}`,
      who: t('Staff wages', 'Lương nhân sự'),
      heap: wagesHeap,
      lines: run.lines
        .filter((one) => one.due > 0)
        .map((one) => ({ id: `l-${one.who}`, words: byName.get(one.who)?.name ?? one.who, count: 1, price: one.due })),
      tax: '0',
      currency,
      sent: paidOn,
      due: paidOn,
      state: 'paid',
      paid: paidOn,
      by: 'bruno',
      at: run.paid!.at,
    })
  }
  if (advanceBill) payBills.push(advanceBill)
  if (sumDue(thisCount.lines) > 0) {
    payBills.push({
      id: `ag-bill-pay-${thisMonth}`,
      way: 'out',
      number: `PAY-${thisMonth}`,
      who: t('Staff wages', 'Lương nhân sự'),
      heap: wagesHeap,
      lines: thisCount.lines
        .filter((one) => one.due > 0)
        .map((one) => ({ id: `l-${one.who}`, words: byName.get(one.who)?.name ?? one.who, count: 1, price: one.due })),
      tax: '0',
      currency,
      sent: today,
      due: lastDay(thisMonth),
      state: 'sent',
      by: 'bruno',
      at: Math.min(now - MINUTE, moment(today, 9, 0)),
    })
  }

  // 9. Weekly live-platform takings ("Brightcast Live", by Mateo) so every full month ends at ~10.5-12.2% profit (8-15%)
  // and cumulative profit never falls below zero on any day. Mateo has no Share rule so Pay sums stay untouched.
  const allBeforePlatform = [...preBills, ...payBills]
  const earnedBase = earnedOf(worldOf({ ...withRuns, bill: allBeforePlatform }))
  const stepRound = small ? 100_000 : 5_000
  const roundTo = (n: number) => Math.max(stepRound, Math.round(n / stepRound) * stepRound)
  const platformBills: Bill[] = []

  const addPlatformFor = (month: string, totalCents: number, capDay: string) => {
    let left = totalCents
    PLATFORM_DAYS.forEach((dayNum, idx) => {
      const day = `${month}-${String(dayNum).padStart(2, '0')}`
      const part = idx === PLATFORM_DAYS.length - 1 ? Math.max(stepRound, left) : roundTo(totalCents * PLATFORM_WEIGHTS[idx]!)
      left -= part
      if (day > capDay) return
      platformBills.push({
        id: `ag-live-${month}-w${idx + 1}`,
        way: 'in',
        number: `BC-${month.replace('-', '')}-W${idx + 1}`,
        who: 'Brightcast Live',
        lines: [{ id: 'l1', words: t(`Weekly live show takings, week ${idx + 1}`, `Doanh thu buổi diễn trực tiếp, tuần ${idx + 1}`), count: 1, price: part }],
        tax: '0',
        currency,
        sent: day,
        due: day,
        state: 'paid',
        paid: day,
        by: 'mateo',
        at: Math.min(now - MINUTE, moment(day, 8, 30)),
      })
    })
  }

  const targetMargins = [0.105, 0.112, 0.118, 0.122] as const
  let lastPlatformTotal = money(5_800_000, 420_000_000)
  fullMonths.forEach((month, idx) => {
    const first = `${month}-01`, last = lastDay(month)
    const paidOut = allBeforePlatform
      .filter((one) => one.way === 'out' && one.state === 'paid' && (one.paid ?? one.sent) >= first && (one.paid ?? one.sent) <= last && one.currency === currency)
      .reduce((sum, one) => sum + billSum(one).all, 0)
    const otherRev = sumUp(within(earnedBase.facts, first, last)).net
    const margin = targetMargins[idx] ?? 0.115
    const targetRev = Math.round(paidOut / (1 - margin))
    const needed = Math.max(stepRound * 5, roundTo(targetRev - otherRev))
    addPlatformFor(month, needed, last)
    if (month === lastMonth) lastPlatformTotal = needed
  })
  // This month so far follows the same weekly Brightcast Live rhythm (only weeks <= today)
  addPlatformFor(thisMonth, roundTo(lastPlatformTotal * 1.02), today)

  // 10. Receipt / remittance papers for paid bills (same pattern as sample/shop/proof.ts), leaving 3 small recent bills without a paper.
  const ownBills = [...outreachBills, ...opBills, ...payBills, ...platformBills]
  const priorBills = held.bill ?? []
  const everyPaid = [...priorBills, ...ownBills].filter((one) => one.state === 'paid' && !one.papers?.length)
  const smallCap = money(100_000, 10_000_000)
  const unprovedIds = new Set(
    everyPaid
      .filter((one) => billSum(one).all > 0 && billSum(one).all <= smallCap)
      .sort((a, z) => ((z.paid ?? z.sent).localeCompare(a.paid ?? a.sent)) || billSum(a).all - billSum(z).all)
      .slice(0, 3)
      .map((one) => one.id),
  )
  const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const proofFiles: Kept[] = []
  const paperMap = new Map<string, PaperAt[]>()
  for (const one of everyPaid) {
    if (unprovedIds.has(one.id)) continue
    const day = one.paid ?? one.sent
    const putAt = Math.min(now - MINUTE, Math.max(one.at, moment(day, 17, 15)))
    const sumText = minor(billSum(one).all, one.currency, true, true)
    const lines = [
      one.who || one.heap || t('Receipt', 'Chứng từ'),
      `${t('Paid', 'Đã trả')} ${day}`,
      ...(one.number ? [one.number] : []),
      one.lines[0]?.words.slice(0, 32) ?? '',
      `${t('Total', 'Tổng cộng')}  ${sumText}`,
    ].filter(Boolean)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="360" viewBox="0 0 320 360"><rect width="320" height="360" fill="#faf8f5"/><rect x="16" y="16" width="288" height="328" fill="none" stroke="#d8d2c7" stroke-width="1.5"/>${lines.map((line, n) => `<text x="28" y="${60 + n * 40}" font-family="sans-serif" font-size="${n === 0 ? 17 : 14}" font-weight="${n === 0 || n === lines.length - 1 ? 700 : 400}" fill="#222">${esc(line)}</text>`).join('')}</svg>`
    const fileId = `ag-pf-${one.id}`
    proofFiles.push({
      id: fileId,
      name: `${(one.who || one.heap || one.number || 'Receipt').slice(0, 32)}, ${day}.svg`,
      folder: null,
      type: 'image/svg+xml',
      size: svg.length,
      by: 'bruno',
      at: putAt,
      url: `data:image/svg+xml,${encodeURIComponent(svg)}`,
      of: `bill/${one.id}`,
    })
    paperMap.set(one.id, [{ id: fileId, how: one.way === 'out' ? 'photo' : 'file', by: 'bruno', at: putAt }])
  }
  const withPapers = (list: Bill[]) => list.map((one) => (paperMap.has(one.id) ? { ...one, papers: paperMap.get(one.id)! } : one))
  const patchedPrior = priorBills.filter((one) => paperMap.has(one.id)).map((one) => ({ ...one, papers: paperMap.get(one.id)! }))

  return {
    terms,
    share,
    wage,
    shift: extraShifts,
    week: weeks,
    payrun: [...paidRuns, thisRun],
    bill: [...patchedPrior, ...withPapers(ownBills)],
    file: proofFiles,
  }
}
