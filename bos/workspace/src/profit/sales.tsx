// origin: a partner's report, set on the box and drawn in our hand. What each thing, way of selling and seller earned: the sum, the list under it, and every
// sale behind a row of that list. Whoever may not see what things cost sees what was sold, and nothing that would give the cost away.
import { Suspense, useMemo } from 'react'
import { ChevronLeft, ShoppingBag } from 'lucide-react'
import { Face } from '@siso-blocks/bos'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { Who } from '../agents/face.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { late } from '../base/late.ts'
import { hrefOf } from '../base/links.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { formatNumber, formatShare, go, to } from '../base/words.ts'
import { Picture } from '../base/picture.tsx'
import { SalesViews } from '../books/views.tsx'
import { useMore } from '../goods/use.ts'
import { sellersBy } from '../came/brought.ts'
import { useSourceOf } from '../came/use.ts'
import { channelSays as wayIn, useCameWords } from '../came/words.ts'
import { useClosed } from '../roles/sees.ts'
import { BYS, heapsBy, sumUp, within, type By, type Fact, type Heap } from './earned.ts'
import { Big, CourseY, Pick, Under } from './parts.tsx'
import { asMuchOf, courseOf } from './period.ts'
import { channelSays, daySays, fill, monthShort, periodIn, useSum, useT } from './say.ts'
import { useSellersFor } from './use-span.ts'
import { useBooks, useCosts, useEarned, useGoods, usePeriod } from './use.ts'

const Sellers = late(() => import('./sellers.tsx'))
const FIRST: By[] = ['thing', 'channel', 'seller', 'source'], isBy = (said: string | undefined): said is By => BYS.includes(said as By)
/** Which heap a line belongs in, and how that heap is called. */
function useHeaps() {
  const t = useT(), c = useCameWords(), { lang } = useHouse(), goods = useGoods(), people = usePeople(), source = useSourceOf()
  return useMemo(() => ({
    of: (by: By) => (one: Fact): string => (by === 'thing' ? one.row ?? `~${one.words.trim()}` : by === 'group' ? (one.row ? goods(one.row)?.group ?? '' : '~') : by === 'brand' ? (one.row ? goods(one.row)?.brand ?? '' : '~') : by === 'channel' ? one.channel : by === 'seller' ? one.seller : by === 'source' ? source(one.id) || 'none' : one.id),
    name: (by: By, { id, facts: [first] }: Heap): { name: string; line?: string } => (by === 'thing' ? { name: goods(id)?.name || first!.words || t.work } : by === 'group' ? { name: id === '~' ? t.work : id || t.noGroup } : by === 'brand' ? { name: id === '~' ? t.work : id || t.noBrand } : by === 'channel' ? { name: channelSays(t, id) } : by === 'source' ? { name: wayIn(c, id === 'none' ? '' : id, lang) } : by === 'seller' ? { name: people.get(id)?.name || t.nobody } : { name: first!.who || first!.number, line: [first!.who ? first!.number : '', daySays(first!.day)].filter(Boolean).join(' · ') }),
    face: (by: By, { id, facts: [first] }: Heap, soon: boolean) => { const person = by === 'seller' ? people.get(id) : undefined; return by === 'thing' ? <Picture src={goods(id)?.picture} soon={soon} /> : person ? <Who person={person} size={40} /> : by === 'brand' || by === 'sale' ? <Face name={(by === 'sale' ? first!.who || first!.number : id) || '?'} size={40} /> : null },
  }), [t, c, lang, goods, people, source])
}

