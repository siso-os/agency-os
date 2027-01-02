// origin: siso build, on a partner's rules. One publishing week view: planned, waiting for a yes, and posted —
// grouped per channel and per person, sharing the same product article coverage counter (`article-links.ts`).
import { useMemo, useState } from 'react'
import { ChevronRight, ChevronLeft, Plus } from 'lucide-react'
import { SegmentedControl, Button, formatNumber } from '@siso-blocks/bos/ui'
import { useHouse, useBox, useAll, usePeople } from '../base/box.ts'
import { Ground } from '../base/art.tsx'
import { Picture } from '../base/picture.tsx'
import { to } from '../base/words.ts'
import { isOn } from '../own/block.ts'
import { goodAt } from '../till/goods.ts'
import { minor } from '../money/sums.ts'
import { channelCoverageOf } from './copy/article-links.ts'
import { ChannelFunnel } from './channel-funnel.tsx'
import { Mark } from './mark.tsx'
import { useGoods, useNowStamp, nameOf } from './use.ts'
import { groundFor } from './ground.ts'
import { dayShort, weekday, spanTight, span, DAY_ONE } from './dates.ts'
import { usePostWords, fill } from './said.ts'
import { quietOn, QUIET, daysIn, spanOf, turnSpan, appointments, standOf, withPrice, addDays } from './post.ts'

type View = 'week' | 'month'
interface Schedule {
  today: string
  pictureOf: (good: string | undefined) => string | undefined
  onOpen: (id: string) => void
  onDay?: (day: string) => void
}
const labels = Array.from({ length: 7 }, (_, index) => addDays(DAY_ONE, index))

/** Pure counter summary for a week/month window — reused by unit tests and the week view. */
export function weekSummaryOf(
  entries: { post: ReturnType<typeof appointments>['entries'][number]['post']; to: string[]; time: string }[],
  period: { from: string; until: string },
  outlets: { id: string; name: string; net: string }[],
  people: Map<string, { name: string }>,
  now: string,
) {
  const outletMap = new Map(outlets.map((o) => [o.id, o]))
  let planned = 0, asks = 0, out = 0
  const byChannel = new Map<string, { key: string; net: string; label: string; planned: number; asks: number; out: number }>()
  const byPerson = new Map<string, { id: string; name: string; planned: number; asks: number; out: number }>()
  const seenPosts = new Set<string>()

  for (const entry of entries) {
    const day = entry.time.slice(0, 10)
    if (day < period.from || day > period.until) continue
    if (seenPosts.has(entry.post.id)) continue
    seenPosts.add(entry.post.id)
    const status = standOf(entry.post, now)
    const bucket = status === 'out' ? 'out' : status === 'asks' ? 'asks' : 'planned'
    if (bucket === 'out') out += 1
    else if (bucket === 'asks') asks += 1
    else planned += 1

    const author = people.get(entry.post.by)?.name ?? entry.post.by
    const p = byPerson.get(entry.post.by) ?? { id: entry.post.by, name: author, planned: 0, asks: 0, out: 0 }
    p[bucket] += 1
    byPerson.set(entry.post.by, p)

    for (const id of entry.to) {
      const outlet = outletMap.get(id)
      if (!outlet) continue
      const c = byChannel.get(outlet.id) ?? { key: outlet.id, net: outlet.net, label: outlet.name, planned: 0, asks: 0, out: 0 }
      c[bucket] += 1
      byChannel.set(outlet.id, c)
    }
  }
  return {
    planned,
    asks,
    out,
    byChannel: [...byChannel.values()].sort((a, b) => (b.out + b.asks + b.planned) - (a.out + a.asks + a.planned)),
    byPerson: [...byPerson.values()].sort((a, b) => (b.out + b.asks + b.planned) - (a.out + a.asks + a.planned)),
  }
}

