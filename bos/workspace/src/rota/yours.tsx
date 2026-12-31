// origin: siso build. The rota for whoever works on it: the next shift as large as the page, who is there with them, and their week.
// "I can't" and "give it away" are under the thumb.
import { useMemo, useState } from 'react'
import { ArrowLeftRight, CalendarOff, Check, Undo2 } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { TONE } from '../base/glyph.tsx'
import type { Duty } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { Who } from '../agents/face.tsx'
import { zoneOf } from '../calendar/times.ts'
import { works } from '../base/line.ts'
import { against, cannot, keep, offer, refuse, take, untake } from './acts.ts'
import { HARD, dayAfter, dayAt, mondayOn, weekFrom } from './plan.ts'
import { SHORT, clockOf, sayDay, sayTimes } from './say.ts'
import { known } from './who.ts'
import { sayWrong, useT, type T } from './words.ts'

export function Yours({ at }: { at?: string }) {
  const t = useT(), box = useBox(), me = useMe(), { lang } = useHouse(), now = useNow(30_000), all = useAll('duty'), posts = useAll('post'), people = usePeople(), zone = zoneOf(box), today = dayAt(now, zone), [picked, setPicked] = useState<string | undefined>(at)
  const duties = useMemo(() => known(box), [box, all]), mine = duties.filter((one) => one.who === me.id && one.end > now).sort((a, z) => a.start - z.start), next = duties.find((one) => one.id === picked && one.who === me.id) ?? mine[0], postOf = (one: Duty) => posts.find((post) => post.id === one.post)
  const free = duties.filter((one) => one.start > now && one.who !== me.id && (one.give ? !one.give.taker || one.give.taker === me.id : !one.who) && (!one.give?.to || one.give.to === me.id)).map((one) => ({ one, wrong: against(box, one, me.id) })).filter(({ one, wrong }) => one.give?.to === me.id || one.give?.taker === me.id || !wrong.some((each) => HARD.has(each.what) || each.what === 'cannot')).sort((a, z) => Number(z.one.give?.to === me.id) - Number(a.one.give?.to === me.id) || a.one.start - z.one.start)
  const monday = mondayOn(today), days = [...weekFrom(monday), ...weekFrom(dayAfter(monday, 7))].filter((day) => day >= today), own = me.zone && me.zone !== zone ? me.zone : undefined
  return (
    <div className="ws-rota-yours">
      {next ? <Next key={next.id} one={next} t={t} duties={duties} now={now} own={own} /> : <section className="ws-rota-next" data-none=""><strong>{t.nothing}</strong></section>}
      <div className="ws-rota-two">
        <section><h2>{t.yourWeek}</h2>
          <ol className="ws-rota-own">{days.slice(0, 9).map((day) => { const list = mine.filter((one) => dayAt(one.start, zone) === day); return (
            <li key={day} data-today={day === today || undefined} data-free={!list.length || undefined}><span><b>{sayDay(day, { weekday: 'short' }, lang)}</b>{Number(day.slice(8))}</span>{list.length ? list.map((one) => <button key={one.id} type="button" aria-pressed={one.id === next?.id} style={TONE[postOf(one)?.tone ?? 'neutral']} onClick={() => setPicked(one.id)}><b>{sayTimes(one, zone)}</b><span>{postOf(one)?.name}</span>{one.give ? <ArrowLeftRight aria-hidden="true" /> : null}</button>) : <em>{t.free}</em>}</li>) })}</ol>
        </section>
        {free.length ? <section><h2>{t.upFor}</h2><ul className="ws-rota-free">{free.slice(0, 8).map(({ one, wrong }) => { const from = people.get(one.give?.by ?? ''), taken = one.give?.taker === me.id; return (
          <li key={one.id} style={TONE[postOf(one)?.tone ?? 'neutral']}>{from ? <Who person={from} size={40} /> : <i className="ws-rota-dot" />}<div><b>{sayDay(dayAt(one.start, zone), SHORT, lang)}, {sayTimes(one, zone)}</b><small>{one.give?.to === me.id ? `${called(from)} ${t.asksYou}` : from?.name ?? postOf(one)?.name}{from && postOf(one) ? `, ${postOf(one)!.name}` : ''}{wrong[0] && !taken ? <em>{sayWrong(wrong[0], zone, lang)}</em> : null}</small></div>{taken ? <><span className="ws-rota-waits">{t.waits}</span><button type="button" className="ws-quiet" aria-label={t.undo} onClick={() => untake(box, one)}><Undo2 aria-hidden="true" /></button></> : <>{one.give?.to === me.id ? <button type="button" className="ws-quiet" onClick={() => refuse(box, one)}>{t.no}</button> : null}<button type="button" className="ws-do" onClick={() => take(box, one)}><Check aria-hidden="true" />{t.takeIt}</button></>}</li>) })}</ul></section> : null}
      </div>
    </div>
  )
}

