// Translate the active filters into an order query and a reconciled series.
import { numberSeries } from '@siso-blocks/bos/ui'
import type { BoardFilter, Question } from '../base/model.ts'
import { withFilter, type Answer } from './facts.ts'

export function salesAsk(filter: BoardFilter): Question {
  return withFilter({ of: 'orders', figure: 'total', by: 'channel', only: { days: 30 } }, filter)
}

export function salesSeries(answer: Answer) {
  // Keep integer minor units while indexing. A credit or mixed currency needs the original signed report.
  if (answer.all === null || answer.others || answer.overlap || !answer.facts.length || answer.facts.some(f => f.n < 0 || !f.day)) return
  const parts = answer.dots.map(({ key, label }, i) => ({ id: key, label, colour: i === 5 ? 'var(--sys-crit)' : `var(--sys-series-${i % 5 + 1})` }))
  if (answer.facts.some(f => !parts.some(part => part.id === f.keys[0]))) return
  return numberSeries(answer.facts, parts, f => ({ part: f.keys[0]!, day: f.day!, value: f.n }), Math.round(answer.all * answer.unit.scale))
}
