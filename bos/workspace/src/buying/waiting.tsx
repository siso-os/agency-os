// origin: a partner's screen, taken over as code and set on the box. What suppliers still owe us: every purchase that was ordered and is not here, by
// supplier, the latest first. On top how many pieces, and how many purchases are late. A row says what came of it and when the rest should; one press
// takes it in, another a part of it. Under it how long goods take.
import { useState } from 'react'
import { Button, SegmentedControl, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Fold, MoreMenu } from '@siso-blocks/bos/desk'
import { Face, useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { Top } from '../base/list.tsx'
import type { Tone } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { rowName as nameOfRow } from '../base/links.ts'
import { go, to } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { dayKey } from '../fields/values.ts'
import { receive, shortFor, today, writeBuy } from './acts.ts'
import { pictureOf } from './find.ts'
import { HowLong } from './how-long.tsx'
import { isAwaited, owingIn, type OpenBuy, type Owing } from './open.ts'
import { useW } from './open-say.ts'
import { Opened } from '../base/opened.tsx'
import { SomeCame } from './some.tsx'
import { useJump } from './jump.ts'
import { day, fill, useT, type T } from './say.ts'
import type { Line, May } from './use.ts'
import { mayOn } from './may.ts'
import { wrongWords } from './wrong.ts'
import './open.css'

export const waits = (lines: Line[]) => lines.filter(({ buy }) => isAwaited(buy))
export const daysWords = (t: T, n: number) => (n === 1 ? t.dayOne : fill(t.dayCount, { n: formatNumber(n) }))

export function Waiting({ lines, may, onOpen }: { lines: Line[]; may: May; onOpen: (id: string) => void }) {
  const box = useBox(), t = useT(), w = useW(), house = useHouse(), { toast } = useToast(), now = dayKey(useNow(60_000)), orders = useAll('order'), [picked, setPicked] = useState<'all' | 'late'>('all')
  const [some, setSome] = useState<string>(), parts = useOne('buy', some)
  useAll('row'); useAll('buy')
  const all = owingIn(box, now), buys = all.flatMap((one) => one.buys), late = buys.filter((one) => one.late).length, guess = buys.filter((one) => one.due.by === 'usual').length, pieces = all.reduce((n, one) => n + one.left, 0), show = late && late < buys.length ? picked : 'all', names = new Map(orders.map((one) => [one.id, one]))
  const short = may.sales ? orders.map((order) => ({ order, heaps: shortFor(box, order) })).filter((one) => one.heaps.length) : [], part = (id: string, n: number, says: string, tone: Tone) => ({ id, sum: n, shown: formatNumber(n), says, tone })
  const jumps = useJump(), confirm = (id: string, number: string) => { const buy = may.money ? box.one('buy', id) : undefined, jump = buy && jumps(box, box.me, buy), wrong = receive(box, id); toast(wrong ? { type: 'error', title: wrongWords(t, wrong) } : { type: jump ? 'warning' : 'success', ...(jump ? { description: jump.says } : {}), title: fill(t.received, { n: number }) }) }
  const draft = () => { let n = 0; box.together(() => { for (const { order, heaps } of short) for (const { from, lines: some } of heaps) { writeBuy(box, { ...(box.one('row', from) ? { from } : {}), who: box.one('row', from) ? nameOfRow(box, from) : from, day: today(), lines: some, order: order.id, note: fill(t.whyFor, { n: [order.who, order.number].filter(Boolean).join(' · ') }) }); n += 1 } }); toast({ type: 'success', title: fill(t.shortDone, { n }) }) }
  const about = (one: Owing) => [one.buys.length === 1 ? w.buy1 : fill(w.buys, { n: formatNumber(one.buys.length) }), one.left === 1 ? w.left1 : fill(w.left, { n: formatNumber(one.left) }), may.money && one.worth ? fill(w.worth, { v: minor(one.worth, house.currency, true) }) : ''].filter(Boolean).join(' · ')
  const when = ({ late: n, due }: OpenBuy) => (n ? <b className="text-crit">{n === 1 ? w.lateBy1 : fill(w.lateBy, { n: formatNumber(n) })}</b> : fill(due.by === 'said' ? w.due : w.about, { d: day(due.day) }))
  return (
    <section className="ws-buy-view" aria-label={t.wait}>
      {all.length ? <Top figure={formatNumber(pieces)} says={`${(pieces === 1 ? w.one : w.more).replace('{n} ', '')} ${all.length === 1 ? w.from1 : fill(w.froms, { n: formatNumber(all.length) })}`} parts={late ? [part('time', buys.length - late - guess, w.onTime, 'action'), part('guess', guess, w.guess, 'neutral'), part('late', late, w.late, 'crit')] : []} /> : null}
      {short.length ? <p className="ws-buy-short"><span>{short.length === 1 ? t.shortOne : fill(t.short, { n: formatNumber(short.length) })}</span><Button variant="outline" size="sm" onClick={draft}>{t.shortDo}</Button></p> : null}
      {late && late < buys.length ? <div className="dk-tools ws-work-line"><span className="ws-work-slide"><SegmentedControl label={w.filter} value={show} onValueChange={(next) => setPicked(next as 'all' | 'late')} options={[{ value: 'all', label: `${w.all2} ${formatNumber(buys.length)}` }, { value: 'late', label: `${w.lateOnly} ${formatNumber(late)}` }]} /></span></div> : null}
      {all.length ? all.filter((one) => show === 'all' || one.late).map((one) => (
        <section key={one.key} className="bo-from" aria-label={one.who || t.noSupplier}>
          <header><Face name={one.who || '?'} size={36} /><div><h3>{one.who || t.noSupplier}</h3><p>{about(one)}</p></div></header>
          <ul>{one.buys.filter((each) => show === 'all' || each.late).map((each) => {
            const { buy } = each, [first, ...rest] = each.lines, order = names.get(buy.order ?? ''), came = each.lines.reduce((n, line) => n + line.came, 0), asked = each.lines.reduce((n, line) => n + line.asked, 0), picture = first ? pictureOf(box, first.line.stock) : ''
            return (
              <li key={buy.id}>
                {picture ? <img src={picture} alt="" loading="lazy" /> : <i aria-hidden="true" />}
                <a href={to('buying', 'waiting', buy.id)} onClick={(event) => { event.preventDefault(); onOpen(buy.id) }}>
                  <b>{first ? `${first.line.words} × ${formatNumber(first.line.count)}` : <span translate="no" className="notranslate">{buy.number}</span>}</b>
                  <small>{[rest.length ? fill(rest.length === 1 ? t.moreOne : t.moreThings, { n: rest.length }) : '', buy.number, fill(buy.placed ? w.since : w.written, { d: day(each.since) })].filter(Boolean).join(' · ')}</small>
                </a>
                {order ? <a className="bo-order" href={to('orders', order.id)} aria-label={fill(t.openOrder, { n: order.number })}>{[order.number, order.who].filter(Boolean).join(' · ')}</a> : null}
                <span className="bo-when">{when(each)}{came ? <small>{fill(w.cameOf, { a: formatNumber(came), b: formatNumber(asked) })}</small> : null}</span>
                {mayOn(may, buy).write ? <span className="bo-do"><Button size="sm" variant="outline" onClick={() => confirm(buy.id, buy.number)}>{w.here}</Button><MoreMenu label={t.more} items={[{ id: 'some', label: w.some, onSelect: () => setSome(buy.id) }, { id: 'paper', label: w.paper, onSelect: () => go('print', 'buy', buy.id) }]} /></span> : null}
              </li>
            )
          })}</ul>
        </section>
      )) : <Nothing under scene="all-done" title={w.none} line={w.noneWhy} />}
      <Opened open={parts?.state === 'draft'} onClose={() => setSome(undefined)} title={w.some}>{parts?.state === 'draft' ? <SomeCame key={parts.id} buy={parts} onClose={() => setSome(undefined)} /> : null}</Opened>
      <Fold title={t.how}><HowLong lines={lines} /></Fold>
    </section>
  )
}
