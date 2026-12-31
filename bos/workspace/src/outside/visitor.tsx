// origin: siso build. Who comes, on the event itself: how to reach them, what they said, what is paid, and that we run late.
import { AlarmClock, MessageCircle, Wallet } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Visit } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { go, to, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { minor } from '../money/sums.ts'
import './visitor.css'
import { depositOf } from '../booking/ahead.ts'
import { isLive } from './asks.ts'
import { runLate } from '../booking/book.ts'
import { offerOf } from '../booking/free.ts'

const useT = words(
  { them: 'Comes to us', late: 'We run late', min: 'min', said: 'We are {n} min late', theirs: '{n} min late, they say', left: 'to be paid ahead', paid: 'paid ahead', order: 'The order' },
  { them: 'Khách đến', late: 'Mình đến trễ', min: 'phút', said: 'Mình trễ {n} phút', theirs: 'Khách báo trễ {n} phút', left: 'cần trả trước', paid: 'đã trả trước', order: 'Đơn hàng' },
)
export function Visitors({ day }: { day: string }) {
  const t = useT(), box = useBox(), all = useAll('visit').filter((one) => one.day === day && isLive(one)); useAll('payment'); useAll('order')
  return all.length ? <section className="ws-guests"><h2>{t.them}</h2><ul>{all.map((one) => <Guest key={one.id} one={one} />)}</ul></section> : null
}
function Guest({ one }: { one: Visit }) {
  const t = useT(), has = useHas(), box = useBox(), house = useHouse(), offer = offerOf(box, one), owed = depositOf(box, offer, one), near = one.state === 'yes' && one.end > Date.now() && one.start - Date.now() < 16 * 3_600_000
  return (
    <li>
      <div><b>{one.name}</b>{has('inbox') ? <a className="ws-quiet" href={to('inbox', one.thread)} aria-label={`${one.name}: ${t.them}`}><MessageCircle aria-hidden="true" /></a> : null}</div>
      {one.late ? <span className="ws-tag" style={TONE.warn}>{(one.late.by === 'us' ? t.said : t.theirs).replace('{n}', String(one.late.minutes))}</span> : null}
      {one.note ? <p>{one.note}</p> : null}
      {one.answers?.length ? <dl>{one.answers.map((each) => <div key={each.words}><dt>{each.words}</dt><dd>{each.said}</dd></div>)}</dl> : null}
      {owed?.asked ? (has('orders') ? <a className="ws-guest-owed" href={one.order ? to('orders', one.order) : to('orders')} aria-label={t.order}><Wallet aria-hidden="true" />{minor(owed.left || owed.paid, house.currency)} {owed.left ? t.left : t.paid}</a> : <span className="ws-guest-owed"><Wallet aria-hidden="true" />{minor(owed.left || owed.paid, house.currency)} {owed.left ? t.left : t.paid}</span>) : null}
      {near ? <div className="ws-guest-late"><AlarmClock aria-hidden="true" /><span>{t.late}</span>{[10, 20, 30].map((n) => <button key={n} type="button" aria-pressed={one.late?.by === 'us' && one.late.minutes === n} onClick={() => { runLate(box, one, n, 'us'); go('outside', 'tell') }}>{n} {t.min}</button>)}</div> : null}
    </li>
  )
}
