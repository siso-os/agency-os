// origin: a partner's rules, taken over as code and set on the box. The care that comes back: a filter every six months, a service every year. It is not
// kept anywhere: it follows from what was handed over and what the product says, always counted from that day. Written down is only what somebody did about it.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { same } from '../base/merge.ts'
import { newId, type Again, type Care, type CareDeed, type CareGroupRule, type Order, type OrderLine, type Row, type Table } from '../base/model.ts'
import { wallOf } from '../calendar/times.ts'
import { mayAsk } from '../customers/how.ts'
import { leftOf } from '../order-rules/order.ts'
import type { World } from '../base/line.ts'
import { worth } from '../stock/lots.ts'
import { monthsOn } from '../stock/pieces.ts'
import { listed } from '../till/cuts.ts'
import { handedOn, today } from './sold.ts'

/** So many days before it is due somebody can speak of it; so long after, it is still worth it. */
export const AHEAD = 7, STALE = 120
export type CareIs = 'due' | 'told' | 'bought' | 'no' | 'never'
export interface CareDue { id: string; order: Order; line: OrderLine; rule: Again; round: number; /** The day it is due. */ day: string; is: CareIs; care?: Care; /** Whom it is for. */ who: string; row?: string; phone?: string; /** What it is of, and how many they have. */ what: string; count: number; /** What they would buy for it, at the price of today. */ good?: Row; worth?: number }
export const careId = (order: string, line: string, rule: string, round: number) => `${order}.${line}.${rule}.${round}`
const DAY = 86_400_000, daysTo = (from: string, to: string) => Math.round((wallOf(to) - wallOf(from)) / DAY)
/** Which time round it is on that day, the newest that is due or will be in a week. */
export function roundOn(start: string, months: number, on: string): { round: number; day: string } | undefined {
  if (!Number.isInteger(months) || months < 1) return
  let round = 0; const last = new Date(wallOf(on) + AHEAD * DAY).toISOString().slice(0, 10); while (round < 1200 && monthsOn(start, months * (round + 1)) <= last) round += 1
  return round ? { round, day: monthsOn(start, months * round) } : undefined
}
const ends = (care: Care | undefined): CareIs => { const last = care?.did.at(-1); return !last ? 'due' : last.is === 'told' || last.is === 'called' ? 'told' : last.is }
export const isDue = (one: CareDue) => one.is === 'due' || one.is === 'told'
/** Folded product group/category label for matching category care rules (`house.care.rules`). */
function groupOfRow(here: World, row: Row): string {
  const table: Table | undefined = here.one('table', row.table)
  const groupId = table?.sell?.group
  if (!groupId) return fold(table?.name ?? '')
  const field = table.fields.find((one) => one.id === groupId), raw = row.values[groupId]
  const label = field?.type === 'choice' ? field.options?.find((one) => one.id === raw)?.label ?? '' : raw == null ? '' : String(raw)
  return fold(label || table.name)
}
/** Rules that apply to one product row: its own per-product rules plus enabled house category rules. */
export function rulesForRow(here: World, row: Row): Again[] {
  const own = row.after?.again ?? []
  const houseRules = (here.one('house', 'house')?.care?.rules ?? []).filter((one) => one.on === true)
  if (!houseRules.length) return own
  const group = groupOfRow(here, row)
  const matched = houseRules.filter((one) => {
    const g = fold(one.group)
    if (g !== '*' && g !== group) return false
    return !one.goods?.length || one.goods.includes(row.id)
  })
  return matched.length ? [...own, ...matched] : own
}
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
/** Validate a real completion date for restarting a care clock: must be strictly after cycle start and not in the future. */
export function validDoneOn(doneOn: string, cycleStart: string, on: string): boolean {
  return ISO_DAY.test(doneOn) && doneOn > cycleStart && doneOn <= on
}
/** Everything that is due on that day, and what became of it. Supports both per-product rules and enabled category rules,
 *  restarts the clock from the last real completion date (`doneOn`) when present, and adds visit fee only for visit rules. */
