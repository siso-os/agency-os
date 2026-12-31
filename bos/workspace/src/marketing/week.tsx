// origin: siso build, on a partner's rules. Use one publishing schedule for the calendar and the list of inactive accounts.
import { useState } from 'react'
import { ChevronRight, ChevronLeft, Plus } from 'lucide-react'
import { SegmentedControl, Button } from '@siso-blocks/bos/ui'
import { useHouse, useBox, useAll } from '../base/box.ts'
import { Ground } from '../base/art.tsx'
import { Picture } from '../base/picture.tsx'
import { goodAt } from '../till/goods.ts'
import { minor } from '../money/sums.ts'
import { Mark } from './mark.tsx'
import { useNowStamp, nameOf } from './use.ts'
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

export function Week({ today, onDay, onOpen, pictureOf }: Schedule) {
  const [view, setView] = useState<View>('week'), [anchor, navigate] = useState(today)
  const box = useBox(), { currency } = useHouse(), t = usePostWords(), now = useNowStamp()
  const { dates, entries } = appointments(useAll('pitch')), outlets = useAll('outlet')
  const accounts = new Map(outlets.map(page => [page.id, page.net]))
  const period = spanOf(anchor, view), gaps = quietOn(outlets, entries, period)
  const month = view === 'month', leading = (new Date(period.from).getUTCDay() + 6) % 7

  function tile({ post, to, time }: typeof entries[number]) {
    const status = standOf(post, now), title = nameOf(post), clock = time.slice(11, 16)
    const description = clock + ' ' + title + ', ' + t[`s_${status}`]
    const nets = [...new Set(to.flatMap(id => accounts.get(id) ?? []))]
    const src = pictureOf(post.good), image = src && <Picture src={src} />
    const open = () => onOpen(post.id)
    if (month) return <button key={post.id} onClick={open} type="button" title={description} aria-label={description} data-stand={status}>
      {image || <span aria-hidden className="ws-mk-mtile">{nets[0] ? <Mark net={nets[0]} /> : [...title][0]}</span>}
    </button>
    const price = post.good ? goodAt(box, post.good)?.price : undefined
    const text = withPrice(post.words || title, price === undefined ? undefined : minor(price, currency, true)).trim()
    return <button className="ws-mk-post" key={post.id} type="button" onClick={open}>
      {image || <span aria-hidden className="ws-mk-tile" data-stand={status}>
        <Ground name={groundFor('post', post.id)} quiet still />
        <span className="ws-mk-tile-words">{text}</span><span className="ws-mk-tile-init">{[...(title || text)][0]}</span>
      </span>}
      <span><span>{clock}{nets.map(net => <Mark net={net} key={net} />)}</span><b>{title}</b>
        {!['out', 'yes', 'planned'].includes(status) && <em data-stand={status}>{t[`s_${status}`]}</em>}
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
