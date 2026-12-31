// origin: a partner's rules on our page. One paper held against the bank: what is said of it in one word and one line, on its row and on its own page.
import { Store } from 'lucide-react'
import { formatNumber } from '@siso-blocks/bos/ui'
import { useBox, usePeople } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import type { Tone } from '../base/model.ts'
import type { Paper, Piece } from './check.ts'
import { day, fill, useMoney, useT, type T } from './rec-say.ts'

export const paidOf = (one: Paper) => (!one.owes ? (one.diff && one.diff > 0 ? 'pBack' : 'pAll') : one.away ? 'pAway' : one.owes < one.worth ? 'pPart' : 'pNone')
/** What it was paid by: the ways money came, and what stood in the place of money. */
export const waysSay = (t: T, one: Paper) => [...one.ways.map((each) => t[each]), ...new Set(one.pieces.flatMap((each) => (each.none ? t[`is_${each.none}`] : [])))].join(' + ')
/** Where the money came to: an account, a till, or the word of somebody. */
export function placeSays(t: T, one: Paper, name: (id: string) => string, account: (id: string) => string = () => t.byBank) { const place = one.place; return !place ? '' : place.by === 'carrier' ? place.holder : place.by === 'bank' ? account(place.account) : place.by === 'till' ? place.till : fill(t.byOdd, { who: name(place.odd.by) }) }
const OPEN = { unpaid: 'sUnpaid', part: 'sPart', way: 'sSoon', till: 'sTill', soon: 'sSoon', bank: 'sLost' } as const
/** The one word for how it stands, and how loud: only what a hand has to put right is said in colour. */
export const stateOf = (one: Paper): { key: (typeof OPEN)[keyof typeof OPEN] | 'sGuess' | 'sOdd' | 'sDone'; tone?: Tone } => (one.state === 'guess' ? { key: 'sGuess', tone: 'action' } : one.state === 'odd' ? { key: 'sOdd' } : one.state === 'done' ? { key: 'sDone' } : one.because === 'bank' ? { key: 'sLost', tone: 'crit' } : { key: OPEN[one.because!] })

/** Why it stands so: the line it looks like, who has the money, whose word it is, or where it came to. */
export function useWhy() {
  const t = useT(), money = useMoney(), people = usePeople(), box = useBox()
  return (one: Paper): string => {
    const ties = one.guess?.guess.acts.filter((act) => act.do === 'tie' || act.do === 'pay').length ?? 0
    if (one.guess) return fill(ties > 1 ? t.withOthers : t.from, { d: day(one.guess.entry.on), v: money(Math.abs(one.guess.entry.cents), one.currency), n: formatNumber(ties) })
    if (one.because === 'way' && one.away) return one.away.holder ? fill(t.heldBy2, { v: one.away.holder }) : t.transferAway
    if (one.because === 'unpaid' || one.because === 'part') return fill(t.toPay, { v: money(one.owes, one.currency) })
    if (one.because) return one.because === 'till' ? t.whyTill : one.because === 'soon' ? t.whySoon : t.whyBank
    if (!one.place && one.pieces.some((each) => each.none)) return t.noMoney
    return placeSays(t, one, (id) => people.get(id)?.name ?? '', (id) => box.one('account', id)?.name ?? t.byBank)
  }
}
export function StateSays({ one }: { one: Paper }) { const t = useT(), why = useWhy(), { key, tone } = stateOf(one); return <Two top={<span className={tone === 'crit' ? 'text-crit' : tone === 'action' ? 'ws-rec-new' : 'ws-rec-calm'}>{t[key]}</span>} under={why(one)} /> }
/** Who it was for, with their letters; at the counter nobody has a name, so the number stands for it. */
export function Whose({ one }: { one: Paper }) { const t = useT(), said = `${day(one.day)} · ${t[one.sold]}`; return one.who ? <Two who={one.who} top={one.who} under={`${one.number} · ${said}`} /> : <Two mark={<Store />} top={one.number || t.walkIn} under={said} /> }
/** What shows one payment, in words. */
export function pieceSays(t: T, one: Piece, name: (id: string) => string, account: (id: string) => string): string {
  const { shown } = one
  return !shown ? (one.none ? t.noMoney : one.counts ? t.whyTill : t.whyBank) : shown.by === 'carrier' ? `${shown.holder}, ${day(shown.day)}` : shown.by === 'bank' ? `${account(shown.account)}, ${day(shown.day)}` : shown.by === 'till' ? `${shown.till}, ${day(shown.day)}` : `${fill(t.byOdd, { who: name(shown.odd.by) })}: ${shown.odd.why}`
}