export function Sales({ path: [said, id] }: { path: string[] }) {
  const who = useSellersFor(), names = who === 'all' || who.size > 1
  if (said === 'seller' && id === undefined && names) return <><Which by="seller" names /><Suspense fallback={null}><Sellers /></Suspense></>
  return <Sold path={[said === 'seller' && !names ? 'thing' : said!, id!].filter((one) => one !== undefined)} names={names} />
}
/** By what the sales are heaped. By seller only for whoever may see what others sold. */
function Which({ by, names }: { by: By; names: boolean }) {
  const t = useT(), may = (one: By) => names || one !== 'seller', first = FIRST.filter(may)
  return <div className="ws-profit-tools"><div className="ws-layers" role="group" aria-label={t.by}>{[...first, ...(first.includes(by) ? [] : [by])].map((each) => <button key={each} type="button" aria-pressed={by === each} onClick={() => go('profit', 'sales', each)}>{t[each]}</button>)}</div>
    <MoreMenu label={t.more} items={BYS.filter((each) => !FIRST.includes(each)).map((each) => ({ id: each, label: `${t.by} ${t[each].toLowerCase()}`, onSelect: () => go('profit', 'sales', each) }))} /></div>
}
function Sold({ path: [said, id], names }: { path: string[]; names: boolean }) {
  const t = useT(), closed = useClosed(['order', 'bill'], true), sum = useSum(), when = usePeriod(), books = useBooks(), { facts, costs } = useEarned(), heaps = useHeaps(), by = isBy(said) ? said : 'thing', { one, before, today, running } = when
  const now = useMemo(() => within(facts, one.from, one.until), [facts, one]), was = useMemo(() => { const span = asMuchOf(before, one, today); return within(facts, span.from, span.until) }, [facts, before, one, today])
  const list = useMemo(() => heapsBy(now, heaps.of(by), costs), [now, heaps, by, costs]), open = id === undefined ? undefined : list.find((each) => each.id === id)
  if (closed) return <ClosedTop says={t.soldWord} of={closed} />
  if (id !== undefined) return <One names={names} by={by} id={id} heap={open} was={was.filter((each) => heaps.of(by)(each) === id)} />
  const all = sumUp(now, costs), then = sumUp(was, costs), points = courseOf(facts.map((each) => ({ day: each.day, cents: each.net - (costs && !each.blind ? each.cost ?? 0 : costs ? each.net : 0) })), one, before, today)
  return <>
    <Pick when={when}>{books ? <SalesViews at="sales" /> : null}</Pick>
    {now.length ? <>
      <Big name={costs ? t.earned : t.soldNet} cents={all.earned ?? all.net} was={then.earned ?? then.net} when={when} line={all.share === undefined ? t.without : all.share > 0 ? fill(t.keeps, { n: all.share }) : t.loses}>
        <CourseY key={one.id} points={points} label={t.line} names={{ now: periodIn(one, one), before: periodIn(before, one) }} format={sum} sayAt={(day) => (one.is === 'year' ? monthShort(day) : daySays(day))} ticks={(day, n) => (one.is === 'year' ? (n % 2 ? undefined : monthShort(day)) : one.is === 'quarter' ? (day.endsWith('-01') ? monthShort(day) : undefined) : n % 7 ? undefined : daySays(day))} />
      </Big>
      <Under all={[{ id: 'sold', name: t.soldWord, value: sum(all.sold), line: t.without }, { id: 'back', name: t.back, value: sum(all.back), line: all.sold ? formatShare(Math.round((all.back / all.sold) * 1000) / 10) : undefined }, ...(all.cost === undefined ? [] : [{ id: 'cost', name: t.cost, value: sum(all.cost) }]), ...(all.blind ? [{ id: 'blind', name: t.blind, value: sum(all.blind), line: t.blindWhy }] : []), ...(all.work ? [{ id: 'work', name: t.workCost, value: sum(all.work), line: t.workWhy }] : [])]} />
      <Which by={by} names={names} />
      <List key={`${by} ${one.id}`} by={by} list={list} heaps={heaps} costs={costs} />
    </> : <Nothing under scene="market-stall" title={t.none} line={running ? t.noneWhy : undefined} />}
  </>
}

function List({ by, list, heaps, costs }: { by: By; list: Heap[]; heaps: ReturnType<typeof useHeaps>; costs: boolean }) {
  const t = useT(), sum = useSum(), { to: most, end } = useMore<HTMLLIElement>(list.length, by), top = Math.max(1, ...list.map((one) => one.earned ?? one.net))
  return <div className="ws-profit-list" data-costs={costs || undefined}>
    <div aria-hidden="true"><span>{t[by]}</span><span>{t.netWord}</span>{costs ? <><span>{t.cost}</span><span>{t.gain}</span><span>{t.left}</span></> : null}</div>
    <ul>{list.slice(0, most).map((one, n) => { const { name, line } = heaps.name(by, one), face = heaps.face(by, one, n < 8), many = one.facts.reduce((all, each) => all + (each.back ? 0 : each.n), 0), back = many - one.n, value = one.earned ?? one.net; return (
      <li key={one.id} ref={n === most - 1 && most < list.length ? end : undefined}><a href={to('profit', 'sales', by, one.id)}>
        <span className="ws-profit-name" data-face={face ? '' : undefined}>{face}<b>{name}</b><small>{line ?? [fill(t.soldN, { n: formatNumber(many) }), back > 0 ? fill(t.backN, { n: formatNumber(back) }) : ''].filter(Boolean).join(' · ')}</small><i aria-hidden="true"><i style={{ inlineSize: `${Math.max(0, Math.min(100, (value / top) * 100))}%` }} /></i></span>
        <span data-k={t.netWord}>{sum(one.net)}</span>
        {costs ? <><span data-k={t.cost}>{one.net && (one.blind === one.net || one.work === one.net) ? '–' : sum(one.cost!)}</span><strong data-less={value < 0 || undefined}>{one.net && one.blind === one.net ? t.blind : sum(value)}</strong><em data-k={t.gain}>{one.share === undefined ? '' : formatShare(one.share)}</em></> : null}
      </a></li>) })}</ul>
  </div>
}

