// origin: siso build. The day, played back: a clock runs over the house's picture, and whatever happened comes up as it happened, with
// who did it. Under it a line for everybody, to pull the hour to where you want it.
import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, History, Inbox, Pause, Play, UsersRound, Zap } from 'lucide-react'
import { getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Bits } from '../agents/deed.tsx'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { TONE } from '../base/glyph.tsx'
import type { Person, Tone } from '../base/model.ts'
import { Faces, Ground } from '../base/parts.tsx'
import { Do } from '../base/do.tsx'
import { clock, dayStart, daysTo, to, words } from '../base/words.ts'
import { about } from '../hands/told.ts'
import { useAsks } from '../modules.tsx'
import { canGoBack, goBack } from '../then/now.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { daysOn } from '../time/hours.ts'
import { figuresOf, filmOf, hoursOf, skyAt } from './film.ts'
import { happened, lineOf, type Happening, type Sort } from './happened.ts'
import { useKept, useKeysOf, useOpening, usePlay } from './use-play.ts'
import './story.css'

const useT = words(
  { play: 'Play', again: 'Play again', stop: 'Pause', before: 'The day before', after: 'The day after', today: 'Today', yesterday: 'Yesterday', agents: 'by agents', people: 'by people', customers: 'by customers', outside: 'Customers', rules: 'Automations', together: 'Together', hour: 'The hour', open: 'Open', step: 'Step into this hour', only: 'Only', everyone: 'Everyone', so: 'The day so far', was: 'That was the day', waits: 'still waits for you', waitMany: 'still wait for you', none: 'A quiet day', nothing: 'Nothing happened here.', begins: 'things happened', beginsOne: 'thing happened' },
  { play: 'Phát', again: 'Phát lại', stop: 'Dừng', before: 'Ngày trước', after: 'Ngày sau', today: 'Hôm nay', yesterday: 'Hôm qua', agents: 'do trợ lý', people: 'do mọi người', customers: 'do khách', outside: 'Khách hàng', rules: 'Tự động', together: 'Cùng nhau', hour: 'Giờ', open: 'Mở', step: 'Bước vào giờ này', only: 'Chỉ', everyone: 'Mọi người', so: 'Ngày hôm nay đến giờ', was: 'Một ngày đã qua', waits: 'việc đang chờ bạn', waitMany: 'việc đang chờ bạn', none: 'Một ngày yên tĩnh', nothing: 'Không có gì xảy ra.', begins: 'việc đã xảy ra', beginsOne: 'việc đã xảy ra' },
)
/** A run of work counts as all the small things in it. */
const manyOf = (of: Happening[]) => of.reduce((all, one) => all + (one.many ?? 1), 0)
const COLOUR: Record<Sort, Tone> = { talk: 'info', customer: 'ok', page: 'action', table: 'action', file: 'action', money: 'warn', word: 'ok', check: 'ok', job: 'action', rule: 'warn', time: 'neutral', day: 'info' }
const HOUR = 3_600_000

