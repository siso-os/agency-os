// origin: a partner's day report, drawn anew. Somebody's own day: what was seen of it, two lines they add themselves, and one button.
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button, Field, Textarea } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { go, to } from '../base/words.ts'
import { fill } from '../profit/say.ts'
import { dailyId, isAsked, maySend, sealed, shutsAt, standOf } from './day.ts'
import { Is, Saw, Step, dayName, momentSays, whenSays } from './parts.tsx'
import { useT } from './say.ts'
import { useClock, useSeen } from './use.ts'

export function Mine({ day }: { day: string }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), { now, today, zone } = useClock(), me = box.me, sent = useAll('daily'), had = sent.find((one) => one.id === dailyId(me, day)), live = useSeen(me, day, now)
  const [good, setGood] = useState(had?.good ?? ''), [hard, setHard] = useState(had?.hard ?? ''), shuts = shutsAt(box, day), may = maySend(box, had, day, now), open = !('cannot' in may), asked = isAsked(box, me, day), stand = standOf(had, shuts, now), by = { d: momentSays(shuts, now, zone), c: whenSays(t, shuts, now, zone), a: had ? whenSays(t, had.at, now, zone) : '' }
  const send = () => { if (!open) return; const one = { id: dailyId(me, day), who: me, day, saw: [], ...(good.trim() ? { good: good.trim() } : {}), ...(hard.trim() ? { hard: hard.trim() } : {}), at: now }; box.put('daily', sealed(box, one, Date.now())) }
  const said = !had && !asked && open ? t.off : 'cannot' in may && may.cannot === 'early' ? t.early : had ? fill(had.late ? t.late : open ? t.sent : t.stands, by) : fill(stand === 'missing' ? t.missing : t.todo, by), before = sent.filter((one) => one.who === me && one.day !== day).sort((a, z) => (a.day < z.day ? 1 : -1)).slice(0, 7)
  return (
    <div className="dy-mine">
      <header><Step day={day} today={today} onDay={(next) => (next === today ? go('daily') : go('daily', next))} />{had || asked ? <Is is={stand} /> : null}</header>
      <section><h2>{t.seen}</h2><Saw saw={open || !had ? live : had.saw} currency={currency} /></section>
      {open ? <form onSubmit={(event) => { event.preventDefault(); send() }}>
        <Field label={t.good}>{(props) => <Textarea {...props} rows={2} maxLength={600} placeholder={t.goodHint} value={good} onChange={(event) => setGood(event.target.value)} />}</Field>
        <Field label={t.hard}>{(props) => <Textarea {...props} rows={2} maxLength={600} placeholder={t.hardHint} value={hard} onChange={(event) => setHard(event.target.value)} />}</Field>
        <footer><p>{said}</p><Button type="submit">{had ? t.again : t.send}</Button></footer>
      </form> : <><Lines good={had?.good} hard={had?.hard} /><p className="dy-quiet">{said}</p></>}
      {before.length ? <section><h2>{t.last}</h2><ul className="dy-was">{before.map((one) => <li key={one.id}><a href={to('daily', one.day)}><span><b>{dayName(t, one.day, today)}</b><small>{one.hard || one.good || ''}</small></span>{one.late ? <Is is="late" /> : null}<ChevronRight aria-hidden="true" /></a></li>)}</ul></section> : null}
    </div>
  )
}
export function Lines({ good, hard }: { good?: string | undefined; hard?: string | undefined }) { const t = useT(); return good || hard ? <dl className="dy-lines">{good ? <div><dt>{t.good}</dt><dd>{good}</dd></div> : null}{hard ? <div><dt>{t.hard}</dt><dd>{hard}</dd></div> : null}</dl> : null }
