// origin: siso build. A card, goal, schedule or alert in words and figures, for whoever reads and does not see: an agent. And a question made of names.
import type { Box } from '../base/box.ts'
import type { Alarm, BoardFilter, Calc, Card, Digest, Drawn, Goal, Question, Table, Test } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { zoneOf } from '../calendar/times.ts'
import { fieldBy, pick, tables, Wrong } from '../hands/names.ts'
import { answerTo, averages, because, calcOf, datesOf, moveOf, PARTS, refuseAsk, shopsIn, withFilter } from './facts.ts'
import { drawnAs, fits } from './fit.ts'
import { standingOf } from './goals.ts'
import { FIGURES, titleOf } from './names.ts'
import { dayOf, inStretch } from './days.ts'

const OF: Record<string, Exclude<Question['of'], 'table'>> = {
  orders: 'orders',
  sales: 'orders',
  order: 'orders',
  lines: 'lines',
  'order lines': 'lines',
  items: 'lines',
  buyers: 'buyers',
  clients: 'buyers',
  money: 'money',
  bills: 'money',
  invoices: 'money',
  payments: 'payments',
  takings: 'payments',
  stock: 'stock',
  'stock moves': 'stock',
  inventory: 'stock',
  hours: 'hours',
  time: 'hours',
  shifts: 'hours',
  customers: 'customers',
  inbox: 'customers',
  checklists: 'checks',
  checks: 'checks',
  agents: 'agents',
}
const CALCS = new Set<Calc>(['count', 'sum', 'avg', 'median', 'share'])
const BY_ALIAS: Record<string, string> = {
  person: 'who',
  staff: 'who',
  name: 'who',
  store: 'shop',
  location: 'shop',
  category: 'group',
  method: 'way',
  payment: 'way',
  reason: 'do',
  status: 'state',
  project: 'row',
  checklist: 'list',
  client: 'customer',
}

export interface Told {
  about?: string
  figure?: string
  average?: boolean
  calc?: string
  by?: string
  then?: string
  each?: Question['step']
  last?: number
  compare?: 'prev' | 'year'
  only?: Record<string, unknown>
}

export const NARROWS = ['days', 'from', 'until', 'shop', 'who', 'channel', 'product', 'group', 'customer', 'state', 'currency', 'wire']
/** What it is narrowed to. A word nobody knows is said so: quietly it would make every figure nothing. */
function parseOnly(box: Box, raw?: Record<string, unknown>): BoardFilter | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const strange = Object.keys(raw).find((one) => !NARROWS.includes(one)), said = (key: string) => { const one = raw[key]; return typeof one === 'string' && one.trim() ? one.trim() : undefined }
  if (strange) throw new Wrong(`only takes ${NARROWS.join(', ')}, not ${strange}.`)
  const out: BoardFilter = {}
  if (typeof raw.days === 'number' && raw.days > 0) out.days = Math.min(3650, Math.round(raw.days))
  for (const key of ['from', 'until'] as const) { const day = said(key); if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Wrong(`${key} is a day, like 2026-12-01.`); if (day) out[key] = day }
  const shop = said('shop'), who = said('who')
  if (shop) { const shops = shopsIn(box), hit = shops.find((one) => fold(one) === fold(shop)); if (!hit) throw new Wrong(`There is no shop ${shop}. There ${shops.length === 1 ? 'is' : 'are'}: ${shops.join(', ') || 'none'}.`); out.shop = hit }
  if (who) { const hit = box.all('person').find((one) => one.id === who || fold(one.name) === fold(who)); if (!hit) throw new Wrong(`There is no person ${who}.`); out.who = hit.id }
  for (const key of ['channel', 'state', 'wire'] as const) { const one = said(key); if (one) out[key] = one.toLowerCase() }
  for (const key of ['product', 'group', 'customer'] as const) { const one = said(key); if (one) out[key] = one }
  if (said('currency')) out.currency = said('currency')!.toUpperCase()
  return Object.keys(out).length ? out : undefined
}

