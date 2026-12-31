// origin: a partner's report, its rules taken over and drawn in our own hand. Money that lies still, as a page of the stock: what all of it is worth in one
// figure, how much of that lies in each age, and the things that hold most of the old part, each with the one thing to do about it.
import { useMemo, useState } from 'react'
import { BadgePercent, PackageOpen, Truck, Undo2 } from 'lucide-react'
import { Button, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Top, type Part } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { go, to, when } from '../base/words.ts'
import { DealSheet } from '../goods-prices/deal.tsx'
import { Picture } from '../base/picture.tsx'
import { useMayChange } from '../goods/use.ts'
import { minor } from '../money/sums.ts'
import { choicesFor, shelfSummary, slipFor, stillIn, type Age, type Step, type Still } from './still.ts'
import { useStillT } from './still-words.ts'
import { hereIn, writeSlip } from './slips.ts'
import type { Stock } from './use.ts'
import { fill } from './words.ts'
import './still.css'

const TONES: Part['tone'][] = ['ok', 'info', 'warn', 'crit'], FEW = 12
const ICON = { sale: <BadgePercent aria-hidden="true" />, move: <Truck aria-hidden="true" />, back: <Undo2 aria-hidden="true" /> }

export default function StillPage({ stock, open, onClose }: { stock: Stock; open: boolean; onClose: () => void }) {
  const t = useStillT(); return <Opened open={open} onClose={onClose} title={t.title} description={t.line}>{open ? <Read stock={stock} /> : null}</Opened>
}
function Read({ stock }: { stock: Stock }) {
  const t = useStillT(), house = useHouse(), [age, setAge] = useState<Age>(), [many, setMany] = useState(FEW), [deal, setDeal] = useState<Still>(), { all, stores } = stock
  const { here, total: sum, ages, money } = useMemo(() => shelfSummary(all, stock.costs), [all, stock.costs])
  const rows = useMemo(() => stillIn(all, stores, age), [all, stores, age]), shown = (n: number) => (money ? minor(n, house.currency, true) : formatNumber(n)), of = (n: Age) => (money ? ages[n]!.cents : ages[n]!.n), says = [t.upTo30, t.upTo60, t.upTo90, t.over90]
  if (!here.length) return <Nothing scene="stock-room" title={t.noneAt} line={t.noneAtWhy} />
  return (
    <div className="sx-page">
      <Top figure={shown(money ? sum.value ?? 0 : sum.pieces)} says={fill(money ? t.says : t.saysFew, { n: shown(of(2) + of(3)) })} />
      <div className="sx-ages" role="group" aria-label={t.ages}>{says.map((word, n) => { const at = n as Age, all = of(0) + of(1) + of(2) + of(3); return (
        <button key={word} type="button" data-tone={TONES[n]} aria-pressed={age === at} onClick={() => { setMany(FEW); setAge(age === at ? undefined : at) }}><i aria-hidden="true"><b style={{ inlineSize: `${all ? Math.max(of(at) ? 1.5 : 0, (of(at) / all) * 100) : 0}%` }} /></i><span>{word}</span><strong>{shown(of(at))}</strong></button>
      ) })}</div>
      <section className="sx-list" aria-label={age === undefined ? t.over : says[age]}>
        <h2>{age === undefined ? t.over : says[age]}<small>{formatNumber(rows.length)}</small></h2>
        {rows.length ? <ul>{rows.slice(0, many).map((each) => <Line key={each.one.id} each={each} stock={stock} money={money} shown={shown} onDeal={() => setDeal(each)} />)}</ul> : <Nothing card="mouse-shelves-box" scene="all-done" under title={age === undefined ? t.fine : t.noneThat} line={age === undefined ? t.fineWhy : undefined} />}
        {rows.length > many ? <Button variant="ghost" onClick={() => setMany(rows.length)}>+ {formatNumber(rows.length - many)}</Button> : null}
      </section>
      <DealSheet some={deal ? [deal.one.thing] : []} open={!!deal} onClose={() => setDeal(undefined)} />
    </div>
  )
}
function Line({ each, stock, money, shown, onDeal }: { each: Still; stock: Stock; money: boolean; shown: (n: number) => string; onDeal: () => void }) {
  const box = useBox(), t = useStillT(), house = useHouse(), may = useMayChange(), { toast } = useToast(), { one, deal } = each, field = one.thing.table.sell?.price
  const { first, others } = choicesFor(each, !!field && may(one.thing.table, one.thing.row, field), stock.may)
  const word = (step: Step) => (step === 'move' ? fill(t.move, { p: each.to?.name ?? '' }) : step === 'back' ? t.back : t.sale)
  const run = (step: Step) => {
    if (step === 'sale') { onDeal(); return }
    const draft = slipFor(each, step, step === 'move' ? t.noteMove : t.noteBack, (store) => Math.max(0, hereIn(box, one.id, store, true) ?? 0)); if (!draft) { toast({ type: 'error', title: t.kept }); return }
    const slip = writeSlip(box, draft); toast({ type: 'success', title: fill(t.drafted, { n: slip.number }), description: t.draftWhy, action: { label: t.see, onClick: () => go('stock', 'slip', slip.id) } })
  }
  return (
    <li>
      <a href={to('goods', one.id)}><Picture src={one.thing.pictures[0]} /><span><b>{one.name}</b><small>{fill(each.n === 1 ? t.one : t.lain, { n: formatNumber(each.n), d: formatNumber(one.days ?? 0) })}{one.month ? <> · {fill(t.sold, { n: formatNumber(one.month) })}</> : null}</small></span></a>
      {money ? <strong title={one.unpriced ? t.someNoCost : undefined} data-part={one.unpriced || each.cents === undefined || undefined}>{each.cents === undefined ? t.noCost : shown(each.cents)}</strong> : null}
      <div>{first ? <Button size="sm" variant="outline" onClick={() => run(first)}>{ICON[first]}{word(first)}</Button> : deal ? <span className="sx-deal">{fill(t.onSale, { p: minor(deal.cents, one.thing.currency, one.thing.currency === house.currency), d: when(deal.until - 1) })}</span> : null}
        <MoreMenu label={`${t.more}: ${one.name}`} items={[...others.map((step) => ({ id: step, label: step === 'back' && each.who ? fill(t.backTo, { p: each.who }) : word(step), icon: ICON[step], onSelect: () => run(step) })), { id: 'open', label: t.openIt, icon: <PackageOpen aria-hidden="true" />, onSelect: () => go('goods', one.id) }]} /></div>
    </li>
  )
}
