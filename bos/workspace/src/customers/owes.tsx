// origin: siso build. What a customer owes, drawn one way wherever it stands: owed now, and ordered but not paid yet, each sum with its own words beside it.
// Nothing owed is a quiet nought under the column's name, and on a phone, where no column has a name, it is said in words. A dash is said only of what whoever looks may not see.
import { useHouse } from '../base/box.ts'
import { OWED, useClosed } from '../roles/sees.ts'
import { exact } from '../till/said.ts'
import { factsOf, lateWords, owesWords, type Stand } from '../order-rules/index.ts'
import './owes.css'

/** Whether whoever looks sees every paper these sums are made of. A sum of a part of them is as false as a nought. */
export const useSeesOwed = () => !useClosed(OWED, true)
/** What everybody bought together is what the shop takes: for whoever reads that on the page of numbers. */
export const useSeesTakings = () => !useClosed(['order'], 'money')

/** `row`: in a table, one line for each. `end`: at the end of an answer or a row on a phone, the words under the sum. `start`: under a name. */
export function Owes({ stands, at = 'row', quiet = false }: { stands: ReadonlyMap<string, Stand>; at?: 'row' | 'start' | 'end'; /** Nothing owed says nothing at all. */ quiet?: boolean }) {
  const { lang, currency } = useHouse(), sees = useSeesOwed(), facts = sees ? factsOf(stands) : []
  if (!sees) return quiet ? null : <span className="ws-cust-owes" data-owes="unknown" title={owesWords('unknown', lang)}><span aria-hidden="true">–</span><span className="sr-only">{owesWords('unknown', lang)}</span></span>
  if (!facts.length) return quiet ? null : <span className="ws-cust-owes" data-owes="none"><span>{exact(0, currency)}</span><small>{owesWords('none', lang)}</small></span>
  return (
    <span className="ws-cust-owes" data-at={at}>
      {facts.flatMap((one) => [
        <span key={`${one.is} ${one.currency}`} data-owes={one.is} data-late={one.late > 0 || undefined}>
          <small>{owesWords(one.old && one.old === one.cents ? 'oldAll' : one.is, lang).toLowerCase()}{one.late > 0 && one.late < one.cents ? `, ${lateWords(exact(one.late, one.currency), lang)}` : ''}</small> <b>{one.sum}</b>
        </span>,
        // A part of the sum above it, and said as one, so that nobody adds the two.
        one.old && one.old < one.cents ? <span key={`old ${one.currency}`} data-owes="old"><small>{owesWords('oldPart', lang)}</small> <b>{exact(one.old, one.currency)}</b></span> : null,
      ])}
    </span>
  )
}
