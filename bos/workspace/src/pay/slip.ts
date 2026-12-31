// origin: siso build. The paper of somebody's pay, for a month or for a week: how they are paid, what counts, what was taken off and why, what is paid and what is
// still to come. It says what was agreed or handed in, word for word as it was kept, in the language of the house. Pure.
import { privateParts } from './commission.ts'
import type { Box } from '../base/box.ts'
import type { Abroad, PayPart, Terms } from '../base/model.ts'
import { peopleTables } from '../customers/who.ts'
import { dayAfter } from '../calendar/times.ts'
import type { Block, Cell, Line } from '../print/sheet.ts'
import { lastDay, runBalance, standing, termsOf } from './run.ts'
import { fill, partSays, rateSays, saysIn, shareWhole, termsWhole } from './say.ts'
import { hm } from '../time/hours.ts'

export interface Writes { cash: (all: number[]) => (cents: number) => string; other: (one: Abroad) => string; day: (day: string, short?: boolean) => string; place: string }
const SAYS = {
  en: { who: 'For', time: 'For the days', how: 'How you are paid', what: 'What', amount: 'Amount', total: 'Total', before: 'Agreed before', byWeek: 'Paid by the week', due: 'To pay', gone: 'Paid', still: 'Still to come', paidOn: 'paid on {d}', open: 'agreed, not paid yet', notYet: 'handed in, not agreed yet', month: 'comes with the pay of the month', day: 'Day', hours: 'Hours', worked: 'Hours worked', rest: 'Breaks taken off', count: 'Hours that count', in: 'In {c}, at {r} from {d}', why: 'Put right: {why}', none: 'Nothing for these days' },
  vi: { who: 'Cho', time: 'Các ngày', how: 'Cách trả lương', what: 'Khoản', amount: 'Số tiền', total: 'Tổng cộng', before: 'Đã duyệt trước đó', byWeek: 'Đã trả theo tuần', due: 'Phải trả', gone: 'Đã trả', still: 'Còn phải trả', paidOn: 'đã trả ngày {d}', open: 'đã duyệt, chưa trả', notYet: 'đã nộp, chưa duyệt', month: 'sẽ trả cùng lương tháng', day: 'Ngày', hours: 'Số giờ', worked: 'Tổng giờ làm', rest: 'Trừ giờ nghỉ', count: 'Giờ được tính lương', in: 'Bằng {c}, theo {r} từ {d}', why: 'Điều chỉnh: {why}', none: 'Không có khoản nào cho những ngày này' },
} as const