export default function Story({ path: [said] }: { path: string[] }) {
  const box = useBox(), t = useT(), { lang, ground } = useHouse(), people = usePeople(), now = useNow(60_000), kept = useKept(box), asks = useAsks(), shifts = useAll('shift')
  const today = dayStart(now), asked = said ? dayStart(dayAt(said)) : Number.NaN
  /** Early in the morning there is more to see of yesterday. */
  const start = useMemo(() => (Number.isNaN(asked) ? (happened(box, today, daysOn(today, 1), lang).length > 3 ? today : [1, 2, 3, 4, 5].map((n) => daysOn(today, -n)).find((day) => happened(box, day, daysOn(day, 1), lang).length > 3) ?? today) : asked), [box, today, asked, lang])
  const all = useMemo(() => happened(box, start, Math.min(daysOn(start, 1), Date.now()), lang), [box, start, lang, kept, now])
  const [only, setOnly] = useState<string>(), list = useMemo(() => (only ? all.filter((one) => lineOf(one) === only) : all), [all, only])
  const { from, until } = useMemo(() => hoursOf(all, start, Date.now()), [all, start]), film = useMemo(() => filmOf(list, from, Math.min(until, Math.max(from, now, list.at(-1)?.at ?? 0))), [list, from, until, now]), times = useMemo(() => list.map((one) => one.at), [list])

  const page = useRef<HTMLDivElement>(null), drawn = useRef(''), hour = useRef(from)
  const draw = (at: number) => {
    hour.current = at
    const box = page.current; if (!box) return
    box.style.setProperty('--at', String((at - from) / (until - from)))
    const says = clock(at); if (says === drawn.current) return
    drawn.current = says; const sky = skyAt(at)
    box.style.setProperty('--night', sky.night.toFixed(3)); box.style.setProperty('--glow', sky.glow.toFixed(3))
    const figures = figuresOf(says); box.querySelectorAll('[data-figure]').forEach((one, n) => { if (one.textContent !== figures[n]) one.textContent = figures[n] ?? '' }); box.querySelector('[role=slider]')?.setAttribute('aria-valuetext', says)
  }
  const { playing, passed, over, play, pause, seek } = usePlay(film, times, draw), ready = list.length > 0
  useOpening(String(start), play, ready)
  const step = (by: 1 | -1) => { const next = by > 0 ? times[passed] : times.slice(0, Math.max(0, passed - 1)).at(-1); if (next !== undefined) seek(next); else seek(by > 0 ? film.until : from) }
  useKeysOf({ ' ': playing ? pause : play, ArrowRight: () => step(1), ArrowLeft: () => step(-1), Home: () => seek(from), End: () => seek(film.until) })

  const behind = list.slice(0, passed), lead = behind.findLast((one) => !one.quiet) ?? behind.at(-1), trail = behind.filter((one) => one !== lead).slice(-3).reverse()
  const kindOf = (one: Happening) => (one.by ? (people.get(one.by)?.agent ? 'agents' : 'people') : one.sort === 'customer' || one.sort === 'money' ? 'customers' : one.sort === 'rule' ? 'agents' : 'people')
  const count = (of: Happening[]) => { const heap = { agents: 0, people: 0, customers: 0 }; for (const one of of) heap[kindOf(one)] += one.many ?? 1; return heap }, whole = count(list), sofar = count(behind), most = Math.max(1, ...Object.values(whole))
  const lanes = useMemo(() => { const heap = new Map<string, Happening[]>(); for (const one of all) { const line = lineOf(one); heap.set(line, [...(heap.get(line) ?? []), one]) } return [...heap].sort((a, z) => Number(['outside', 'rules', 'together'].includes(a[0])) - Number(['outside', 'rules', 'together'].includes(z[0])) || manyOf(z[1]) - manyOf(a[1])) }, [all])
  const day = (at: number) => to('story', dayKey(at)), off = daysTo(start), date = new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: 'long', day: 'numeric', month: 'long' }).format(start)
  const nameOf = (line: string) => (line === 'outside' ? t.outside : line === 'rules' ? t.rules : line === 'together' ? t.together : people.get(line)?.name ?? '?')
  return (
    <div className="ws-film" ref={page} data-over={over || undefined}>
      <section className="ws-film-stage">
        <Ground cover={ground} deep /><i className="ws-film-glow" aria-hidden="true" /><i className="ws-film-night" aria-hidden="true" />
        <div className="ws-film-in">
          <div className="ws-film-time">
            <nav><a href={day(daysOn(start, -1))} aria-label={t.before} title={t.before}><ChevronLeft aria-hidden="true" /></a><h1>{off === 0 ? `${t.today}, ` : off === -1 ? `${t.yesterday}, ` : ''}{date}</h1>{off < 0 ? <a href={day(daysOn(start, 1))} aria-label={t.after} title={t.after}><ChevronRight aria-hidden="true" /></a> : null}</nav>
            <div className="ws-film-run"><p className="ws-film-clock" aria-hidden="true">{[0, 1, 2, 3, 4].map((n) => <span key={n} data-figure="" data-dots={n === 2 || undefined} />)}<small data-figure="" /></p>{ready ? <Do icon={playing ? <Pause /> : <Play />} label={playing ? t.stop : over ? t.again : t.play} onClick={playing ? pause : play} /> : null}</div>
            <dl>{(['agents', 'people', 'customers'] as const).filter((one) => whole[one]).map((one) => <div key={one} data-of={one}><dd>{sofar[one]}</dd><dt>{t[one]}</dt><i aria-hidden="true"><i style={{ transform: `scaleX(${sofar[one] / most})` }} /></i></div>)}</dl>
            {ready && !box.still && canGoBack(box) ? <button type="button" className="ws-film-step" onClick={() => { pause(); const href = lead?.href; void goBack(box, hour.current).then(() => { location.hash = href ?? to('home') }) }}><History aria-hidden="true" />{t.step}</button> : null}
          </div>
          <div className="ws-film-news" aria-live="off">
            {over && ready ? <Ending lanes={lanes} nameOf={nameOf} people={people} title={off === 0 ? t.so : t.was} many={manyOf(list)} waits={off === 0 ? asks.length : 0} />
              : lead ? <><Card key={lead.id} one={lead} person={people.get(lead.by ?? '')} open={t.open} /><ol key={`${lead.id} past`}>{trail.map((one) => <li key={one.id}><Mark one={one} person={people.get(one.by ?? '')} size={26} /><span><b>{one.by ? called(people.get(one.by)) : one.name}</b> <Says one={one} on /></span><time>{clock(one.at)}</time></li>)}</ol></>
              : <div className="ws-film-card" data-first=""><h2>{ready ? `${manyOf(list)} ${manyOf(list) === 1 ? t.beginsOne : t.begins}` : t.none}</h2>{ready ? null : <p>{t.nothing}</p>}</div>}
          </div>
        </div>
      </section>
      {all.length ? <Lanes {...{ lanes, from, until, only, nameOf, people, seek }} label={t.hour} alone={t.only} everyone={t.everyone} now={lead?.at} shifts={shifts.filter((one) => one.start < until && (one.end ?? now) > from).map((one) => ({ who: one.who, from: Math.max(from, one.start), until: Math.min(until, one.end ?? now) }))} onOnly={(line) => setOnly(only === line ? undefined : line)} upTo={passed ? times[passed - 1]! : 0} /> : null}
    </div>
  )
}

