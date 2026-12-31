// origin: a partner's screen, taken over as code and set on the box. What the buying pages draw the same way: the word for a
// purchase that is not in, and the request to pay it stands in.
import type { Buy } from '../base/model.ts'
import { to } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import type { Ask } from './owed.ts'
import { useT } from './say.ts'

export { Two } from '../base/list.tsx'
export function State({ buy }: { buy: Buy }) { const t = useT(); return buy.state === 'draft' ? <span className="text-warn">{t.draft}</span> : buy.state === 'off' ? <span className="text-muted-foreground">{t.off}</span> : null }
/** The request that waits, or those that paid, each a way to it. `text`: only said, where the whole row opens something else. */
export function Asks({ asks, text }: { asks: readonly Ask[]; text?: boolean }) {
  const t = useT(), has = useHas(), says = (one: Ask) => (one.state === 'paid' ? t.paidBy : one.state === 'agreed' ? t.agreed : t.asked)
  return asks.map((one) => (text || !has('money') ? <small key={one.bill} className="ws-buy-ask" data-state={one.state}>{says(one)}</small> : <a key={one.bill} href={to('money', one.bill)} className="ws-buy-ask" data-state={one.state}>{says(one)}</a>))
}
