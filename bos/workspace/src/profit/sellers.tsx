// origin: siso build. Who sold what in a day, a week or a month, a row to each; and one of them alone, which is all that somebody who sells is shown of it.
import { useMemo, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, ShoppingBag } from 'lucide-react'
import { formatNumber, Switch } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Top } from '../base/list.tsx'
import type { Person } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { useMore } from '../goods/use.ts'
import { isOwner } from '../base/line.ts'
import { changeOf } from '../today/board.ts'
import { within, type Fact } from './earned.ts'
import { daySays, fill, useSum } from './say.ts'
import { placeOf, saysPlace, SPANS, sellersIn, type Sold } from './sellers.ts'
import { useS } from './sellers-say.ts'
import { useEarned } from './use.ts'
import { spanSays, useSellersFor, useSpan } from './use-span.ts'
import '../cash/cash.css'
import '../goods/goods.css'
import './profit.css'
import './sellers.css'

function When({ span, children }: { span: ReturnType<typeof useSpan>; children?: ReactNode }) {
  const s = useS()
  return <div className="ws-profit-when"><div className="ws-layers" role="group" aria-label={s.title}>{SPANS.map((one) => <button key={one} type="button" aria-pressed={span.is === one} onClick={() => span.set(one)}>{s[one]}</button>)}</div>
    <div className="ws-profit-step"><button type="button" aria-label={s.before} title={s.before} onClick={() => span.go(-1)}><ChevronLeft aria-hidden="true" /></button><b aria-live="polite">{spanSays(span)}</b><button type="button" aria-label={s.next} title={s.next} disabled={span.running} onClick={() => span.go(1)}><ChevronRight aria-hidden="true" /></button></div>{children}</div>
}
/** What stands under the figure: what was given off and came back, and how it stands beside the time before. */
function useLine() {
  const s = useS(), sum = useSum()
  return (one: Sold, was: number, span: ReturnType<typeof useSpan>) => { const change = changeOf(one.net, was); return [change ? fill(change > 0 ? (span.running ? s.more : s.wasMore) : span.running ? s.less : s.wasLess, { n: Math.abs(change), is: s[`is_${span.is}`] }) : '', one.off ? fill(s.offLine, { v: sum(one.off) }) : '', one.back ? fill(s.backLine, { v: sum(one.back) }) : ''].filter(Boolean).join(' · ') }
}
const many = (forms: string, n: number) => { const [some, one = some] = forms.split('|'); return fill((n === 1 ? one : some)!, { n }) }