/** From names to a question; what does not fit is answered with what would. */
export function questionOf(box: Box, told: Told, testsOf: (table: Table) => Test[]): Question {
  const words = String(told.about ?? '').trim()
  const of = words !== words.toLowerCase() && tables(box).some((one) => one.name === words) ? undefined : OF[words.toLowerCase()]
  if (told.each && !['day', 'week', 'month'].includes(told.each)) throw new Wrong('each is day, week or month.')
  if (told.compare && told.compare !== 'prev' && told.compare !== 'year') throw new Wrong('compare is prev or year.')
  const time = told.each ? { step: told.each, ...(told.last ? { many: Math.min(400, Math.max(1, Math.round(told.last))) } : {}) } : {}
  const calc = told.calc ? (told.calc.toLowerCase() === 'middle' ? 'median' : told.calc.toLowerCase()) as Calc : undefined
  if (calc && !CALCS.has(calc)) throw new Wrong(`calc is one of count, sum, avg, median, share.`)
  const only = parseOnly(box, told.only)
  const { compare } = told
  if (!words) throw new Wrong(`Say what it is about: orders, lines, buyers, money, payments, stock, hours, customers, checklists, agents, or a table: ${tables(box).map((one) => one.name).join(', ')}.`)
  if (!of) {
    const list = box.all('list').find((one) => one.name.toLowerCase() === words.toLowerCase())
    if (list) return { of: 'checks', table: list.id, figure: 'share', ...time, ...(calc ? { calc } : {}), ...(only ? { only } : {}), ...(compare ? { compare } : {}) }
    const table = pick(tables(box), (one) => one.name, words, 'table', 'table')
    const figure = told.figure ? fieldBy(table, told.figure) : undefined
    const by = told.by ? fieldBy(table, told.by) : undefined
    const then = told.then ? fieldBy(table, told.then) : undefined
    const tests = testsOf(table)
    const splitTypes = ['choice', 'choices', 'person', 'link', 'check']
    if (by && !splitTypes.includes(by.type)) throw new Wrong(`${by.name} makes no parts. Take a choice, a person or a linked row.`)
    if (then && !splitTypes.includes(then.type)) throw new Wrong(`${then.name} makes no parts. Take a choice, a person or a linked row.`)
    return {
      of: 'table',
      table: table.id,
      ...(tests.length ? { tests } : {}),
      ...(only ? { only } : {}),
      ...(figure ? { figure: figure.id, ...(told.average || figure.type === 'percent' ? { average: true } : {}) } : {}),
      ...(calc ? { calc } : {}),
      ...(by ? { by: by.id } : {}),
      ...(then ? { then: then.id } : {}),
      ...time,
      ...(told.each ? { date: datesOf(table)[0]?.id ?? 'made' } : {}),
      ...(compare ? { compare } : {}),
    }
  }
  const all: readonly string[] = FIGURES[of], parts: readonly string[] = PARTS[of]
  const figAlias = told.figure && ((of === 'orders' && told.figure === 'net') ? 'total' : (of === 'buyers' && told.figure === 'spend') ? 'spent' : told.figure)
  if (figAlias && !all.includes(figAlias)) throw new Wrong(`${words} has these figures: ${all.join(', ')}.`)
  const mapPart = (raw?: string) => {
    if (!raw) return undefined
    const low = raw.toLowerCase().trim()
    if (parts.includes(low)) return low
    const aliased = BY_ALIAS[low]
    if (aliased && parts.includes(aliased)) return aliased
    if (low === 'customer' && parts.includes('who')) return 'who'
    return raw.trim()
  }
  const by = mapPart(told.by)
  if (by && !parts.includes(by)) throw new Wrong(`${words} goes by ${parts.join(', ')}.`)
  const then = mapPart(told.then)
  if (then && !parts.includes(then)) throw new Wrong(`${words} goes crosswise by ${parts.join(', ')}.`)
  return {
    of,
    figure: figAlias ?? all[0]!,
    ...(told.average ? { average: true } : {}),
    ...(calc ? { calc } : {}),
    ...(by ? { by } : {}),
    ...(then ? { then } : {}),
    ...(only ? { only } : {}),
    ...time,
    ...(told.figure === 'both' && !told.each ? { step: 'month' as const } : {}),
    ...(compare ? { compare } : {}),
  }
}

export function drawnBy(box: Box, ask: Question, as: unknown): Drawn | undefined {
  const answer = answerTo(box, ask), all = answer ? fits(answer) : []
  if (!as) return all[0]
  if (!all.includes(as as Drawn)) throw new Wrong(`That does not fit this answer. These do: ${all.join(', ')}.`)
  return as as Drawn
}

const MOST = 40
const CALC_LABEL: Record<Calc, string> = { count: 'Count', sum: 'In all', avg: 'On average', median: 'Middle', share: 'Share' }

