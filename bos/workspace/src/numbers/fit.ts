// origin: siso build. Which drawing says an answer best, which others fit it too, and the questions worth asking of what is there.
import type { Box } from '../base/box.ts'
import type { Card, Drawn, Question, Table } from '../base/model.ts'
import { answerTo, averages, datesOf, figuresIn, partsIn, refuseAsk, type Answer } from './facts.ts'
import { figureOf } from './names.ts'

/** The drawings that tell the truth about this answer, the best first. */
export function fits(answer: Answer): Drawn[] {
  const { ask, step, dots, lines, overlap, pivot } = answer, average = averages(ask), full = dots.filter((one) => one.value), positive = dots.every((one) => (one.value ?? 0) >= 0)
  if (ask.then && pivot) {
    return ['pivot', 'table', ...(dots.length > 0 ? (['lying'] as const) : []), 'number', 'list']
  }
  if (step) {
    if (lines.length > 1) {
      const both = figureOf(ask) === 'both', adds = !average && !both && !overlap && !answer.stands && lines.every((one) => one.dots.every((dot) => (dot.value ?? 0) >= 0))
      return [
        ...(both ? (['bars', 'lines'] as const) : adds ? (['stack', ...(lines.length > 2 && dots.length > 5 ? (['stream'] as const) : []), 'lines'] as const) : (['lines'] as const)),
        ...(lines.length <= 3 && !both ? (['bars'] as const) : []),
        ...(dots.length > 1 ? (['slope'] as const) : []),
        ...(pivot ? (['pivot'] as const) : []),
        'table',
        'list',
      ]
    }
    const flows = average || answer.stands || dots.length > 16
    return [...(flows ? (['line', 'bars'] as const) : (['bars', 'line'] as const)), 'number', ...(step === 'day' && positive && !average && !answer.stands ? (['year'] as const) : []), 'table', 'list']
  }
  if (!ask.by && !dots.length) return ['number', ...(ask.figure && answer.facts.length > 5 ? (['spread'] as const) : []), 'table', 'list']
  const parts = positive && !average && !overlap && full.length > 1, spread = ask.of === 'table' && !!ask.figure && answer.facts.length > 7 && full.length <= 8, few = parts && full.length <= 5
  return [
    ...(few && !dots[0]?.person ? (['ring', 'lying'] as const) : (['lying'] as const)),
    ...(few && dots[0]?.person ? (['ring'] as const) : []),
    ...(few ? (['hundred'] as const) : []),
    ...(parts && full.length > 3 ? (['nest'] as const) : []),
    ...(spread ? (['spread'] as const) : []),
    ...(spread && full.length > 1 && dots.some((one) => one.facts.length > 7) ? (['ridge'] as const) : []),
    'table',
    'number',
    'list',
  ]
}
export const drawnAs = (answer: Answer, as?: Drawn): Drawn => { const all = fits(answer); return as && all.includes(as) ? as : all[0]! }

