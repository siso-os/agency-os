// origin: a partner's screen, taken over as code and set on the box. What went in and what came back: by network and by advert over a time that is chosen,
// and by product over four weeks.
import { useMemo, useState } from 'react'
import { SegmentedControl, formatNumber, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { DataTable, EmptyLine, type DeskColumn } from '@siso-blocks/bos/desk'
import { Channels } from './channels.tsx'
import { useToday } from '../use.ts'
import { catalogue, linked } from './shopping.ts'
import { useBox } from '../../base/box.ts'
import { minor } from '../../money/sums.ts'
import { Top, Two } from '../../base/list.tsx'
import type { Advert } from '../../base/model.ts'
import type { Good } from '../../till/goods.ts'
import { Mark, TINT } from '../mark.tsx'
import { fill } from '../said.ts'
import { NAMED, useAdvertWords, type AdvertWords } from './said.ts'
import { addDays } from './stats.ts'
import { cameOf, lastDay, type Came } from './today.ts'
import { evenly, short } from './use-work.ts'

const added = (all: Came[]): Came => { const sum = (read: (one: Came) => number) => all.reduce((so, one) => so + read(one), 0), spent = sum((one) => one.spent), got = sum((one) => one.got), earned = sum((one) => one.earned); return { spent, got, earned, shown: sum((one) => one.shown), pressed: sum((one) => one.pressed), ...(got ? { each: spent / got } : {}), ...(spent && earned ? { back: earned / spent } : {}) } }
const ratio = (n: number | undefined) => (n === undefined ? '–' : new Intl.NumberFormat(intlLocale(getLocale()), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n))
/** The figures every table here has, in one order. */
const figures = <Row,>(t: AdvertWords, currency: string, rows: Row[], of: (one: Row) => Came): DeskColumn<Row>[] => { const each = evenly(rows.map((one) => of(one).each), currency), sums = evenly(rows.flatMap((one) => [of(one).spent, of(one).earned]), currency); return [
  { id: 'spent', header: t.spent, numeric: true, value: (one) => of(one).spent, cell: (one) => sums(of(one).spent) },
  { id: 'earned', header: t.earned, numeric: true, value: (one) => of(one).earned, cell: (one) => (of(one).earned ? sums(of(one).earned) : '–') },
  { id: 'back', header: t.back, numeric: true, phone: 'end', value: (one) => of(one).back ?? 0, cell: (one) => <b>{ratio(of(one).back)}</b> },
  { id: 'got', header: t.got, numeric: true, priority: 2, value: (one) => of(one).got, cell: (one) => formatNumber(Math.round(of(one).got)) },
  { id: 'each', header: t.each, numeric: true, priority: 3, value: (one) => of(one).each ?? 0, cell: (one) => (of(one).each === undefined ? '–' : each(of(one).each!)) },
] }
/** An advert by the network it runs on. */
export const Of = ({ one }: { one: Pick<Advert, 'net' | 'name'> }) => <span className="ws-mk-of"><Mark net={one.net} /><b title={one.name}>{one.name}</b></span>
export function Results({ adverts, currency, onOpen }: { adverts: Advert[]; currency: string; onOpen: (id: string) => void }) {
  const t = useAdvertWords(), [time, setTime] = useState<'7' | '28' | '90'>('28')
  const today = useToday()
  const { all, nets, sum } = useMemo(() => {
    const those = adverts.filter((one) => one.currency === currency), until = lastDay(those), from = until ? addDays(until, 1 - Number(time)) : '', mine = those.map((one) => ({ one, came: cameOf(one.days, from, until) })).filter(({ came }) => came.spent || came.got || came.earned).sort((a, b) => b.came.spent - a.came.spent)
    const groups = new Map<string, { net: Advert['net']; name: string; rows: Came[] }>()
    for (const { one, came } of mine) {
      const name = one.report?.platform ?? NAMED[one.net], key = one.net + '/' + name.toLowerCase()
      const group = groups.get(key) ?? { net: one.net, name, rows: [] as Came[] }
      group.rows.push(came)
      groups.set(key, group)
    }
    const nets = [...groups].map(([id, { net, name, rows }]) => ({ id, net, name, came: added(rows) }))
    return { all: mine, nets, sum: added(mine.map(({ came }) => came)) }
  }, [adverts, currency, time])
  return (
    <div className="ws-mk-res">
      <SegmentedControl label={t.period} value={time} onValueChange={(value) => setTime(value as typeof time)} options={[{ value: '7', label: t.d7 }, { value: '28', label: t.d28 }, { value: '90', label: t.d90 }]} />
      <Channels since={addDays(today, 1 - Number(time))} until={today} />
      {all.length ? <>
        <Top figure={short(sum.spent, currency)} says={fill(sum.earned ? t.spentIn : t.spentOnly, { time: t[`d${time}`], earned: short(sum.earned, currency) })} parts={nets.map(({ id, net, name, came }) => ({ id, sum: came.spent, shown: short(came.spent, currency), says: name, tone: TINT[net] }))} />
        {nets.length > 1 ? <section className="ws-mk-part"><header><h2>{t.byNet}</h2></header><DataTable label={t.byNet} maxHeight="none" memoryKey="adverts-nets" rows={nets} rowKey={(one) => one.id} columnFilters={false} columns={[{ id: 'net', header: t.network, value: (one) => one.name, cell: (one) => <span className="ws-mk-of"><Mark net={one.net} /><b>{one.name}</b></span> }, ...figures<(typeof nets)[number]>(t, currency, nets, (one) => one.came)]} empty={{ title: t.noneIn }} /></section> : null}
        <section className="ws-mk-part"><header><h2>{t.byAdvert}</h2></header><DataTable label={t.byAdvert} maxHeight="none" memoryKey="adverts-all" rows={all} rowKey={({ one }) => one.id} columnFilters={false} onOpen={({ one }) => onOpen(one.id)} columns={[{ id: 'name', header: t.advert, value: ({ one }) => one.name, cell: ({ one }) => <Of one={one} /> }, ...figures<(typeof all)[number]>(t, currency, all, (one) => one.came)]} empty={{ title: t.noneIn }} /></section>
        <p className="ws-mk-small">{t.backWhy}</p>
      </> : <EmptyLine>{t.noneIn}</EmptyLine>}
    </div>
  )
}
interface Sum { id: string; name: string; picture?: string; stock?: number; adverts: number; came: Came }
export function Products({ adverts: raw, goods, stock, currency, onOpen }: { adverts: Advert[]; goods: Good[]; /** What there is of a product, when somebody counts it. */ stock: ReadonlyMap<string, number>; currency: string; onOpen: (id: string) => void }) {
  const t = useAdvertWords()
  const box = useBox(), adverts = useMemo(() => linked(raw, catalogue(box)), [raw, goods, box])
  const { of, loose } = useMemo(() => {
    const those = adverts.filter((one) => one.currency === currency), until = lastDay(those), from = until ? addDays(until, -27) : '', by = new Map<string, Advert[]>(); for (const one of those) if (one.good) by.set(one.good, [...(by.get(one.good) ?? []), one])
    return { of: [...by].flatMap(([id, mine]): Sum[] => { const good = goods.find((one) => one.id === id); return good ? [{ id, name: good.name, ...(good.picture ? { picture: good.picture } : {}), ...(stock.has(id) ? { stock: stock.get(id)! } : {}), adverts: mine.length, came: added(mine.map((one) => cameOf(one.days, from, until))) }] : [] }).sort((a, b) => b.came.spent - a.came.spent), loose: those.filter((one) => !one.good || !goods.some((good) => good.id === one.good)).map((one) => ({ one, came: cameOf(one.days, from, until) })).sort((a, b) => b.came.spent - a.came.spent) }
  }, [adverts, goods, stock, currency])
  const unmatched = loose.filter(({ one, came }) => one.report?.item && came.spent)
  const unlinked = loose.filter(({ one }) => !one.report?.item)
  const only = (id: string) => adverts.filter((one) => one.good === id)
  return (
    <div className="ws-mk-res">
      <section className="ws-mk-part"><header><h2>{t.byProduct}</h2></header>{of.length ? <DataTable label={t.byProduct} maxHeight="none" memoryKey="adverts-products" rows={of} rowKey={(one) => one.id} columnFilters={false} onOpen={(one) => onOpen(only(one.id)[0]!.id)} columns={[{ id: 'name', header: t.product, value: (one) => one.name, cell: (one) => <Two top={one.name} picture={one.picture ?? ''} under={`${one.adverts === 1 ? t.advertOne : fill(t.adverts_, { n: one.adverts })}${one.stock === undefined ? '' : ` · ${t.stock} ${formatNumber(one.stock)}`}`} /> }, ...figures<Sum>(t, currency, of, (one) => one.came)]} empty={{ title: t.none }} /> : <EmptyLine>{t.unlinked}</EmptyLine>}</section>
      {unmatched.length ? <details className="ws-mk-part"><summary>{t.unmatched} · {minor(unmatched.reduce((sum, row) => sum + row.came.spent, 0), currency)}</summary>
        <p>{t.fix}</p><ul className="ws-mk-rows">{unmatched.map(({ one, came }) => <li className="ws-mk-out" key={one.id}><span><b>{one.report?.item}</b></span>{minor(came.spent, currency)}</li>)}</ul></details> : null}
      {unlinked.length ? <section className="ws-mk-part"><header><h2>{t.toLink}</h2></header><DataTable label={t.toLink} maxHeight="none" memoryKey="adverts-loose" rows={unlinked} rowKey={({ one }) => one.id} columnFilters={false} onOpen={({ one }) => onOpen(one.id)} columns={[{ id: 'name', header: t.advert, value: ({ one }) => one.name, cell: ({ one }) => <Of one={one} /> }, ...figures<(typeof loose)[number]>(t, currency, loose, (one) => one.came)]} empty={{ title: t.none }} /></section> : null}
    </div>
  )
}