export function careOf(here: World, on = today(here), only?: string): CareDue[] {
  const house = here.one('house', 'house')
  const defaultVisitFee = house?.care?.visitFee ?? 0
  const rulesByRow = new Map<string, { row: Row; rules: Again[] }>()
  for (const row of here.all('row')) {
    if (row.bin) continue
    const list = rulesForRow(here, row)
    if (list.length) rulesByRow.set(row.id, { row, rules: list })
  }
  if (!rulesByRow.size) return []
  const orders = here.all('order'), sold = orders.filter((one) => one.state === 'over' && !one.market && (!only || one.id === only) && one.lines.some((line) => rulesByRow.has(line.stock ?? '')))
  const allCare = here.all('care'), kept = new Map(allCare.map((one) => [one.id, one]))
  const never = new Set(allCare.flatMap((one) => (one.did.some((deed) => deed.is === 'never') ? [`${one.order}.${one.line}.${one.rule}`] : [])))
  const doneBySeries = new Map<string, { round: number; doneOn: string }>()
  for (const one of allCare) {
    const key = `${one.order}.${one.line}.${one.rule}`
    for (const deed of one.did) {
      if (deed.is === 'bought' && deed.doneOn && ISO_DAY.test(deed.doneOn)) {
        const prev = doneBySeries.get(key)
        if (!prev || deed.doneOn > prev.doneOn) doneBySeries.set(key, { round: one.round, doneOn: deed.doneOn })
      }
    }
  }
  const out: CareDue[] = []
  const bought = new Map<string, { at: string; good: string }[]>()
  for (const one of orders) if (one.state !== 'cancelled' && one.state !== 'draft') { const key = one.row ?? one.who; if (key) for (const { stock } of one.lines) if (stock) bought.set(key, [...(bought.get(key) ?? []), { at: today(here, one.steps.at(-1)?.at ?? one.at), good: stock }]) }
  for (const order of sold) {
    const start = handedOn(here, order)!, row = here.one('row', order.row), table = row && here.one('table', row.table), field = table?.fields.find((one) => one.type === 'phone'), phone = field && row?.values[field.id] ? String(row.values[field.id]) : order.placed?.phone
    for (const line of order.lines) { const count = leftOf(order, line), of = rulesByRow.get(line.stock ?? ''); if (of && count > 0) for (const rule of of.rules) {
      const series = `${order.id}.${line.id}.${rule.id}`
      const lastDone = doneBySeries.get(series)
      const anchor = lastDone ? lastDone.doneOn : start
      const rel = roundOn(anchor, rule.months, on)
      if (!rel) {
        // If we already recorded a real doneOn in this cycle and the next cycle from doneOn is not due yet, show the completed cycle only if we are still on that day? No: it is done and next cycle is future.
        continue
      }
      const round = lastDone ? lastDone.round + rel.round : rel.round
      const now = { round, day: rel.day }
      if (daysTo(now.day, on) > Math.min(STALE, rule.months * 30)) continue
      const care = kept.get(careId(order.id, line.id, rule.id, now.round)), good = here.one('row', rule.good), each = good && listed(here, good.id)
      // They came for it by themselves: that is an answer too.
      const half = Math.round(rule.months * 15), again = !!rule.good && (bought.get(order.row ?? order.who) ?? []).some((one) => one.good === rule.good && one.at > anchor && Math.abs(daysTo(one.at, now.day)) <= half)
      const is = never.has(series) ? 'never' : again && ends(care) !== 'no' ? 'bought' : ends(care)
      const goodWorth = good && !good.bin && each !== undefined ? worth(count, each) : 0
      const visitWorth = rule.visit ? (rule.visitFee ?? defaultVisitFee) : 0
      const totalWorth = goodWorth + visitWorth
      out.push({ id: careId(order.id, line.id, rule.id, now.round), order, line, rule, ...now, is, ...(care ? { care } : {}), who: order.who, ...(order.row ? { row: order.row } : {}), ...(phone ? { phone } : {}), what: line.words, count, ...(good && !good.bin ? { good } : {}), ...(totalWorth > 0 ? { worth: totalWorth } : {}) })
    } }
  }
  return out.sort((a, z) => a.day.localeCompare(z.day) || a.id.localeCompare(z.id))
}
/** Somebody spoke with them, or they answered. Optional `doneOn` ("YYYY-MM-DD") records the real completion date and restarts the next cycle clock (rejects future dates). */
export function careDone(box: Box, one: Pick<CareDue, 'id' | 'round' | 'row'> & { order: Pick<Order, 'id'>; line: Pick<OrderLine, 'id'>; rule: Pick<Again, 'id'> }, is: CareDeed['is'], words?: string, by = box.me, doneOn?: string): Care {
  const on = today(box), cleanDone = doneOn?.trim()
  if (cleanDone && (!ISO_DAY.test(cleanDone) || cleanDone > on)) throw new Error('doneOn')
  const was = box.one('care', one.id), now = Date.now(), did: CareDeed = { id: newId(), is, by, at: now, ...(words?.trim() ? { words: words.trim() } : {}), ...(cleanDone ? { doneOn: cleanDone } : {}) }
  return box.put('care', was ? { ...was, did: [...was.did, did] } : { id: one.id, order: one.order.id, line: one.line.id, rule: one.rule.id, round: one.round, ...(one.row ? { row: one.row } : {}), did: [did], by, at: now })
}
/** Those who may hear of it from us by themselves: they said so, the house wants it, and nobody told them yet. */
export const mayTell = (here: World, one: CareDue) => !here.all('thread').some((each) => each.row === one.row && each.stop) && one.is === 'due' && !one.care && !!one.row && !!here.one('house', 'house')?.care?.tell && mayAsk(here, here.one('row', one.row))
export function careWords(here: World, { who, what, rule }: Pick<CareDue, 'who' | 'what' | 'rule'>): string {
  const house = here.one('house', 'house')!, name = who.trim(); return house.lang === 'vi' ? `Chào ${name}, ${house.name} đây. ${what} của bạn đã đến lúc: ${rule.words}. Bạn trả lời tin này là chúng tôi lo phần còn lại.` : `Hello ${name}, this is ${house.name}. It is time for your ${what}: ${rule.words}. Just answer this and we take care of it.`
}
export function wrongCare(was: Care | null, now: Care | null, me: string): 'fixed' | 'name' | undefined {
  if (!now) return was && was.by === me && was.did.length === 1 && Date.now() - was.at < 3_600_000 ? undefined : 'fixed'
  if (now.id !== careId(now.order, now.line, now.rule, now.round) || !same(now.did.slice(0, was?.did.length ?? 0), was?.did ?? [])) return 'fixed'
  if (was && (was.by !== now.by || was.at !== now.at || was.row !== now.row)) return 'fixed'
  return (!was && now.by !== me) || now.did.slice(was?.did.length ?? 0).some((one) => one.by !== me) ? 'name' : undefined
}
/** What a product says of it, tidied: nothing is every no months. */
export const tidyAgain = (all: Again[]): Again[] => all.flatMap(({ id, words, months, good, visit, visitFee, source }) => (words.trim() && Number.isInteger(months) && months >= 1 && months <= 120 ? [{ id, words: words.trim().slice(0, 120), months, ...(good ? { good } : {}), ...(visit ? { visit } : {}), ...(visit && visitFee !== undefined && Number.isSafeInteger(visitFee) && visitFee >= 0 ? { visitFee } : {}), ...(source?.trim() ? { source: source.trim().slice(0, 160) } : {}) }] : []))
/** Tidy category-level care rules; every new rule starts OFF unless explicitly enabled. */
export const tidyGroupRules = (all: CareGroupRule[]): CareGroupRule[] => all.flatMap(({ id, group, goods, words, months, good, visit, visitFee, source, on }) => (group.trim() && words.trim() && Number.isInteger(months) && months >= 1 && months <= 120 ? [{ id, group: group.trim().slice(0, 80), ...(goods?.length ? { goods } : {}), words: words.trim().slice(0, 120), months, ...(good ? { good } : {}), ...(visit ? { visit } : {}), ...(visit && visitFee !== undefined && Number.isSafeInteger(visitFee) && visitFee >= 0 ? { visitFee } : {}), ...(source?.trim() ? { source: source.trim().slice(0, 160) } : {}), ...(on ? { on: true } : {}) }] : []))