export function Week({ today, onDay, onOpen, pictureOf }: Schedule) {
  const [view, setView] = useState<View>('week'), [anchor, navigate] = useState(today)
  const box = useBox(), house = useHouse(), { currency } = house, t = usePostWords(), now = useNowStamp(), people = usePeople()
  const pitches = useAll('pitch'), outlets = useAll('outlet'), copies = useAll('copy'), goods = useGoods()
  const { dates, entries } = appointments(pitches)
  const accounts = new Map(outlets.map(page => [page.id, page.net]))
  const period = spanOf(anchor, view), gaps = quietOn(outlets, entries, period)
  const month = view === 'month', leading = (new Date(period.from).getUTCDay() + 6) % 7

  const summary = useMemo(
    () => weekSummaryOf(entries, period, outlets, people, now),
    [entries, period.from, period.until, outlets, people, now],
  )
  // Reuse the single shared article counter from #2319 (`article-links.ts`).
  const articleTotals = useMemo(() => {
    const cov = channelCoverageOf(box, goods, copies)
    return cov.reduce((acc, row) => ({ has: acc.has + row.has, missing: acc.missing + row.missing, fix: acc.fix + row.needsFix }), { has: 0, missing: 0, fix: 0 })
  }, [box, goods, copies])

  function tile({ post, to: targetOutlets, time }: typeof entries[number]) {
    const status = standOf(post, now), title = nameOf(post), clock = time.slice(11, 16)
    const description = clock + ' ' + title + ', ' + t[`s_${status}`]
    const nets = [...new Set(targetOutlets.flatMap(id => accounts.get(id) ?? []))]
    const src = pictureOf(post.good), image = src && <Picture src={src} />
    const open = () => onOpen(post.id)
    if (month) return <button key={post.id} onClick={open} type="button" title={description} aria-label={description} data-stand={status}>
      {image || <span aria-hidden className="ws-mk-mtile">{nets[0] ? <Mark net={nets[0]} /> : [...title][0]}</span>}
    </button>
    const price = post.good ? goodAt(box, post.good)?.price : undefined
    const text = withPrice(post.words || title, price === undefined ? undefined : minor(price, currency, true)).trim()
    const outEntries = post.to.filter((each) => each.state === 'out')
    const hasMetric = outEntries.some((each) => each.seen !== undefined)
    const seenSum = hasMetric ? outEntries.reduce((sum, each) => sum + (each.seen ?? 0), 0) : undefined
    return <button className="ws-mk-post" key={post.id} type="button" onClick={open}>
      {image || <span aria-hidden className="ws-mk-tile" data-stand={status}>
        <Ground name={groundFor('post', post.id)} quiet still />
        <span className="ws-mk-tile-words">{text}</span><span className="ws-mk-tile-init">{[...(title || text)][0]}</span>
      </span>}
      <span><span>{clock}{nets.map(net => <Mark net={net} key={net} />)}</span><b>{title}</b>
        {!['out', 'yes', 'planned'].includes(status) && <em data-stand={status}>{t[`s_${status}`]}</em>}
        {status === 'out' && <em className="ws-mk-fig">{seenSum !== undefined ? fill(t.seenN, { n: formatNumber(seenSum) }) : t.noFigure}</em>}
      </span>
    </button>
  }

  const cells = daysIn(period).map(day => {
    const posts = dates.get(day) ?? [], number = Number(day.slice(8)), current = day === today ? 'date' : undefined
    const compose = fill(t.writeFor, { day: dayShort(day) })
    if (month) return <div key={day} aria-current={current}><time dateTime={day}>{number}</time>{posts.map(tile)}</div>
    return <li key={day} aria-current={current} data-none={posts.length ? undefined : ''} data-gone={day < today || undefined}>
      <time dateTime={day}><span>{weekday(day)}</span><b>{number}</b></time>
      {posts.map(tile)}
      {onDay && day >= today && <button aria-label={compose} title={compose} className="ws-mk-plus" type="button" onClick={() => onDay(day)}><Plus aria-hidden /></button>}
    </li>
  })

  return <div className="ws-mk-week">
    <header>
      <h2>{span(period.from, period.until)}</h2>
      {[{ step: -1, label: t.before, Icon: ChevronLeft }, { step: 1, label: t.after, Icon: ChevronRight }].map(({ step, label, Icon }) =>
        <Button key={step} size="icon" variant="ghost" aria-label={label} title={label} onClick={() => navigate(turnSpan(anchor, view, step))}><Icon aria-hidden /></Button>)}
      <SegmentedControl value={view} label={t.view} options={[{ label: t.week, value: 'week' }, { label: t.month, value: 'month' }]} onValueChange={choice => setView(choice as View)} />
    </header>
    <section className="ws-mk-strip" aria-label={t.view}>
      <div className="ws-mk-kpis">
        <span><b className="ws-mk-num">{summary.planned}</b><small>{t.sumPlanned}</small></span>
        <span data-warn={summary.asks > 0 || undefined}><b className="ws-mk-num">{summary.asks}</b><small>{t.sumAsks}</small></span>
        <span data-ok={summary.out > 0 || undefined}><b className="ws-mk-num">{summary.out}</b><small>{t.sumOut}</small></span>
        {goods.length > 0 && (isOn(house, 'words')
          ? <a className="ws-mk-articles" href={to('words')}><small>{t.articles}</small><span>{fill(t.articlesLine, { has: articleTotals.has, missing: articleTotals.missing, fix: articleTotals.fix })}</span></a>
          : <span className="ws-mk-articles"><small>{t.articles}</small><span>{fill(t.articlesLine, { has: articleTotals.has, missing: articleTotals.missing, fix: articleTotals.fix })}</span></span>)}
      </div>
      {(summary.byChannel.length > 0 || summary.byPerson.length > 0) && <div className="ws-mk-break">
        {summary.byChannel.length > 0 && <div className="ws-mk-row"><small>{t.byChannel}:</small>{summary.byChannel.map((c) => <span key={c.key} className="ws-mk-pill"><Mark net={c.net as never} />{c.label} · {c.planned}/{c.asks}/{c.out}</span>)}</div>}
        {summary.byPerson.length > 0 && <div className="ws-mk-row"><small>{t.byPerson}:</small>{summary.byPerson.map((p) => <span key={p.id} className="ws-mk-pill">{p.name} · {p.planned}/{p.asks}/{p.out}</span>)}</div>}
      </div>}
      <ChannelFunnel period={period} goods={goods} />
    </section>
    {month ? <div className="ws-mk-month">
      {labels.map(day => <small key={day}>{weekday(day)}</small>)}
      {Array.from({ length: leading }, (_, i) => <span key={i} />)}
      {cells}
    </div> : <ol aria-label={t.calendar} className="ws-mk-seven">{cells}</ol>}
    {gaps.length > 0 && <section className="ws-mk-part ws-mk-quiet">
      <header><h2>{fill(t.quiet, { n: QUIET })}</h2></header>
      <ul className="ws-mk-rows">{gaps.map(({ outlet, runs }) =>
        <li key={outlet.id}><Mark net={outlet.net} /><b>{outlet.name}</b>
          <span>{runs.map(range => spanTight(range.from, range.until)).join(', ')}</span>
        </li>)}</ul>
    </section>}
  </div>
}
