// origin: siso build. Pay that is owed and not paid yet, said beside the profit. A month's costs stand on the day they are paid, so until the wages went out
// its profit reads too well. Only for whoever may see what everybody earns.
import { useMemo } from 'react'
import { useAll, useBox } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { agreedIn, countMonth, monthOf, pays, runsOf, standsOf, useMoves, usePays } from '../pay/api.ts'
import { useHas } from '../modules.tsx'
import { monthOn, monthsIn, type Period } from './period.ts'
import { fill, periodSays, useSum } from './say.ts'

type Here = Parameters<typeof countMonth>[0]
const useWords = words(
  { note: '{p} pay still unpaid · {v} · excluded from profit' },
  { note: 'Lương {p} chưa trả · {v} · chưa tính vào lãi' },
)
/** What is still to be paid of one month, as the page of the pay has it: agreed and not paid, asked for, or what it counts to now. What was paid ahead or by
 *  the week is off it already (`PayLine.due`), so nothing here takes it off again. */
export function unpaidOf(here: Here, month: string): number {
  const open = runsOf(here, month).find((one) => one.state !== 'yes'), stands = standsOf({ agreed: agreedIn(here, month), open, count: countMonth(here, month, open?.once) })
  return stands.all - stands.paid
}
/** The months of a period whose pay is known or can be counted: every one that was written down, and after those the ones up to today. An old month nobody ever
 *  wrote down is from before the pay was kept here, and is no debt. */
export function monthsOwed(here: Here, one: Period, today: string): string[] {
  const now = monthOf(today), written = new Set(here.all('payrun').map((each) => each.month)), last = [...written].sort().at(-1) ?? '', from = monthOn(now, -1)
  return monthsIn(one).map((each) => each.id).filter((month) => month <= now && (written.has(month) || month >= from || (!!last && month > last)))
}
/** Nothing for whoever may not see the pay: not even that there is some. */
export function unpaidPay(here: Here, me: string, one: Period, today: string): number | undefined {
  return pays(here, me) ? monthsOwed(here, one, today).reduce((n, month) => n + unpaidOf(here, month), 0) : undefined
}

export function UnpaidPay({ one, today }: { one: Period; today: string }) { return usePays() ? <Note one={one} today={today} /> : null }
function Note({ one, today }: { one: Period; today: string }) {
  const box = useBox(), t = useWords(), sum = useSum(), moves = useMoves(), away = useAll('leave')
  const open = useMemo(() => monthsOwed(box, one, today).map((month) => ({ month, cents: unpaidOf(box, month) })).filter((each) => each.cents), [box, one.id, today, away, ...moves]), has = useHas()
  const cents = open.reduce((n, each) => n + each.cents, 0); if (!cents) return null
  const said = fill(t.note, { p: periodSays(one), v: sum(cents) })
  return <p className="ws-profit-unpaid" role="note">{has('pay') ? <a href={to('pay', open.at(-1)!.month)}>{said}</a> : said}</p>
}
