// origin: siso build. Who hears of it when somebody asks for a budget or a closed month, and when it is answered; and the one word that a budget will run over.
import type { Box } from '../base/box.ts'
import { newId, type Budget, type Closing } from '../base/model.ts'
import { isOwner } from '../base/line.ts'
import { limitsOf, raises } from '../roles/rights.ts'
import { dayKey } from '../fields/values.ts'
import { minor } from '../money/sums.ts'
import { answerBudget, setBudget, tellBudgets } from './budgets.ts'
import { monthSays } from './closed.ts'
import { answerClose, askClose } from './closing.ts'
import { costsOf } from './costs.ts'
import { piecesOf, type Pieces } from './statement.ts'

/** Whoever keeps the books: the owners, and those whose role sees every bill. */
export const keepers = (box: Box): string[] => box.all('person').flatMap((one) => (!one.left && !one.off && !one.agent && (isOwner(one) || raises(limitsOf(box, one), one, 'entry')) ? [one.id] : []))
const SAYS = {
  en: { ask: 'asks to close {m}', yes: 'agreed, {m} is closed', no: 'sent {m} back: {y}', budget: 'asks for {v} for {c}', bYes: 'agreed to {v} for {c}', bNo: 'sent back the budget for {c}: {y}' },
  vi: { ask: 'đề nghị khoá sổ {m}', yes: 'đã duyệt, {m} đã khoá sổ', no: 'đã trả lại {m}: {y}', budget: 'đề nghị {v} cho {c}', bYes: 'đã duyệt {v} cho {c}', bNo: 'đã trả lại ngân sách {c}: {y}' },
}
function tell(box: Box, to: string[], what: keyof (typeof SAYS)['en'], by: Record<string, string>, on: { of: 'budget' | 'closing'; id: string }) {
  const lang = box.one('house', 'house')?.lang ?? 'en', words = SAYS[lang][what].replace(/\{(\w)\}/g, (all, key: string) => by[key] ?? all)
  for (const one of to) if (one !== box.me) box.put('notice', { id: newId(), to: one, by: box.me, at: Date.now(), words, on })
}
const month = (box: Box, id: string) => ({ m: monthSays(id, box.one('house', 'house')?.lang ?? 'en') }), cost = (box: Box, one: Budget, cents: number) => ({ c: costsOf(box).name(one.cost), v: minor(cents, box.one('house', 'house')!.currency, true, true) })

export const askToClose = (box: Box, all: Pieces, id: string, today: string) => box.together(() => { const said = askClose(box, all, id, today); if (typeof said !== 'string') tell(box, keepers(box), 'ask', month(box, id), { of: 'closing', id }); return said })
export const answerToClose = (box: Box, all: Pieces, id: string, yes: boolean, why = '') => box.together(() => { const was = box.one('closing', id), said = answerClose(box, all, id, yes, why); if (typeof said !== 'string' && was) tell(box, [(was as Closing).by], yes ? 'yes' : 'no', { ...month(box, id), y: why }, { of: 'closing', id }); return said })
export const sayBudget = (box: Box, at: string, id: string, cents: number, why?: string) => box.together(() => { const said = setBudget(box, at, id, cents, why); if (typeof said !== 'string' && said.asks) tell(box, box.all('person').flatMap((one) => (isOwner(one) && !one.left ? [one.id] : [])), 'budget', cost(box, said, said.asks.cents), { of: 'budget', id: said.id }); return said })
export const answerToBudget = (box: Box, id: string, yes: boolean, why = '') => box.together(() => { const was = box.one('budget', id)?.asks, said = answerBudget(box, id, yes, why); if (typeof said !== 'string' && was) tell(box, [was.by], yes ? 'bYes' : 'bNo', { ...cost(box, said, was.cents), y: why }, { of: 'budget', id }); return said })

/** Every so often, where the clock already looks: only when this month has a budget, and only when something was written since. */
const seen = new WeakMap<Box, string>()
export function watchBudgets(box: Box, now = Date.now()): void {
  const today = dayKey(now), own = box.all('budget').filter((one) => one.month === today.slice(0, 7) && one.cents !== undefined); if (!own.length) return
  const mark = `${today} ${own.map((one) => one.cents).join()} ${box.all('bill').reduce((n, one) => n + (one.state === 'paid' ? 1 : 0), 0)} ${box.all('drawer').reduce((n, one) => n + one.moves.length, 0)}`; if (seen.get(box) === mark) return
  seen.set(box, mark); tellBudgets(box, piecesOf(box).pieces, today)
}