function Next({ one, t, duties, now, own }: { one: Duty; t: T; duties: Duty[]; now: number; own?: string }) {
  const box = useBox(), me = useMe(), { lang } = useHouse(), people = usePeople(), posts = useAll('post'), zone = zoneOf(box), day = dayAt(one.start, zone), today = dayAt(now, zone), post = posts.find((each) => each.id === one.post), on = one.start <= now
  const with_ = duties.filter((each) => each.who && each.who !== me.id && each.start < one.end && each.end > one.start).sort((a, z) => a.start - z.start), long = one.end - one.start, part = (at: number) => Math.max(0, Math.min(100, (at - one.start) / long * 100)), give = one.give, taker = people.get(give?.taker ?? ''), to = people.get(give?.to ?? '')
  return (
    <section className="ws-rota-next" data-on={on || undefined} style={TONE[post?.tone ?? 'action']}>
      <p>{on ? t.now : day === today ? t.today : day === dayAfter(today) ? t.tomorrow : sayDay(day, { weekday: 'long', day: 'numeric', month: 'long' }, lang)}{post ? <span>{post.name}</span> : null}{one.place ? <em>{one.place}</em> : null}</p>
      <strong>{clockOf(one.start, zone)}<i>–</i>{clockOf(one.end, zone)}</strong>
      {own && sayTimes(one, own) !== sayTimes(one, zone) ? <small>{t.yourClock} {sayTimes(one, own)}</small> : null}{one.note ? <small>{one.note}</small> : null}
      <div className="ws-rota-with"><h3>{with_.length ? t.with : t.alone}</h3>{with_.length ? <ul>{with_.slice(0, 7).map((each) => { const person = people.get(each.who ?? ''); return <li key={each.id}><Who person={person} size={30} /><b>{called(person)}</b><span><i data-end={part(each.start) > 45 || undefined} style={{ insetInlineStart: `${part(each.start)}%`, insetInlineEnd: `${100 - part(each.end)}%`, ...TONE[posts.find((p) => p.id === each.post)?.tone ?? 'neutral'] }}>{sayTimes(each, zone)}</i></span></li> })}</ul> : null}</div>
      {on ? null : give ? <footer data-given=""><Who person={taker ?? to ?? me} size={32} /><b>{taker ? `${called(taker)} ${t.wants}. ${t.waits}` : give.cant ? `${t.cannotGo}${give.why ? `: ${give.why}` : ''}` : to ? `${t.offered}: ${called(to)}` : `${t.offered}: ${t.toAll.toLowerCase()}`}</b><button type="button" onClick={() => keep(box, one)}><Undo2 aria-hidden="true" />{t.undo}</button></footer> : <footer>
        <Pop label={t.cannotGo} className="ws-rota-pop" trigger={<button type="button"><CalendarOff aria-hidden="true" />{t.cannotGo}</button>}>{(close) => <form className="ws-rota-why" onSubmit={(event) => { event.preventDefault(); cannot(box, one, String(new FormData(event.currentTarget).get('why') ?? '').trim()); close() }}><input name="why" className="ws-box" placeholder={t.why} aria-label={t.why} autoFocus /><button type="submit" className="ws-do">{t.send}</button></form>}</Pop>
        <Pop label={t.giveAway} className="ws-rota-pop" trigger={<button type="button" data-main=""><ArrowLeftRight aria-hidden="true" />{t.giveAway}</button>}>{(close) => <GiveTo one={one} t={t} close={close} />}</Pop>
      </footer>}
    </section>
  )
}
/** To anybody, or to one person: those who could, first. */
function GiveTo({ one, t, close }: { one: Duty; t: T; close: () => void }) {
  const box = useBox(), { lang } = useHouse(), zone = zoneOf(box), all = useMemo(() => box.all('person').filter((who) => works(who) && who.id !== box.me).map((who) => ({ who, wrong: against(box, one, who.id) })).sort((a, z) => a.wrong.length - z.wrong.length), [box, one])
  const give = (to?: string) => { offer(box, one, to); close() }
  return <ul className="ws-rota-picks"><li><button type="button" onClick={() => give()}><i><ArrowLeftRight aria-hidden="true" /></i><span><b>{t.toAll}</b></span></button></li>{all.map(({ who, wrong }) => <li key={who.id}><button type="button" data-wrong={wrong[0] ? 'soft' : undefined} disabled={wrong.some((each) => HARD.has(each.what))} onClick={() => give(who.id)}><Who person={who} size={34} /><span><b>{who.name}</b>{wrong[0] ? <small>{sayWrong(wrong[0], zone, lang)}</small> : null}</span></button></li>)}</ul>
}
