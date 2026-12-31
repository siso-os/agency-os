// origin: a partner's report, taken over as code and drawn in our hand. What was spent and what it brought: by advert, link, channel and product. What nobody
// knows is a line like any other, always the last.
import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { MoreMenu, DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { SegmentedControl, formatNumber } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import type { Net } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { ClosedTop } from '../base/reading.tsx'
import { go } from '../base/words.ts'
import { NAMED } from '../marketing/adverts/said.ts'
import { addDays } from '../marketing/adverts/stats.ts'
import { lastDay } from '../marketing/adverts/today.ts'
import { evenly, short } from '../marketing/adverts/use-work.ts'
import { dayShort } from '../marketing/dates.ts'
import { Mark } from '../marketing/mark.tsx'
import { useEarned, useGoods, useToday } from '../profit/use.ts'
import { useClosed } from '../roles/sees.ts'
import { broughtBy, VIEWS, type Line, type View } from './brought.ts'
import type { Counts } from './source.ts'
import { useSources } from './use.ts'
import { channelSays, fill, useCameWords } from './words.ts'
import './came.css'

const TIMES = ['7', '28', '90'] as const
/** What adverts brought in is what orders and bills are worth: with a part of those it is a wrong figure for each advert too. */
export const useBroughtClosed = () => useClosed(['order', 'bill'], true)
export function BroughtTab({ onOpen }: { /** An advert was pressed. */ onOpen: (advert: string) => void }) {
  const t = useCameWords(), closed = useBroughtClosed(), box = useBox(), house = useHouse(), adverts = useAll('advert'), orders = useAll('order'), routes = useAll('route'), { facts, costs } = useEarned(), goods = useGoods(), today = useToday(), [view, setView] = useState<View>('advert'), [time, setTime] = useState<(typeof TIMES)[number]>('28'), [counts, setCounts] = useState<Counts>('last'), { of } = useSources(counts), { currency } = house
  const got = useMemo(() => broughtBy({ facts, orders, adverts, route: (id) => box.one('route', id), from: of, since: addDays(today, 1 - Number(time)), until: today, currency, costs }, view), [facts, orders, adverts, routes, of, time, today, view, currency, costs, box]), { lines, all, unknown, open } = got
  const until = lastDay(adverts.filter((one) => !one.off && one.currency === currency)), late = until && until < addDays(today, -1), sums = evenly(lines.flatMap((one) => [one.net, one.spent, one.left]), currency), money = (n: number) => short(n, currency)
  /** What a line is called, and what stands under it. */
  const said = (id: string): { name: string; line?: string; net?: Net; picture?: string } => {
    const [kind, which = ''] = id.split('/')
    if (view === 'product') { const good = goods(id); return id === '~' ? { name: t.loose } : { name: good?.name ?? t.unknown, picture: good?.picture ?? '' } }
    if (!id) return { name: t.unknown, line: t.unknownWhy }
    if (view === 'channel') return { name: channelSays(t, id, house.lang), ...(id in NAMED ? { net: id as Net } : {}) }
    if (kind === 'advert') { const one = box.one('advert', which); return { name: one?.name ?? which, ...(one ? { net: one.net, line: NAMED[one.net] } : {}) } }
    if (kind === 'net') return { name: NAMED[which as Net], net: which as Net, line: t.netOnly }
    if (kind === 'route') { const one = box.one('route', which); return { name: one?.name ?? which, ...(one ? { line: t[`f_${one.for}`] } : {}), ...(one?.net ? { net: one.net } : {}) } }
    if (kind === 'pitch') { const one = box.one('pitch', which); return { name: one?.title ?? one?.words.trim().split('\n')[0]?.slice(0, 80) ?? which, line: t.f_post } }
    if (kind === 'evening') return { name: box.one('evening', which)?.name ?? which, line: t.c_evening }
    return view === 'advert' ? { name: t.otherAds, line: t.otherAdsWhy } : { name: t.otherLinks }
  }
  const name = (one: Line) => { const { name: top, line, net, picture } = said(one.id), known = [line, one.said ? fill(t.saidN, { n: formatNumber(one.said) }) : '', one.guess ? fill(t.guessN, { n: formatNumber(one.guess) }) : ''].filter(Boolean).join(' · '); return <Two top={top} under={known} {...(net ? { mark: <Mark net={net} /> } : picture !== undefined ? { picture } : {})} /> }
  const press = ({ id }: Line) => { const [kind, which] = id.split('/'); if (view === 'product') { if (id && id !== '~') go('profit', 'sales', 'thing', id) } else if (kind === 'advert') onOpen(which!); else if (kind === 'route') go('posts', 'links', which!); else if (kind === 'pitch') go('posts', 'at', which!); else if (view === 'channel') go('profit', 'sales', 'source', id || 'none') }
  const columns: DeskColumn<Line>[] = [
    { id: 'name', header: view === 'advert' ? t.byAdvert : view === 'link' ? t.byLink : view === 'channel' ? t.byChannel : t.byProduct, value: (one) => said(one.id).name, cell: name },
    { id: 'orders', header: t.orders, numeric: true, priority: 2, value: (one) => one.orders, cell: (one) => formatNumber(one.orders) },
    { id: 'net', header: t.sold, numeric: true, value: (one) => one.net, cell: (one) => sums(one.net) },
    { id: 'spent', header: t.spent, numeric: true, value: (one) => one.spent ?? 0, cell: (one) => (one.spent === undefined ? '–' : sums(one.spent)) },
    ...(costs ? [{ id: 'earned', header: t.earned, numeric: true, priority: 3, value: (one: Line) => one.earned!, cell: (one: Line) => sums(one.earned!) } satisfies DeskColumn<Line>, { id: 'left', header: t.left, numeric: true, phone: 'end', value: (one: Line) => one.left!, cell: (one: Line) => <b className="ws-came-left" data-less={one.left! < 0 || undefined}>{sums(one.left!)}</b> } satisfies DeskColumn<Line>] : []),
  ]
  const share = all.net > 0 ? Math.round(((all.net - unknown) / all.net) * 100) : 0
  if (closed) return <div className="ws-came-page"><ClosedTop says={t.brought} of={closed} /></div>
  return <div className="ws-came-page">
    <div className="ws-came-tools"><SegmentedControl label={t.view} value={view} onValueChange={(value) => setView(value as View)} options={VIEWS.map((one) => ({ value: one, label: { advert: t.byAdvert, link: t.byLink, channel: t.byChannel, product: t.byProduct }[one] }))} /><span><SegmentedControl label={t.period} value={time} onValueChange={(value) => setTime(value as typeof time)} options={TIMES.map((one) => ({ value: one, label: t[`d${one}`] }))} /><MoreMenu label={t.counts} items={(['last', 'first'] as const).map((one) => ({ id: one, label: t[one], ...(counts === one ? { icon: <Check /> } : {}), onSelect: () => setCounts(one) }))} /></span></div>
    {all.net || all.spent ? <>
      <Top figure={money(costs ? all.left! : all.net)} says={costs ? fill(t.leftOf, { sold: money(all.net) }) : fill(t.soldFrom, { n: share })} line={[costs ? fill(t.knownPart, { n: share }) : '', costs && all.blind ? fill(t.blind, { n: money(all.blind) }) : '', open ? (open === 1 ? t.openOne : fill(t.openN, { n: open })) : ''].filter(Boolean).join(' ')} />
      <DataTable key={view} label={t.brought} maxHeight="none" memoryKey={`came-${view}`} rows={lines} rowKey={(one) => one.id || '-'} columnFilters={false} onOpen={press} columns={columns} empty={{ title: t.noneIn }} />
      <p className="ws-came-small">{t.how}{late ? ` ${fill(t.behind, { day: dayShort(until) })}` : ''}</p>
    </> : <Nothing scene="finding-nothing" under title={t.noneIn} />}
  </div>
}