/** Of one seller, where it came from; of one source, who sold it. Each beside the time before. */
function Whence({ by, now, was }: { by: 'seller' | 'source'; now: Fact[]; was: Fact[] }) {
  const c = useCameWords(), sum = useSum(), { lang } = useHouse(), t = useT(), people = usePeople(), source = useSourceOf(), all = useMemo(() => sellersBy(now, was, source), [now, was, source])
  const rows = by === 'seller' ? (all[0]?.from ?? []).map((one) => ({ ...one, name: wayIn(c, one.id, lang) })) : all.map((one) => ({ id: one.seller, name: people.get(one.seller)?.name || t.nobody, net: one.net, was: one.was, orders: one.from.reduce((n, each) => n + each.orders, 0) }))
  return rows.length ? <section className="ws-profit-list" data-whence="" aria-label={by === 'seller' ? c.source : c.soldBy}>
    <div aria-hidden="true"><span>{by === 'seller' ? c.source : c.soldBy}</span><span>{t.netWord}</span><span>{c.was}</span></div>
    <ul>{rows.map((one) => <li key={one.id || '-'}><a href={to('profit', 'sales', by === 'seller' ? 'source' : 'seller', one.id || (by === 'seller' ? 'none' : ''))}><span className="ws-profit-name"><b>{one.name}</b><small>{`${one.orders} ${c.orders.toLowerCase()}`}</small></span><span data-k={t.netWord}>{sum(one.net)}</span><span data-k={c.was}>{sum(one.was)}</span></a></li>)}</ul>
  </section> : null
}
/** One row of the list, opened: its own sum, and the sales that add up to it. */
function One({ names, by, id, heap, was }: { names: boolean; by: By; id: string; heap: Heap | undefined; was: Fact[] }) {
  const t = useT(), box = useBox(), sum = useSum(), when = usePeriod(), costs = useCosts(), heaps = useHeaps(), facts = heap?.facts ?? [], { to: most, end } = useMore<HTMLLIElement>(facts.length, id)
  const name = heap ? heaps.name(by, heap) : undefined, then = sumUp(was, costs)
  return <>
    <nav className="ws-profit-up" aria-label={t.toAll}><a href={to('profit', 'sales', by)}><ChevronLeft aria-hidden="true" />{t.toAll}</a></nav>
    <Pick when={when} />
    {!heap ? <NotHere bare title={t.gone} back={['profit', 'sales', by]} backLabel={t.toAll} /> : <>
      <header className="ws-profit-one">{heaps.face(by, heap, true)}<h2>{name!.name}</h2>{by === 'sale' ? <a href={to(facts[0]!.of === 'order' ? 'orders' : 'money', id)}><ShoppingBag aria-hidden="true" />{facts[0]!.number}</a> : by === 'thing' && box.one('row', id) ? <a href={hrefOf(box, { of: 'row', id })}>{t.open}</a> : null}</header>
      <Big name={costs ? t.gain : t.soldNet} cents={heap.earned ?? heap.net} was={then.earned ?? then.net} when={when} line={heap.share === undefined ? undefined : heap.share > 0 ? fill(t.keeps, { n: heap.share }) : t.loses} />
      <Under all={[{ id: 'sold', name: t.soldWord, value: sum(heap.sold), line: t.without }, { id: 'back', name: t.back, value: sum(heap.back) }, ...(heap.cost === undefined ? [] : [{ id: 'cost', name: t.cost, value: sum(heap.cost) }]), ...(heap.blind ? [{ id: 'blind', name: t.blind, value: sum(heap.blind), line: t.blindWhy }] : []), ...(heap.work ? [{ id: 'work', name: t.workCost, value: sum(heap.work), line: t.workWhy }] : [])]} />
      {by === 'seller' || (by === 'source' && names) ? <Whence by={by} now={facts} was={was} /> : null}
      <section className="ws-profit-list" data-costs={costs || undefined} data-sales="" aria-label={t.rows}>
        <div aria-hidden="true"><span>{t.rows}</span><span>{t.soldWord}</span>{costs ? <><span>{t.cost}</span><span>{t.gain}</span><span>{t.left}</span></> : null}</div>
        <ul>{[...facts].reverse().slice(0, most).map((one, n) => <li key={one.key} ref={n === most - 1 && most < facts.length ? end : undefined}><a href={to(one.of === 'order' ? 'orders' : 'money', one.id)}>
          <span className="ws-profit-name"><b>{by === 'thing' ? one.who || one.number : one.words || one.number}</b><small>{[daySays(one.day), by === 'thing' && !one.who ? '' : one.number, one.back ? `${Math.abs(one.n)} ${t.returned}` : `× ${one.n}`].filter(Boolean).join(' · ')}</small></span>
          <span data-k={t.soldWord}>{sum(one.net)}</span>
          {costs ? <><span data-k={t.cost}>{one.blind || one.work ? '–' : sum(one.cost ?? 0)}</span><strong data-less={one.net - (one.cost ?? 0) < 0 || undefined}>{one.blind ? t.blind : sum(one.net - (one.cost ?? 0))}</strong><em data-k={t.gain}>{one.blind || one.work || one.net <= 0 ? '' : formatShare(Math.round(((one.net - (one.cost ?? 0)) / one.net) * 100))}</em></> : null}
        </a></li>)}</ul>
      </section>
    </>}
  </>
}
