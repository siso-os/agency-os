// origin: a partner's screen, taken over as code and set on the box. What the supplier pages draw the same way: who has a thing, how many, and what the best
// of them asks against what it cost.
import { formatCount } from '@siso-blocks/bos/ui'
import { sum } from '../base/money-say.ts'
import { useHouse } from '../base/box.ts'
import { against, dayOf, fill, leftWords, useT } from './say.ts'
import type { Good } from './work.ts'

/** An amount in the money of its list. Free of charge is how suppliers write "ask us". */
export function Amount({ cents, currency }: { cents?: number; currency: string }) { const t = useT(), house = useHouse(); return cents === undefined ? <span className="text-muted-foreground">—</span> : cents ? <>{sum(cents, currency, currency === house.currency)}</> : <span className="text-muted-foreground">{t.askPrice}</span> }
/** The first of those who have it, and how many more do. */
export function Who({ good, money }: { good: Good; money: boolean }) {
  const t = useT(), has = good.theirs.filter((one) => one.here && !one.old), first = has[0] ?? good.theirs[0], more = (has.length || good.theirs.length) - 1; if (!first) return null
  const rest = more > 0 ? <span className="whitespace-nowrap text-muted-foreground" title={has.length ? fill(t.moreWhy, { n: more }) : undefined}> {fill(t.more, { n: more })}</span> : null
  if (!has.length && first.here === false) return <span className="text-xs text-muted-foreground">{fill(t.outAt, { n: first.who })}{rest}</span>
  return <span className="min-w-0"><span className="break-words">{first.who}</span>{rest}{money && !first.old && first.line.price ? <span className="tabular-nums md:hidden"> · <Amount cents={first.line.price} currency={first.currency} /></span> : null}{money && good.vs !== undefined ? <span className="tabular-nums md:hidden"> · <Against vs={good.vs} /></span> : null}{first.old && first.lists[0]?.read ? <span className="whitespace-nowrap text-warn"> · {fill(t.oldSince, { d: dayOf(first.lists[0].read) })}</span> : null}</span>
}
/** How many the first of them has; nobody, and it is said how many lie here (unless `own` already shows that column on desk). */
export function Left({ good, own }: { good: Good; own?: boolean }) {
  const t = useT(), first = good.theirs.find((one) => one.here && !one.old)
  if (first) return <span className="font-medium">{leftWords(t, first.line)}</span>
  if (good.own && good.own > 0) return own ? <><span className="hidden text-muted-foreground md:inline">—</span><span className="font-medium md:hidden">{fill(t.ours, { n: formatCount(good.own) })}</span></> : <span className="font-medium">{fill(t.ours, { n: formatCount(good.own) })}</span>
  if (good.ask) return <span className="text-warn">{t.askFrom}</span>
  return <span className="text-muted-foreground">{good.theirs[0] ? leftWords(t, good.theirs[0].line) : t.out}</span>
}
export function Against({ vs }: { vs?: number }) { return vs === undefined ? <span className="text-muted-foreground">—</span> : <span className={vs > 0 ? 'text-crit' : vs < 0 ? 'text-ok' : ''}>{against(vs)}</span> }
