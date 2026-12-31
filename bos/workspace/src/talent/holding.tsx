// origin: siso build. Keeping days for somebody: whom, when and for which client. What is in the way is said while it is typed, and never after.
import { useState } from 'react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Booking } from '../base/model.ts'
import { cents } from '../money/sums.ts'
import { availability, rosterOf } from './availability.ts'
import { hold, money, todayIn } from './acts.ts'
import { clashOf, goodSpan, type Clash } from './dates.ts'
import { Act, Day, Line, Pick } from './parts.tsx'
import { dayWords, put, useT } from './say.ts'

/** What stands in the way, in one sentence; nothing when nothing does. */
export function useClashWords() {
  const t = useT(), { lang } = useHouse()
  return (clash: Clash): string => clash.off.length ? put(t.clashOff, dayWords(clash.off[0]!, lang)) : clash.sure[0] ? put(t.clashSure, clash.sure[0].client || clash.sure[0].title) : clash.held[0] ? put(t.clashHeld, clash.held[0].client || clash.held[0].title) : ''
}
export function Holding({ talent, from, until, onlyFree, onDone }: { onlyFree?: boolean; talent?: string; from?: string; until?: string; onDone: (made?: Booking) => void }) {
  const box = useBox(), t = useT(), house = useHouse(), today = todayIn(box), people = rosterOf(useAll('talent'), house.lang), bookings = useAll('booking')
  const [who, setWho] = useState(talent ?? people[0]?.id ?? ''), [span, setSpan] = useState({ from: from ?? today, until: until ?? from ?? today }), [client, setClient] = useState(''), [title, setTitle] = useState(''), [place, setPlace] = useState(''), [fee, setFee] = useState(''), [costs, setCosts] = useState('')
  const one = people.find((each) => each.id === who), says = useClashWords(), good = goodSpan(span), clash = one && good ? clashOf(one, span, bookings, Date.now()) : undefined, wrong = clash && says(clash), rich = money(box, one)
  const unavailable = onlyFree && (!one || !good || !availability(one, span, bookings, Date.now(), today).free)
  const clients = [...new Set(bookings.map((each) => each.client).filter(Boolean))].slice(0, 60)
  return (
    <Act open onOpen={(open) => { if (!open) onDone() }} title={t.newHold} does={t.holdDays} off={unavailable || !one || !good || !(client.trim() || title.trim())} onDo={() => {
      const current = box.one('talent', who)
      if (onlyFree && (!current || !availability(current, span, box.all('booking'), Date.now(), todayIn(box)).free)) return
      onDone(hold(box, who, { ...span, client: client.trim(), title: title.trim(), ...(place.trim() ? { place: place.trim() } : {}), ...(rich ? { fee: cents(fee, house.currency), costs: cents(costs, house.currency) } : {}) }))
    }}>
      <Line label={t.client} value={client} onChange={setClient} list="tal-clients" /><datalist id="tal-clients">{clients.map((each) => <option key={each} value={each} />)}</datalist><Line label={t.what} value={title} onChange={setTitle} />
      {talent ? null : <div data-wide><Pick label={t.title} value={who} onChange={setWho} options={people.map((each) => ({ value: each.id, label: each.stage }))} /></div>}
      <Day label={t.from} value={span.from} onChange={(day) => setSpan((was) => ({ from: day, until: was.until < day ? day : was.until }))} /><Day label={t.until} value={span.until} onChange={(day) => setSpan((was) => ({ from: was.from > day && day ? day : was.from, until: day }))} />
      <p className="tal-clash" data-wide data-wrong={wrong ? '' : undefined} role="status">{!good ? '' : wrong || (unavailable ? t.offDay : t.clear2)}</p>
      <Line label={t.where} value={place} onChange={setPlace} wide />
      {rich ? <><Line label={`${t.fee} (${house.currency})`} value={fee} onChange={setFee} inputMode="decimal" /><Line label={`${t.costs} (${house.currency})`} value={costs} onChange={setCosts} inputMode="decimal" /></> : null}
    </Act>
  )
}