export default function Sellers() {
  const box = useBox(), s = useS(), sum = useSum(), house = useHouse(), span = useSpan(), { facts, costs } = useEarned(), who = useSellersFor(), people = usePeople(), line = useLine(), me = useMe()
  const only = who === 'all' ? undefined : who, now = useMemo(() => sellersIn(facts, span.one, costs, only), [facts, span, costs, only]), was = useMemo(() => sellersIn(facts, span.before, costs, only).total.net, [facts, span, costs, only])
  const cells = (one: Sold) => <><strong data-less={one.net < 0 || undefined}>{sum(one.net)}</strong><span data-k={s.off}>{one.off ? sum(one.off) : '–'}</span>{costs ? <span data-k={s.earned}>{sum(one.earned!)}</span> : null}<em>{one.share === undefined ? '' : `${formatNumber(one.share)}%`}</em></>
  return <>
    <When span={span} />
    {now.rows.length ? <>
      <Top figure={sum(now.total.net)} says={s.net} line={line(now.total, was, span)} />
      <section className="ws-profit-list sl-list" data-costs={costs || undefined} aria-label={s.title}>
        <div aria-hidden="true"><span /><span>{s.sold}</span><span>{s.off}</span>{costs ? <span>{s.earned}</span> : null}<span>{s.share}</span></div>
        <ul>{now.rows.map((one) => { const person = people.get(one.id); return <li key={one.id}><a href={to('people', one.id, 'sales')}><span className="ws-profit-name" data-face="">{person ? <Who person={person} size={40} /> : <Face name="?" size={40} />}<b>{person?.name ?? s.nobody}</b><small>{[many(s.sales, one.sales), costs && one.blind ? fill(s.blind, { v: sum(one.blind) }) : ''].filter(Boolean).join(' · ')}</small></span>{cells(one)}</a></li> })}
          <li data-sum=""><div><span className="ws-profit-name"><b>{s.all}</b><small>{[many(s.sales, now.total.sales), costs && now.total.blind ? fill(s.blind, { v: sum(now.total.blind) }) : ''].filter(Boolean).join(' · ')}</small></span>{cells({ ...now.total, share: undefined })}</div></li></ul>
      </section>
    </> : <Nothing under scene="team-table" title={s.none} line={span.running ? s.noneLine : undefined} />}
    {isOwner(me) ? <section className="sl-sets"><h3>{s.sets}</h3><div><Switch label={s.own} checked={!!house.sellers} onCheckedChange={(on: boolean) => box.patch('house', 'house', { sellers: on ? 'own' : undefined })} /><small>{s.ownLine}</small></div>{house.sellers ? <div><Switch label={s.place} checked={house.sellers === 'place'} onCheckedChange={(on: boolean) => box.patch('house', 'house', { sellers: on ? 'place' : 'own' })} /><small>{s.placeLine}</small></div> : null}</section> : null}
  </>
}
/** On somebody's own page: their sales alone, and where they stand when the house wants that. */
export function Seller({ person, report }: { person: Person; /** It is the page of the report itself, and nothing lies above it. */ report?: boolean }) {
  const box = useBox(), s = useS(), sum = useSum(), me = useMe(), span = useSpan(), { facts, costs } = useEarned(), who = useSellersFor(), line = useLine(), mine = me.id === person.id, may = who === 'all' || who.has(person.id)
  const own = useMemo(() => new Set([person.id]), [person.id]), now = sellersIn(facts, span.one, costs, own), was = sellersIn(facts, span.before, costs, own).total.net, place = may && (who === 'all' || (mine && saysPlace(box, me))) ? placeOf(sellersIn(facts, span.one, false).rows, person.id) : undefined
  const some = useMemo(() => { const by = new Map<string, Fact[]>(); for (const one of within(facts, span.one.from, span.one.until)) if (one.seller === person.id) { const key = `${one.of} ${one.id}${one.back ? ` ${one.day}` : ''}`, had = by.get(key); if (had) had.push(one); else by.set(key, [one]) } return [...by.values()].reverse() }, [facts, span, person.id]), { to: most, end } = useMore<HTMLLIElement>(some.length, `${span.is} ${span.one.from}`)
  return <div className="ws-sheet ws-profit sl-page">
    <Bar title={mine ? s.mine : fill(s.of, { who: called(person) })} say={s.title} {...(report ? {} : { back: who === 'all' ? { at: ['profit', 'sales', 'seller'], label: s.title } : { at: ['people', person.id], label: person.name } })} />
    {!may ? <Nothing under scene="road-map" title={s.gone} line={s.goneLine} /> : <>
      <When span={span} />
      {now.rows.length ? <>
        <Top figure={sum(now.total.net)} says={s.net} line={[place ? fill(s.at, { n: place.at, of: place.of }) : '', line(now.total, was, span), costs ? fill(s.earnedLine, { v: sum(now.total.earned!) }) : '', costs && now.total.blind ? fill(s.blind, { v: sum(now.total.blind) }) : ''].filter(Boolean).join(' · ')} />
        <section className="ws-profit-list" aria-label={s.their}><ul>{some.slice(0, most).map((one, n) => { const [first] = one, net = one.reduce((all, each) => all + each.net, 0), off = one.reduce((all, each) => all + (each.off ?? 0), 0); return <li key={first!.key} ref={n === most - 1 && most < some.length ? end : undefined}><a href={to(first!.of === 'order' ? 'orders' : 'money', first!.id)}><span className="ws-profit-name"><b>{first!.who || first!.number}</b><small>{[daySays(first!.day), first!.back ? s.back : first!.who ? first!.number : '', off > 0 ? fill(s.offLine, { v: sum(off) }) : ''].filter(Boolean).join(' · ')}</small></span><span>{sum(net)}</span></a></li> })}</ul></section>
      </> : <Nothing under scene="finding-nothing" title={s.none} line={span.running ? s.noneLine : undefined} />}
    </>}
  </div>
}
/** The way there from somebody's page: only when whoever looks may see it, and they sold something lately. */
export function SellerWay({ person }: { person: Person }) {
  const s = useS(), who = useSellersFor(), { facts } = useEarned(), sells = useMemo(() => facts.some((one) => one.seller === person.id), [facts, person.id])
  return sells && (who === 'all' || who.has(person.id)) ? <a href={to('people', person.id, 'sales')}><ShoppingBag aria-hidden="true" />{s.person}</a> : null
}
