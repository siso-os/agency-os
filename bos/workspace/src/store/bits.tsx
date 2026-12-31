// origin: a partner's screen, taken over as code and set on the box. What the pages of the store draw the same way.
import { formatNumber, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import type { StoreSlip } from '../base/model.ts'
import { useHouse } from '../base/box.ts'
import { minor } from '../money/sums.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { isHanded, type Wrong } from './slips.ts'
import type { Stock } from './use.ts'
import { fill, type Said } from './words.ts'

export { Two } from '../base/list.tsx'
export const pictureOf = (stock: Stock, row: string) => stock.byId.get(row)?.thing.pictures[0] ?? ''
export const dayOf = (day: string) => new Intl.DateTimeFormat(intlLocale(getLocale()), { day: '2-digit', month: '2-digit', year: 'numeric' }).format(dayAt(day))
export const timeOf = (at: number) => `${new Intl.DateTimeFormat(intlLocale(getLocale()), { hour: '2-digit', minute: '2-digit' }).format(at)} ${dayOf(dayKey(at))}`
/** "3 differ": one form for one, the other for more. */
export const many = (n: number, said: string) => { const [one, more = one] = said.split('|'); return fill((n === 1 ? one : more)!, { n: formatNumber(n) }) }
export const signed = (n: number) => (n > 0 ? `+${formatNumber(n)}` : n < 0 ? `−${formatNumber(-n)}` : '0')
export function Sum({ cents }: { cents?: number }) { const house = useHouse(); return <>{cents === undefined ? '—' : minor(cents, house.currency, true)}</> }
export function wrongSays(t: Said, { why, line, free }: Wrong): string {
  const n = line?.words ?? ''
  return { empty: t.wEmpty, number: fill(t.wNumber, { n }), few: fill(t.wFew, { n, f: formatNumber(free ?? 0) }), same: t.wSame, who: t.wWho, pieces: fill(t.wPieces, { n }), owed: fill(t.wOwed, { n }), gone: fill(t.wGone, { n }), moved: fill(t.wMoved, { n }), state: t.wState }[why]
}
export const kindSays = (t: Said, slip: Pick<StoreSlip, 'do' | 'why'>) => (slip.do === 'count' ? t.count : slip.do === 'carry' ? t.carry : slip.why === 'back' ? t.supplier : slip.why === 'own' ? t.own : t.waste)
export function StateOf({ slip, t }: { slip: StoreSlip; t: Said }) { return slip.state === 'draft' ? <span className="text-warn">{isHanded(slip) ? t.handed : slip.handed?.back ? t.again : t.draft}</span> : slip.state === 'sent' ? <span className="text-warn">{t.sent}</span> : slip.state === 'off' ? <span className="text-muted-foreground">{t.off}</span> : slip.do === 'carry' ? <span className="text-muted-foreground">{t.arrived}</span> : null }