export interface Idea { ask: Question; as: Drawn }
const idea = (ask: Question, as: Drawn): Idea => ({ ask, as })
/** Questions worth asking of a table, by what it has: how many of each, what they come to, and how that goes over time. */
export function ideasOf(box: Box, table: Table, view?: string): Idea[] {
  const at: Question = { of: 'table', table: table.id, ...(view ? { view } : {}) }, parts = partsIn(table), state = parts.find((one) => one.type === 'choice'), who = parts.find((one) => one.type === 'person'), rest = parts.filter((one) => one !== state && one !== who), when = datesOf(table)[0]?.id ?? 'made', figures = figuresIn(table).filter((one) => one.type !== 'percent'), share = table.fields.find((one) => one.type === 'percent'), out: Idea[] = [], [first] = figures
  if (first) out.push(idea({ ...at, figure: first.id, date: when, step: 'month' }, 'number'))
  if (state) out.push(idea({ ...at, by: state.id }, 'ring'))
  if (first && state) out.push(idea({ ...at, figure: first.id, by: state.id }, 'lying'))
  if (first && state && who) out.push(idea({ ...at, figure: first.id, by: state.id, then: who.id }, 'pivot'))
  if (first) out.push(idea({ ...at, figure: first.id, date: when, step: 'month' }, 'bars'))
  out.push(idea({ ...at, date: when, step: 'week' }, first ? 'line' : 'bars'))
  if (who) out.push(idea({ ...at, by: who.id }, 'lying'))
  if (state) out.push(idea({ ...at, by: state.id, date: when, step: 'week' }, 'stack'))
  if (share) out.push(idea({ ...at, figure: share.id, average: true, ...(state ? { by: state.id } : {}) }, 'lying'))
  for (const one of rest.slice(0, 2)) out.push(idea({ ...at, ...(first ? { figure: first.id } : {}), by: one.id }, 'nest'))
  for (const one of figures.slice(1, 3)) out.push(idea({ ...at, figure: one.id, ...(state ? { by: state.id } : {}) }, state ? 'lying' : 'number'))
  if (first) out.push(idea({ ...at, figure: first.id }, 'spread'))
  return out
}
const READY: Record<Exclude<Question['of'], 'table'>, Idea[]> = {
  orders: [
    idea({ of: 'orders', figure: 'total', step: 'day', many: 30, compare: 'prev' }, 'number'),
    idea({ of: 'orders', figure: 'total', step: 'day', many: 30 }, 'line'),
    idea({ of: 'orders', figure: 'many', step: 'day', many: 30 }, 'bars'),
    idea({ of: 'orders', figure: 'total', calc: 'avg', step: 'day', many: 30 }, 'number'),
    idea({ of: 'orders', figure: 'total', by: 'channel' }, 'ring'),
    idea({ of: 'orders', figure: 'many', by: 'weekday', then: 'hour' }, 'pivot'),
    idea({ of: 'orders', figure: 'total', by: 'who' }, 'lying'),
  ],
  lines: [
    idea({ of: 'lines', figure: 'qty', step: 'day', many: 30 }, 'number'),
    idea({ of: 'lines', figure: 'total', by: 'product' }, 'lying'),
    idea({ of: 'lines', figure: 'total', by: 'group' }, 'ring'),
    idea({ of: 'lines', figure: 'total', by: 'group', then: 'channel' }, 'pivot'),
    idea({ of: 'lines', figure: 'qty', by: 'product' }, 'table'),
  ],
  buyers: [
    idea({ of: 'buyers', figure: 'many' }, 'number'),
    idea({ of: 'buyers', figure: 'repeat' }, 'number'),
    idea({ of: 'buyers', figure: 'spent', by: 'group' }, 'lying'),
    idea({ of: 'buyers', figure: 'owed', by: 'group' }, 'table'),
    idea({ of: 'buyers', figure: 'spent', by: 'channel' }, 'ring'),
  ],
  money: [
    idea({ of: 'money', figure: 'both', step: 'month' }, 'bars'),
    idea({ of: 'money', figure: 'in', step: 'month' }, 'number'),
    idea({ of: 'money', figure: 'left', step: 'month' }, 'bars'),
    idea({ of: 'money', figure: 'late', step: 'week' }, 'number'),
    idea({ of: 'money', figure: 'in', by: 'who' }, 'lying'),
    idea({ of: 'money', figure: 'out', by: 'who' }, 'nest'),
    idea({ of: 'money', figure: 'coming', step: 'week' }, 'line'),
    idea({ of: 'money', figure: 'out', step: 'month', by: 'who' }, 'stack'),
  ],
  payments: [
    idea({ of: 'payments', figure: 'net', step: 'day', many: 30 }, 'number'),
    idea({ of: 'payments', figure: 'in', by: 'way' }, 'ring'),
    idea({ of: 'payments', figure: 'in', by: 'shop', then: 'way' }, 'pivot'),
    idea({ of: 'payments', figure: 'in', step: 'day', many: 30 }, 'bars'),
    idea({ of: 'payments', figure: 'back', by: 'way' }, 'table'),
  ],
  stock: [
    idea({ of: 'stock', figure: 'qty', by: 'do' }, 'ring'),
    idea({ of: 'stock', figure: 'out', by: 'product' }, 'lying'),
    idea({ of: 'stock', figure: 'qty', by: 'shop', then: 'do' }, 'pivot'),
    idea({ of: 'stock', figure: 'qty', step: 'day', many: 30 }, 'bars'),
    idea({ of: 'stock', figure: 'value', by: 'shop' }, 'table'),
  ],
  hours: [
    idea({ of: 'hours', step: 'week' }, 'number'),
    idea({ of: 'hours', step: 'day', many: 21 }, 'bars'),
    idea({ of: 'hours', by: 'row', many: 30 }, 'ring'),
    idea({ of: 'hours', by: 'team', step: 'day', many: 21 }, 'stack'),
    idea({ of: 'hours', by: 'who', many: 30 }, 'lying'),
    idea({ of: 'hours', by: 'team', many: 30 }, 'hundred'),
  ],
  customers: [
    idea({ of: 'customers', figure: 'wait', step: 'day', many: 14 }, 'number'),
    idea({ of: 'customers', figure: 'wrote', step: 'day', many: 14 }, 'bars'),
    idea({ of: 'customers', figure: 'waiting' }, 'number'),
    idea({ of: 'customers', figure: 'wait', by: 'who' }, 'lying'),
    idea({ of: 'customers', figure: 'new', step: 'week' }, 'line'),
    idea({ of: 'customers', figure: 'wrote', by: 'wire' }, 'ring'),
  ],
  checks: [
    idea({ of: 'checks', figure: 'share', step: 'week' }, 'number'),
    idea({ of: 'checks', figure: 'share', by: 'list' }, 'lying'),
    idea({ of: 'checks', figure: 'done', step: 'day', many: 364 }, 'year'),
    idea({ of: 'checks', figure: 'done', step: 'week', by: 'list' }, 'stack'),
    idea({ of: 'checks', figure: 'share', step: 'week' }, 'line'),
  ],
  agents: [
    idea({ of: 'agents', figure: 'jobs', by: 'who' }, 'lying'),
    idea({ of: 'agents', figure: 'cost', step: 'week' }, 'number'),
    idea({ of: 'agents', figure: 'deeds', step: 'day', many: 14 }, 'bars'),
    idea({ of: 'agents', figure: 'cost', by: 'who' }, 'ring'),
  ],
}
export const mayAsk = (box: Box, ask: Question) => !refuseAsk(box, box.me, ask)
/** Every ready question that has something to say here and now, each drawing no more than fits it. */
export function readyFor(box: Box, of: Question['of'], table?: string, now = Date.now()): Idea[] {
  const one = of === 'table' ? box.one('table', table) : undefined, seen = new Set<string>()
  return (of === 'table' ? (one ? ideasOf(box, one) : []) : READY[of]).flatMap((each) => {
    const answer = mayAsk(box, each.ask) ? answerTo(box, each.ask, now) : null; if (!answer?.facts.length) return []
    if (answer.ask.by && answer.ask.step && answer.lines.length < 2) return []
    const as = drawnAs(answer, each.as), key = `${as} ${JSON.stringify(each.ask)}`; if (seen.has(key)) return []
    seen.add(key); return [{ ask: each.ask, as }]
  })
}
/** How much room a drawing likes. */
export const roomFor = (as: Drawn): Pick<Card, 'wide' | 'tall'> => (
  as === 'number' ? { wide: 3 }
    : as === 'pivot' || as === 'year' ? { wide: 12, ...(as === 'pivot' ? { tall: true } : {}) }
      : as === 'table' ? { wide: 6, tall: true }
        : ['ring', 'hundred', 'nest', 'ridge', 'spread', 'list', 'slope', 'lying'].includes(as) ? { wide: 4, tall: true }
          : { wide: 6 }
)