export function cardSays(box: Box, card: Pick<Card, 'ask' | 'as' | 'name'>, filter?: BoardFilter, now = Date.now()): string {
  const ask = withFilter(card.ask, filter)
  const denied = refuseAsk(box, box.me, ask)
  if (denied) return denied
  const answer = answerTo(box, ask, now), lang = box.one('house', 'house')?.lang ?? 'en'
  if (!answer) return `${card.name ?? 'This card'}: what it asked about is gone.`
  const { unit, step, lines, currencies, pivot } = answer
  const say = (value: number | null, u = unit) => (value === null ? 'nothing' : u.say(value))
  const move = answer.stands ? null : moveOf(box, ask, now, ask.compare === 'year')
  const why = move ? because(box, ask, move, now) : []
  const nowStretch = step && inStretch(dayOf(now, zoneOf(box)), step)
  const calc = calcOf(ask)
  const headline = currencies.length > 1
    ? currencies.map((c) => `${c.currency}: ${say(c.all, c.unit)}`).join(' | ')
    : say(answer.all)

  const out: string[] = [
    `# ${titleOf(box, { ...card, ask }, lang)}`,
    `Drawn as ${drawnAs(answer, card.as)}. ${answer.stands ? 'Now' : CALC_LABEL[calc]}: ${headline}, from ${answer.facts.length} ${answer.facts.length === 1 ? 'thing' : 'things'}.`,
  ]
  if (move && move.now !== null) {
    const labelNow = ask.only?.days ? `Last ${ask.only.days} days` : step === 'day' ? 'The last seven days' : `This ${step} so far`
    const labelWas = ask.compare === 'year'
      ? (step === 'day' ? 'the same 7 days last year' : `the same days last year`)
      : ask.only?.days ? `the ${ask.only.days} days before` : step === 'day' ? 'the seven before' : `the same days of the last ${step}`
    out.push(`${labelNow}: ${say(move.now)}; ${labelWas}: ${say(move.was)}.`)
  }
  if (why.length) out.push(`What moved it: ${why.map((one) => `${one.label} ${one.by > 0 ? '+' : ''}${unit.say(one.by)}`).join(', ')}.`)

  if (pivot && (card.as === 'pivot' || ask.then)) {
    const cols = pivot.cols.slice(0, 12)
    out.push(['', ...cols.map((c) => c.label), 'Total'].join(' | '))
    for (const r of pivot.rows.slice(0, MOST)) {
      out.push([r.label, ...cols.map((c) => say(pivot.cells[`${r.key}~${c.key}`]?.value ?? null)), say(pivot.rowTotals[r.key] ?? null)].join(' | '))
    }
    out.push(['Total', ...cols.map((c) => say(pivot.colTotals[c.key] ?? null)), say(pivot.grandTotal)].join(' | '))
  } else if (currencies.length > 1) {
    for (const c of currencies) {
      out.push(`\n## ${c.currency} (${say(c.all, c.unit)})`)
      for (const one of c.dots.slice(-MOST)) out.push(`${step ? one.key : one.label}: ${say(one.value, c.unit)}`)
    }
  } else {
    for (const [n, one] of answer.dots.slice(-MOST).entries()) {
      const idx = answer.dots.length - Math.min(MOST, answer.dots.length) + n
      out.push(`${step ? one.key : one.label}: ${say(one.value)}${lines.length ? ` (${lines.map((line) => `${line.label} ${say(line.dots[idx]?.value ?? null)}`).join(', ')})` : ''}${one.key === nowStretch ? ', not over yet' : ''}`)
    }
    if (answer.dots.length > MOST) out.push(`and ${answer.dots.length - MOST} more before these`)
  }
  if (currencies.length > 1) out.push('Currencies are shown separately and never summed together.')
  else if (answer.others) out.push(`Also ${answer.others} in another currency (kept separate).`)
  return out.filter(Boolean).join('\n')
}

const WILL = { won: 'reached', yes: 'on the way', no: 'not at this speed', over: 'its day has passed', soon: 'not begun' }
export function goalSays(box: Box, goal: Goal): string {
  const is = standingOf(box, goal), keeper = box.one('person', goal.who)?.name
  if (!is) return `${goal.name} (goal/${goal.id}): what it counted is gone`
  const { whole } = is.unit
  return `${goal.name} (goal/${goal.id}): ${whole(goal.won?.value ?? is.value)} of ${whole(goal.to)}${goal.won ? `, reached ${dayOf(goal.won.at, zoneOf(box))}` : `, ${WILL[is.will]}, ${goal.every ? `every ${goal.every}${is.streak > 1 ? `, ${is.streak} in a row` : ''}` : `by ${is.until}`}${is.landing !== null && is.will === 'no' ? `, ends at ${whole(is.landing)}` : ''}`}${keeper ? `, kept by ${keeper}` : ''}`
}

export function digestSays(box: Box, one: Digest): string {
  const who = one.to.map((id) => box.one('person', id)?.name ?? id).join(', ') || 'nobody'
  const what = one.ready ? `ready/${one.ready}` : one.panel ? (box.one('panel', one.panel)?.name ?? `panel/${one.panel}`) : one.card ? `card/${one.card}` : 'report'
  return `${one.name} (digest/${one.id}): ${what}, every ${one.every} at ${String(one.hour ?? 8).padStart(2, '0')}:00, ${one.file.toUpperCase()} to ${who}, ${one.on ? 'on' : 'off'}`
}

export function alarmSays(box: Box, one: Alarm): string {
  const who = one.to.map((id) => box.one('person', id)?.name ?? id).join(', ') || 'nobody'
  return `${one.name} (alarm/${one.id}): ${one.way} ${one.bound}${one.currency ? ` ${one.currency}` : ''}, tells ${who}${one.mail ? ' + email' : ''}, ${one.on ? (one.crossed ? 'on (crossed)' : 'on') : 'off'}`
}