function Mark({ one, person, size, all }: { one: Happening; person?: Person; size: number; /** For a whole line, not for one of them. */ all?: boolean }) {
  if (person) return <Who person={person} size={size} />
  if (!all && (one.sort === 'customer' || one.sort === 'money')) return <Who person={{ name: one.name ?? '?' } as Person} size={size} />
  return <i className="ws-film-mark" style={{ ...TONE[COLOUR[one.sort]], inlineSize: size, blockSize: size }} aria-hidden="true">{one.sort === 'rule' ? <Zap /> : one.sort === 'day' ? <UsersRound /> : <Inbox />}</i>
}
/** `on` goes on after a name, so it begins small. */
const Says = ({ one, on }: { one: Happening; on?: boolean }) => <>{one.says.map((piece, n) => (piece.name ? <b key={n}>{piece.words}</b> : <span key={n}>{on && !n ? piece.words.charAt(0).toLowerCase() + piece.words.slice(1) : piece.words}</span>))}</>

function Card({ one, person, open }: { one: Happening; person?: Person; open: string }) {
  const box = useBox()
  return (
    <a className="ws-film-card" href={one.href} aria-label={`${open}: ${one.says.map((piece) => piece.words).join('')}`}>
      <header><Mark one={one} person={person} size={48} /><div><b>{person?.name ?? one.name}</b><small>{person?.role}</small></div><time>{clock(one.at)}</time><ArrowUpRight aria-hidden="true" /></header>
      <h2><Says one={one} /></h2>
      {one.picture ? <img src={one.picture} alt="" /> : null}
      {one.quote && !one.changes ? <blockquote>{one.quote}</blockquote> : null}
      {one.changes ? one.many ? <ul>{one.changes.slice(0, 3).map((each, n) => <li key={n}><b>{about(box, each).name}</b><Bits changes={[each]} named /></li>)}{one.changes.length > 3 ? <li>+{one.changes.length - 3}</li> : null}</ul> : <div className="ws-film-bits"><Bits changes={one.changes} named /></div> : null}
      {one.amount ? <strong>{one.amount}</strong> : null}
      {one.people ? <Faces ids={one.people} size={30} most={7} /> : null}
    </a>
  )
}
/** Where the film stops: who did how much, and what is left for you. */
function Ending({ lanes, nameOf, people, title, many, waits }: { lanes: [string, Happening[]][]; nameOf: (line: string) => string; people: Map<string, Person>; title: string; many: number; waits: number }) {
  const t = useT(), top = lanes.slice(0, 5), most = Math.max(1, ...top.map(([, of]) => manyOf(of)))
  return (
    <div className="ws-film-card" data-end="">
      <h2>{title}<small>{many}</small></h2>
      <ul>{top.map(([line, of], n) => <li key={line} style={{ '--n': n } as CSSProperties}><Mark one={of[0]!} person={people.get(line)} size={30} all /><b>{nameOf(line)}</b><i aria-hidden="true"><i style={{ '--part': manyOf(of) / most } as CSSProperties} data-agent={people.get(line)?.agent || undefined} /></i><em>{manyOf(of)}</em></li>)}</ul>
      {waits ? <a href={to('home')}><b>{waits}</b> {waits === 1 ? t.waits : t.waitMany}<ArrowUpRight aria-hidden="true" /></a> : null}
    </div>
  )
}

