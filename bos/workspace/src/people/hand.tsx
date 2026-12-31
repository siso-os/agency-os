// origin: siso build. Something is handed to somebody else. Whoever is asleep, away or off is named as such before it goes, with somebody who is there
// instead; where it has to be said why, it goes with the reason.
import { useState, type ReactNode } from 'react'
import { Face, useNow } from '@siso-blocks/bos'
import { Button, dateFormat, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { ArrowLeft, Check, Moon } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { PickList } from '../base/pop.tsx'
import { clock, daysTo, when, words } from '../base/words.ts'
import { heapOf } from '../inbox/threads.ts'
import { useSpots } from '../live/live.ts'
import { fill } from '../profit/say.ts'
import { dayWords } from '../fields/api.ts'
import { awakeFor, firstBack, offNow, type Off } from './awake.ts'
import { works } from '../base/line.ts'
import { firstName } from './who.tsx'
import './hand.css'

const useT = words(
  { asleep: 'Asleep, it is {c} there', away: 'Away until {d}', off: 'Off now', offUntil: 'Off now, back {d}', done: 'Done for today', here: 'Here now', later: '{who} would find it later.', wakes: '{who} would find it {d}.', nobody: 'Nobody else is here now. {who} is the first, {d}.', give: 'Give it to {who}', still: 'To {who} all the same', why: 'Why? They read it.', none: 'Nobody', back: 'Somebody else', self: 'Me', at: 'at {c}' },
  { asleep: 'Đang ngủ, ở đó là {c}', away: 'Vắng đến {d}', off: 'Đang nghỉ', offUntil: 'Đang nghỉ, làm lại {d}', done: 'Đã xong hôm nay', here: 'Đang có mặt', later: '{who} sẽ thấy muộn hơn.', wakes: '{who} sẽ thấy {d}.', nobody: 'Hiện không có ai khác. {who} có mặt sớm nhất, {d}.', give: 'Giao cho {who}', still: 'Vẫn giao cho {who}', why: 'Vì sao? Họ sẽ đọc.', none: 'Không ai', back: 'Người khác', self: 'Tôi', at: 'lúc {c}' },
)
type T = ReturnType<typeof useT>
/** The hour when it is today, else the day. */
const back = (t: T, at: number) => (daysTo(at) === 0 ? fill(t.at, { c: clock(at) }) : when(at))
export function offSays(t: T, off: Off): string {
  if (off.is === 'away') return fill(t.away, { d: dayWords(off.until) })
  if (off.is === 'asleep') return fill(t.asleep, { c: dateFormat(intlLocale(getLocale()), { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(off.clock) })
  return off.is === 'done' ? t.done : off.next ? fill(t.offUntil, { d: back(t, off.next) }) : t.off
}
export function HandTo({ label, chosen, among, not = [], why, along, onGive }: { label: string; /** Whose it is now; picking them again lets it go. */ chosen?: string; /** Only these. */ among?: string[]; not?: string[]; /** It has to be said why. */ why?: boolean; /** What goes along with it, to be read before it goes. */ along?: ReactNode; onGive: (id: string, why: string) => void }) {
  const box = useBox(), t = useT(), now = useNow(60_000), people = useAll('person'), threads = useAll('thread'), spots = useSpots(), [to, setTo] = useState(''), [says, setSays] = useState(''); useAll('duty'); useAll('leave')
  const seen = (id: string) => spots.some((one) => one.who === id), off = (one: Person) => (one.id === box.me ? undefined : offNow(box, one, now, seen(one.id))), load = (one: Person) => threads.filter((each) => each.whose === one.id && heapOf(each, now) === 'open').length
  const all = people.filter((one) => ((works(one) && one.access !== 'guest' && !one.agent && (!among || among.includes(one.id))) || one.id === chosen) && !not.includes(one.id)).map((one) => ({ one, off: off(one) })).sort((a, z) => Number(!!a.off) - Number(!!z.off))
  const it = all.find((each) => each.one.id === to), pick = (id: string) => { const next = all.find((each) => each.one.id === id); if (!why && (id === chosen || id === box.me || (!along && !next?.off))) onGive(id, ''); else setTo(id) }
  if (!it) return <PickList label={label} chosen={chosen ? [chosen] : []} onPick={pick} items={all.map(({ one, off }) => ({ id: one.id, label: one.name, line: off ? offSays(t, off) : one.role, mark: <Face name={one.name} src={one.photo} size={26} /> }))} />
  const { one } = it, there = it.off ? awakeFor(box, { among, not: [...not, one.id, ...(chosen ? [chosen] : [])], like: one, load, seen }, now) : [], first = it.off && !there.length ? firstBack(box, { among, not: [...not, one.id, box.me] }, now) : undefined, said = says.trim(), send = (id: string) => onGive(id, said), next = it.off && 'next' in it.off ? it.off.next : undefined
  return (
    <form className="ws-relay" onSubmit={(event) => { event.preventDefault(); if (!why || said) send(there[0]?.id ?? one.id) }}>
      <button type="button" className="ws-quiet" onClick={() => setTo('')}><ArrowLeft aria-hidden="true" />{t.back}</button>
      <div><Face name={one.name} src={one.photo} size={36} /><span><b>{one.name}</b><small data-off={it.off ? '' : undefined}>{it.off ? <><Moon aria-hidden="true" />{offSays(t, it.off)}</> : t.here}</small></span></div>
      {it.off ? <p>{next ? fill(t.wakes, { who: firstName(one), d: back(t, next) }) : fill(t.later, { who: firstName(one) })}{first ? ` ${fill(t.nobody, { who: firstName(first.one), d: back(t, first.at) })}` : ''}</p> : null}
      {along}
      {why ? <textarea autoFocus rows={2} className="ws-box" maxLength={600} aria-label={t.why} placeholder={t.why} value={says} onChange={(event) => setSays(event.target.value)} /> : null}
      {there.map((each, n) => <Button key={each.id} type={n ? 'button' : 'submit'} variant={n ? 'outline' : undefined} disabled={why && !said} onClick={n ? () => send(each.id) : undefined}><Face name={each.name} src={each.photo} size={20} />{fill(t.give, { who: firstName(each) })}</Button>)}
      <Button type={there.length ? 'button' : 'submit'} variant={there.length ? 'outline' : undefined} disabled={why && !said} onClick={there.length ? () => send(one.id) : undefined}>{there.length || it.off ? null : <Check aria-hidden="true" />}{fill(it.off ? t.still : t.give, { who: firstName(one) })}</Button>
    </form>
  )
}
