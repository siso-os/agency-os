// origin: siso build. What was agreed with this customer, on their own page: five lines, each opening the one thing it speaks of.
import { Suspense, type ComponentProps } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { late } from '../base/late.ts'
import { go, to } from '../base/words.ts'
import { shortDay } from '../debts/say.ts'
import { dayKey } from '../fields/values.ts'
import { exact, numbered } from '../till/said.ts'
import { pagesOf } from '../customers/join.ts'
import { sidesOf } from './offset.ts'
import { accordFor, groupFor, termFor } from './price.ts'
import { fill, useT } from './say.ts'
import { useFirmT } from './firm-say.ts'
import { whoLines } from './who.ts'
import { setBuyer } from './set.ts'
import './trade.css'

const Late = late(() => import('./sheets.tsx').then((one) => ({ default: one.Sheets })))
export const Sheet = (props: ComponentProps<typeof Late>) => <Suspense fallback={null}><Late {...props} /></Suspense>
/** The addresses beside a customer that are ours. */
export const ATS = ['kind', 'people', 'sent', 'partner', 'firm', 'terms', 'agreement', 'places', 'page', 'setoff', 'look'] as const
export type At = (typeof ATS)[number]
export const isAt = (at: string | undefined): at is At => ATS.includes(at as At)

/** Who they are, for every customer: what kind, their people, who sent them. */
export function WhoPart({ row }: { row: string }) {
  const box = useBox(), t = useFirmT(); useAll('buyer')
  return <section className="ws-trade-part"><h2>{t.who}</h2><ul>{whoLines(box, t, row).map(([at, name, value, more, short]) => <li key={at}><a href={to('customers', row, at)}><span>{name}</span><span><b>{value}</b>{more ? <small data-short={short || undefined}>{more}</small> : null}</span><ChevronRight aria-hidden="true" /></a></li>)}</ul></section>
}
export function TradePart({ row, write }: { row: string; write: boolean }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), buyer = useAll('buyer').find((one) => one.id === row), accords = useAll('accord').filter((one) => one.row === row), sets = useAll('offset').filter((one) => pagesOf(box, row).has(one.row)); useAll('bill'); useAll('payment'); useAll('order'); useAll('buy')
  if (!buyer && !accords.length) return write ? <section className="ws-trade-part"><h2>{t.part}</h2><Button size="sm" variant="outline" onClick={() => { setBuyer(box, row, {}); go('customers', row, 'terms') }}>{t.begin}</Button></section> : null
  const today = dayKey(Date.now()), group = groupFor(box, row, today), term = termFor(box, row, today), now = accordFor(box, row, today), last = accords.sort((a, z) => z.at - a.at)[0], shown = accords.find((one) => one.state === 'sent' || one.state === 'asks' || one.state === 'draft') ?? now ?? last, many = buyer?.places?.length ?? 0, sides = buyer?.seller ? sidesOf(box, row, buyer.seller, currency, today) : undefined, waits = sets.some((one) => one.state === 'asks' || one.state === 'undo')
  const says = { accord: t.byAccord, own: '', group: t.byGroup, house: t.byHouse }
  const lines: [At, string, string, string][] = [
    ['terms', t.price, group ? (Number(group.less) ? fill(t.less, { group: group.name, n: group.less }) : group.name) : t.list, [term.days ? fill(t.days, { n: numbered(term.days) }) : t.atOnce, term.says ? says[term.says] : ''].filter(Boolean).join(', ')],
    ['agreement', t.accord, shown ? t[`a_${shown.state}`] : t.accordNone, shown ? `${shown.number}, ${fill(t.until_, { day: shortDay(shown.until) })}` : ''],
    ['places', t.places, many ? (many === 1 ? t.placeOne : fill(t.placeMany, { n: numbered(many) })) : t.placesNone, ''],
    ['page', t.page, buyer?.page ? t.pageOn : t.pageOff, ''],
    ...(sides ? [['setoff', t.offset, waits ? t.offWaits : `${t.weOwe} ${exact(sides.ours, currency)}`, waits ? '' : `${t.theyOwe} ${exact(sides.theirs, currency)}`] as [At, string, string, string]] : []),
  ]
  return <section className="ws-trade-part"><h2>{t.part}</h2><ul>{lines.map(([at, name, value, more]) => <li key={at}><a href={to('customers', row, at)}><span>{name}</span><span><b>{value}</b>{more ? <small>{more}</small> : null}</span><ChevronRight aria-hidden="true" /></a></li>)}</ul></section>
}