interface Work { who: string; from: number; until: number }
function Lanes({ lanes, from, until, only, nameOf, people, seek, label, alone, everyone, shifts, onOnly, upTo, now }: { lanes: [string, Happening[]][]; from: number; until: number; only?: string; nameOf: (line: string) => string; people: Map<string, Person>; seek: (clock: number) => void; label: string; alone: string; everyone: string; shifts: Work[]; onOnly: (line: string) => void; upTo: number; now?: number }) {
  const long = until - from, part = (at: number) => `${((at - from) / long * 100).toFixed(3)}%`, hours = Array.from({ length: Math.round(long / HOUR) }, (_, n) => from + n * HOUR), each = hours.length > 14 ? 3 : hours.length > 9 ? 2 : 1, times = lanes.flatMap(([line, of]) => (only && only !== line ? [] : of.map((one) => one.at)))
  /** Close to something it stops there and not beside it. */
  const pull = (event: PointerEvent<HTMLElement>) => { const box = event.currentTarget.getBoundingClientRect(), at = from + long * Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)), next = times.reduce((best, one) => (Math.abs(one - at) < Math.abs(best - at) ? one : best), Infinity); seek(Math.abs(next - at) < long * 7 / box.width ? next : at) }
  return (
    <section className="ws-film-lanes" aria-label={everyone}>
      <div className="ws-film-names"><span />{lanes.map(([line, of]) => <button key={line} type="button" aria-pressed={only === line} title={`${alone} ${nameOf(line)}`} data-out={(only && only !== line) || undefined} onClick={() => onOnly(line)}><Mark one={of[0]!} person={people.get(line)} size={26} all /><b>{nameOf(line)}</b><em>{manyOf(of)}</em></button>)}</div>
      <div className="ws-film-track" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(long / 60_000)} aria-valuenow={Math.round(((now ?? from) - from) / 60_000)}
        onPointerDown={(event) => { if (event.button) return; event.currentTarget.setPointerCapture(event.pointerId); pull(event) }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pull(event) }}>
        <div className="ws-film-hours" aria-hidden="true">{hours.map((at, n) => <span key={at} style={{ insetInlineStart: part(at) }} data-near={n % (each * 2) !== 0 || undefined}>{n % each === 0 ? clock(at) : null}</span>)}</div>
        {lanes.map(([line, of]) => (
          <div key={line} className="ws-film-lane" data-out={(only && only !== line) || undefined} aria-hidden="true">
            {shifts.filter((one) => one.who === line).map((one) => <s key={one.from} style={{ insetInlineStart: part(one.from), inlineSize: `${(one.until - one.from) / long * 100}%` }} />)}
            {of.map((one) => <i key={one.id} style={{ ...TONE[COLOUR[one.sort]], insetInlineStart: part(one.since ?? one.at), ...(one.since ? { inlineSize: `calc(${(one.at - one.since) / long * 100}% + 14px)` } : {}) }} data-on={one.at <= upTo || undefined} data-quiet={one.quiet || undefined} data-long={!!one.since || undefined} title={`${clock(one.at)} ${one.says.map((piece) => piece.words).join('')}`} />)}
          </div>
        ))}
        <div className="ws-film-head" aria-hidden="true"><i /></div>
      </div>
    </section>
  )
}