export function payslip(box: Pick<Box, 'all' | 'one'>, of: 'payrun' | 'week', id: string, whose: string | undefined, writes: Writes): { title: string; blocks: Block[] } | undefined {
  const house = box.one('house', 'house')!, { lang, currency } = house, s = SAYS[lang], t = saysIn(lang), kinds = new Map(peopleTables(box as Box).flatMap((table) => table.fields.find((one) => one.type === 'choice')?.options ?? []).map((one) => [one.id, one.label])), kind = (one: string) => kinds.get(one) ?? one, rules = box.all('share')
  const rowsOf = (parts: readonly PayPart[], money: (cents: number) => string): Cell[][] => (parts.length ? privateParts(box,parts).map((one) => { const { top, under } = partSays(t, money, one, kind, !!one.earned || !!rules.find((each) => each.id === one.share)?.earned, writes.place); return [{ text: top, ...(under ? { small: under } : {}) }, { text: money(one.cents) }] }) : [[{ text: s.none }, { text: money(0) }]])
  const table = (rows: Cell[][], sums: Line[]): Block => ({ is: 'rows', cols: [{ name: s.what, grow: true }, { name: s.amount, end: true }], rows, sums })
  const facts = (who: string, from: string, until: string, how: string[]): Block => { const person = box.one('person', who); return { is: 'facts', list: [{ name: s.who, lines: [person?.name ?? who, person?.role ?? ''].filter(Boolean) }, { name: s.time, lines: [`${writes.day(from, true)} – ${writes.day(until, true)}`] }, ...(how.length ? [{ name: s.how, lines: how }] : [])] } }
  const abroad = (one: Abroad | undefined): Line[] => (one ? [{ name: fill(s.in, { c: one.currency, r: rateSays(currency, one, writes.place), d: writes.day(one.on, true) }), value: writes.other(one), strong: true }] : [])

  if (of === 'week') {
    const week = box.one('week', id), pay = week?.pay; if (!week || !pay || pay.wants || week.state === 'back') return undefined
    const money = writes.cash([pay.sum, ...pay.parts.map((one) => one.cents), ...pay.terms.map((one) => one.cents)]), sunday = dayAfter(week.monday, 6), gone = Object.values(week.payments?.length ? week.payments.reduce<Record<string, number>>((acc, p) => { for (const [m, c] of Object.entries(p.of)) acc[m] = (acc[m] ?? 0) + c; return acc }, {}) : (week.paid?.of ?? {})).reduce((n, one) => n + one, 0), still = pay.sum - gone, off = pay.parts.reduce((n, one) => n + (one.off ?? 0), 0)
    const how = [...pay.terms.flatMap((one) => termsWhole(money, { ...one, ...(pay.in ? { in: pay.in.currency } : {}) }, lang, writes.place)), ...(pay.shares ?? []).filter(one => !one.earned).map((one) => shareWhole(t, one, kind, lang, true, writes.place))]
    return { title: `${writes.day(week.monday, true)} – ${writes.day(sunday, true)}`, blocks: [
      { is: 'big', value: money(pay.sum), by: week.paid ? fill(s.paidOn, { d: writes.day(week.paid.on) }) : week.state === 'yes' ? s.month : s.notYet }, facts(week.who, week.monday, sunday, how),
      table(rowsOf(pay.parts, money), [{ name: s.total, value: money(pay.sum), strong: true }, ...(gone ? [{ name: s.gone, value: money(gone) }, ...(still ? [{ name: s.still, value: money(still) }] : [])] : []), ...abroad(pay.in)]),
      ...(week.days ? [{ is: 'rows' as const, cols: [{ name: s.day, grow: true }, { name: s.hours, end: true }], rows: week.days.flatMap((minutes, n) => (minutes ? [[{ text: writes.day(dayAfter(week.monday, n)) }, { text: hm(minutes) }]] : [])), sums: [{ name: s.worked, value: hm(week.minutes), strong: true }, ...(off ? [{ name: s.rest, value: `−${hm(off)}` }, { name: s.count, value: hm(week.minutes - off), strong: true }] : [])] }] : []),
    ] }
  }
  const run = box.one('payrun', id), who = whose && whose !== 'payslip' ? whose : run?.lines.length === 1 ? run.lines[0]!.who : undefined, line = run?.lines.find((one) => one.who === who); if (!run || run.state !== 'yes' || !line) return undefined
  const money = writes.cash([line.sum, line.due, line.before, ...line.parts.map((one) => one.cents)]), from = `${run.month}-01`, until = lastDay(run.month), said = run.said?.at ?? run.at, terms = termsOf(box, line.who).filter((one) => one.at <= said && one.from <= until), held = terms.filter((one, n) => !(terms[n + 1] && terms[n + 1]!.from <= from)), sold = line.parts.some((one) => one.is === 'share' || one.is === 'back')
  const how = [...held.flatMap((one: Terms) => termsWhole(money, one, lang, writes.place)), ...standing(rules.filter((one) => !one.earned && one.at <= said), until).filter((one) => one.who === line.who || (!one.who && sold)).map((one) => shareWhole(t, one, kind, lang, true, writes.place))]
  const bal = runBalance(run).byPerson.get(line.who), partPaid = !run.paid && !!bal && bal.paid > 0 && bal.left > 0
  return { title: `${run.month.slice(5)}/${run.month.slice(0, 4)}`, blocks: [
    { is: 'big', value: money(line.due), by: run.paid ? fill(s.paidOn, { d: writes.day(run.paid.on) }) : partPaid ? `${money(bal!.paid)} / ${money(bal!.due)}` : s.open }, facts(line.who, from, until, how), ...(run.why ? [{ is: 'words' as const, bits: [{ text: fill(s.why, { why: run.why }) }] }] : []),
    table(rowsOf(line.parts, money), [{ name: s.total, value: money(line.sum), strong: true }, ...(line.before ? [{ name: s.before, value: money(-line.before) }] : []), ...(line.weeks ? [{ name: s.byWeek, value: money(-line.weeks) }] : []), ...(line.before || line.weeks || run.paid ? [{ name: run.paid ? s.gone : s.due, value: money(line.due), strong: true }] : []), ...(partPaid ? [{ name: s.gone, value: money(bal!.paid) }, { name: s.still, value: money(bal!.left), strong: true }] : []), ...abroad(line.in)]),
  ] }
}
