// origin: siso build. The person in the talk, in one narrow column: one thing to do next, what was promised, what they had here, when they write. Only from this
// account; that they are somewhere else too is not said, because nobody here needs it.
import { useMemo } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { Face, useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { ContactFace } from '../base/bust.tsx'
import type { Thread } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { to, when } from '../base/words.ts'
import { zoneOf } from '../base/clock.ts'
import { WireMark } from '../inbox/turns.tsx'
import { Named, Reach, WhoRest } from '../inbox/who.tsx'
import { minor } from '../money/sums.ts'
import { worthOf } from '../order-rules/order.ts'
import { clockOf } from '../rota/say.ts'
import { sortTo } from './acts.ts'
import { desksOf } from './fields.ts'
import { themOf } from './them.ts'
import { put, useT } from './words.ts'
import './cover.css'

const MOST = 4
export function Beside({ thread }: { thread: Thread }) {
  const box = useBox(), t = useT(), now = useNow(60_000), turns = useAll('turn'), orders = useAll('order'), desk = box.one('desk', thread.desk), them = useMemo(() => themOf(box, thread, now), [box, thread, now, turns, orders]), { next } = them, time = (hour: number) => `${String(hour % 24).padStart(2, '0')}:00`
  const says = next.do === 'answer' ? t.n_answer : next.do === 'keep' ? t.n_keep : next.do === 'wait' ? put(t.n_wait, { time: clockOf(next.until, zoneOf(box)) }) : next.do === 'ask' ? put(t.n_ask, { item: next.item }) : t.n_rest
  return (
    <aside className="ws-inbox-who cv-beside-talk" aria-label={thread.who.name}>
      <a data-up="" className="ws-inbox-back" href={to('inbox', thread.id)}><ArrowLeft aria-hidden="true" />{t.talk}</a>
      <header><span className="ws-on-wire"><ContactFace name={thread.who.name} src={thread.who.photo} size={52} /><WireMark wire={thread.wire} /></span><h2><Named thread={thread} /></h2><Reach thread={thread} />
        <Pop label={t.sort} align="end" trigger={<button type="button" className="cv-who"><span>{desk?.name ?? t.sort}</span><ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.sort} items={[...desksOf(box).map((one) => ({ id: one.id, label: one.name, mark: <Face name={one.name} size={28} /> })), { id: '', label: t.a_ofNone }]} chosen={thread.desk ? [thread.desk] : []} onPick={(id) => { sortTo(box, thread, id || undefined); close() }} />}</Pop></header>
      <section className="cv-next" data-do={next.do}><h3>{t.t_next}</h3><p>{says}</p></section>
      {them.promised ? <section><h3>{t.t_promised}</h3><p>{them.promised}</p></section> : null}
      {them.wants ? <section><h3>{t.t_wants}</h3><p>{them.wants}</p></section> : null}
      <section><h3>{t.t_bought}</h3>{them.bought.length ? <ul className="cv-had">{them.bought.slice(0, MOST).map((one) => <li key={one.id}><a href={to('orders', one.id)}><span>{one.lines.map((line) => line.words).join(', ')}</span><b>{minor(worthOf(one), one.currency)}</b><small>{when(one.at)}</small></a></li>)}</ul> : <p className="ws-faint">{t.t_nothing}</p>}</section>
      {them.likes.some((one) => one.n > 1) ? <section><h3>{t.t_likes}</h3><p>{them.likes.filter((one) => one.n > 1).map((one) => one.words).join(', ')}</p></section> : null}
      {them.hour !== undefined ? <section><h3>{t.t_hour}</h3><p>{put(t.t_hours, { from: time(them.hour), until: time(them.hour + 3) })}</p></section> : null}
      {desk?.voice ? <section><h3>{t.a_voice}</h3><p>{desk.voice}</p></section> : null}
      <p className="cv-only">{put(t.t_only, { account: desk?.name ?? '…' })}</p>
      <WhoRest thread={thread} />
    </aside>
  )
}
