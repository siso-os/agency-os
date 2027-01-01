// origin: siso build. The bar under a page that shows the past: the hour, what happened in it, and a day to pull it through. People are
// above the line and agents under it. The page over it is the real page, as it stood then.
import { useDeferredValue, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, History, Pause, Play, Route, SkipForward, Undo2 } from 'lucide-react'
import { getLocale, intlLocale, Select, useToast } from '@siso-blocks/bos/ui'
import { Bits } from '../agents/deed.tsx'
import { Who } from '../agents/face.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { PAGED, type Person } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { clock, dayStart, usePath, words } from '../base/words.ts'
import { filmOf, hoursOf, skyAt } from '../story/film.ts'
import { useKeysOf, usePlay } from '../story/use-play.ts'
import { daysOn } from '../time/hours.ts'
import { beatsOf, type Beat } from './beats.ts'
import { bring, lostAt, type Lost } from './bring.ts'
import { Bin } from './recycle.tsx'
import { comeBack } from './now.ts'
import type { Then } from './then.ts'
import { useFrame, useRewind, useTried } from './use-bar.ts'
import './then.css'
import { called } from '../base/called.ts'

const useT = words(
  { changed: 'Changed that day', order: 'Orders', bill: 'Bills', payment: 'Payments', row: 'Rows', blocked: 'A parent is missing or a record must be reversed in its own book.', bar: 'The past', hour: 'The hour', play: 'Play', stop: 'Pause', along: 'Go where it happens', stay: 'Stay on this page', speed: 'Speed', before: 'The day before', after: 'The day after', today: 'Today', yesterday: 'Yesterday', next: 'The next thing', nothing: 'Nothing had happened yet', quiet: 'A quiet day', tried: 'This is how it was. Go back to now to change it.', bring: 'Bring it back', brings: 'Bring back', other: 'is not here any more', others: 'other than now', was: 'Then and now', done: 'Brought back', undo: 'Undo', things: 'thing|things', now: 'Back to now' },
  { changed: 'Đã đổi trong ngày', order: 'Đơn hàng', bill: 'Hoá đơn', payment: 'Thanh toán', row: 'Dòng', blocked: 'Thiếu mục cha hoặc phải đảo giao dịch trong sổ tương ứng.', bar: 'Quá khứ', hour: 'Giờ', play: 'Phát', stop: 'Dừng', along: 'Đi theo việc xảy ra', stay: 'Ở lại trang này', speed: 'Tốc độ', before: 'Ngày trước', after: 'Ngày sau', today: 'Hôm nay', yesterday: 'Hôm qua', next: 'Việc tiếp theo', nothing: 'Chưa có gì xảy ra', quiet: 'Một ngày yên tĩnh', tried: 'Đây là lúc đó. Hãy về hiện tại để thay đổi.', bring: 'Lấy lại', brings: 'Lấy lại', other: 'không còn ở đây', others: 'khác bây giờ', was: 'Lúc đó và bây giờ', done: 'Đã lấy lại', undo: 'Hoàn tác', things: 'mục', now: 'Về hiện tại' },
)
const COLUMNS = 96, FASTER: Record<number, number> = { 1: 2, 2: 4, 4: 1 }

export default function Bar({ then }: { then: Then }) { return <Day key={`${then.stretch.from}/${then.stretch.kind ?? ''}`} then={then} /> }

function Day({ then }: { then: Then }) {
  const live = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), { toast } = useToast(), path = usePath(), tried = useTried(then), root = useRef<HTMLElement>(null), line = useRef<HTMLDivElement>(null)
  const turns = useSyncExternalStore(then.hear, () => then.turns), [along, setAlong] = useState(true), [speed, setSpeed] = useState(1)
  useFrame(root)
  const { from: start, until: end } = then.stretch, beats = useMemo(() => beatsOf(then, lang), [then, lang])
  const { from, until } = useMemo(() => hoursOf(beats, start, Date.now()), [beats, start]), last = Math.max(from + 1, Math.min(until, end))
  const film = useMemo(() => filmOf(beats, from, last, 240 / speed, 1.6, .75), [beats, from, last, speed]), times = useMemo(() => beats.map((one) => one.at), [beats])
  const drawn = useRef(''), went = useRef(''), goes = useRef(false)
  const draw = (at: number) => {
    const box = root.current; if (!box) return
    box.style.setProperty('--at', String((at - from) / (until - from))); then.to(at)
    const says = clock(at)
    if (says !== drawn.current) {
      drawn.current = says; const sky = skyAt(at), frame = box.closest<HTMLElement>('.bos-notch')
      frame?.style.setProperty('--night', sky.night.toFixed(3)); frame?.style.setProperty('--glow', sky.glow.toFixed(3))
      const face = box.querySelector('.ws-era-clock'); if (face) face.textContent = says
      line.current?.setAttribute('aria-valuetext', says); line.current?.setAttribute('aria-valuenow', String(Math.round((at - from) / 60_000)))
    }
    // On the way to the next thing, the page goes there first: it is seen happening.
    if (!goes.current) return
    const next = beats.find((one) => one.at > at && !one.quiet && one.path), before = beats.findLast((one) => one.at <= at && !one.quiet)
    if (next?.path && at > (before?.at ?? 0) && next.path !== went.current) { went.current = next.path; location.hash = `#/${next.path}` }
  }
  const { playing, passed, over, play, pause, seek, show } = usePlay(film, times, draw, then.at)
  goes.current = playing && along
  useRewind(then, from + (last - from) * .42, (at) => show(film.secondOf(at)))
  const step = (by: 1 | -1) => { const next = by > 0 ? times[passed] : times.slice(0, Math.max(0, passed - 1)).at(-1); seek(next ?? (by > 0 ? film.until : from)) }
  const begin = () => { went.current = ''; play() }
  useKeysOf({ ' ': playing ? pause : begin, ArrowRight: () => step(1), ArrowLeft: () => step(-1), Escape: comeBack })
  const lead = beats.slice(0, passed).findLast((one) => !one.quiet)

  const pull = (event: PointerEvent<HTMLDivElement>) => { const { left, width } = event.currentTarget.getBoundingClientRect(); seek(Math.min(last, from + Math.min(1, Math.max(0, (event.clientX - left) / width)) * (until - from))) }
  const day = Math.round((start - dayStart(Date.now())) / 86_400_000), date = new Intl.DateTimeFormat(intlLocale(getLocale()), day > -2 ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short' }).format(start)
  const said = useSyncExternalStore(live.subscribe, () => live.changes), look = useDeferredValue(playing ? -1 : turns), where = path.join('/')
  const lost = useMemo(() => (look < 0 ? [] : lostAt(then.box, live, where.split('/').map(decodeURIComponent))), [look, where, said, then, live])
  const fetch = (some: Lost[]) => { if (!bring(then.box, live, some)) { toast({ type: 'error', title: t.blocked }); return }; comeBack(); toast({ type: 'success', title: t.done, description: some.length === 1 ? some[0]!.name : some.map((one) => one.name).slice(0, 3).join(', ') + (some.length > 3 ? ` +${some.length - 3}` : ''), action: { label: t.undo, onClick: () => { live.undo() } } }) }
  const hours = Math.round((until - from) / 3_600_000), every = Math.max(1, Math.ceil(hours / 8))
  return (
    <section className="ws-era" ref={root} aria-label={t.bar} data-tried={tried || undefined}>
      <div className="ws-era-when">
        <b className="ws-era-clock" aria-hidden="true" />
        <nav><button type="button" aria-label={t.before} title={t.before} disabled={then.stretch.since >= start} onClick={() => { void then.go(daysOn(then.at, -1)) }}><ChevronLeft aria-hidden="true" /></button><span>{day === 0 ? t.today : day === -1 ? t.yesterday : date}{day > -2 ? <i> {date}</i> : null}</span><button type="button" aria-label={t.after} title={t.after} disabled={day >= 0} onClick={() => { void then.go(daysOn(then.at, 1)) }}><ChevronRight aria-hidden="true" /></button></nav>
      </div>
      <div className="ws-era-day">
        {then.stretch.window ? <label>{t.changed} <Select value={then.stretch.kind ?? ''} onChange={event => {
          const kind = PAGED.find(of => of === event.target.value)
          void then.go(then.at, kind ?? '').catch(error => toast({ type: 'error', title: String(error) }))
        }}>
          <option value="">{PAGED.map(of => t[of]).join(' · ')}</option>
          {PAGED.map(of => <option key={of} value={of}>{t[of]}</option>)}
        </Select></label> : null}
        <p className="ws-era-says" role="status">{tried ? <><History aria-hidden="true" /><span>{t.tried}</span></> : lead ? <Told key={lead.id} one={lead} person={people.get(lead.by ?? '')} /> : <span>{beats.length ? t.nothing : t.quiet}</span>}</p>
        <div ref={line} className="ws-era-line" role="slider" tabIndex={0} aria-label={t.hour} aria-valuemin={0} aria-valuemax={Math.round((until - from) / 60_000)} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pull(event) }} onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) pull(event) }}>
          <Bars beats={beats} from={from} until={until} people={people} /><i className="ws-era-now" aria-hidden="true" />
        </div>
        <ol className="ws-era-hours" aria-hidden="true">{Array.from({ length: Math.floor(hours / every) + 1 }, (_, n) => <li key={n} style={{ '--x': (n * every) / hours } as CSSProperties}>{clock(from + n * every * 3_600_000)}</li>)}</ol>
      </div>
      <div className="ws-era-do">
        <Bin box={live} />
        <button type="button" className="ws-era-home" onClick={comeBack}><History aria-hidden="true" /><span>{t.now}</span></button>
        {lost.length ? <Back lost={lost} onBring={fetch} /> : null}
        <button type="button" className="ws-era-small" aria-pressed={along} aria-label={along ? t.along : t.stay} title={along ? t.along : t.stay} onClick={() => setAlong(!along)}><Route aria-hidden="true" /></button>
        <button type="button" className="ws-era-small" aria-label={`${t.speed} ${speed}×`} title={t.speed} onClick={() => setSpeed(FASTER[speed]!)}>{speed}×</button>
        <button type="button" className="ws-era-small" data-wide="" aria-label={t.next} title={t.next} disabled={over} onClick={() => step(1)}><SkipForward aria-hidden="true" /></button>
        <button type="button" className="ws-era-play" aria-label={playing ? t.stop : t.play} title={playing ? t.stop : t.play} onClick={playing ? pause : begin}>{playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
      </div>
    </section>
  )
}

function Told({ one, person }: { one: Beat; person?: Person }) {
  const { lang } = useHouse()
  return <><Who person={person ?? ({ name: one.name ?? '?' } as Person)} size={24} /><span><b>{person ? called(person, lang) : one.name}</b> {one.says.map((piece, n) => { const words = n ? piece.words : piece.words.replace(/^./, (first) => first.toLowerCase()); return piece.name ? <b key={n}>{words}</b> : <span key={n}>{words}</span> })}{one.quote ? <q>{one.quote}</q> : null}</span>{one.changes?.length ? <Bits changes={one.changes} /> : null}</>
}

/** How much happened, by the quarter of an hour or so: people up, agents down. What is still to come is faint. */
function Bars({ beats, from, until, people }: { beats: Beat[]; from: number; until: number; people: Map<string, Person> }) {
  const bars = useMemo(() => {
    const up = Array.from({ length: COLUMNS }, () => 0), down = Array.from({ length: COLUMNS }, () => 0)
    for (const one of beats) { const n = Math.min(COLUMNS - 1, Math.max(0, Math.floor(((one.at - from) / (until - from)) * COLUMNS))), side = one.by && people.get(one.by)?.agent ? down : up; side[n]! += one.quiet ? .5 : Math.sqrt(one.many) }
    const most = Math.max(2.5, ...up, ...down), high = (n: number) => (n ? 3 + (n / most) * 19 : 0)
    return <>{up.map((n, i) => (n ? <rect key={`u${i}`} x={i + .16} width={.68} y={23 - high(n)} height={high(n)} /> : null))}{down.map((n, i) => (n ? <rect key={`d${i}`} data-agent="" x={i + .16} width={.68} y={25} height={high(n)} /> : null))}</>
  }, [beats, from, until, people])
  return <>{['later', 'past'].map((one) => <svg key={one} data-of={one} viewBox={`0 0 ${COLUMNS} 48`} preserveAspectRatio="none" aria-hidden="true">{bars}</svg>)}</>
}

function Back({ lost, onBring }: { lost: Lost[]; onBring: (some: Lost[]) => void }) {
  const t = useT(), [out, setOut] = useState<string[]>([]), left = lost.filter((one) => !out.includes(one.id)), only = lost.length === 1 ? lost[0]! : null
  return (
    <Pop label={t.was} align="end" side="top" className="ws-era-lost" trigger={<button type="button" className="ws-era-bring"><Undo2 aria-hidden="true" /><span>{only ? t.bring : t.brings}</span>{only ? null : <em>{lost.length}</em>}</button>}>
      {(close) => <>
        <ul>{lost.slice(0, 40).map((one) => { const on = !out.includes(one.id); return <li key={one.id}><button type="button" role="checkbox" aria-checked={on} onClick={() => setOut(on ? [...out, one.id] : out.filter((id) => id !== one.id))}><i aria-hidden="true">{on ? <Check /> : null}</i><span><b>{one.name}</b><small>{one.bits ? one.bits.length ? one.bits.slice(0, 4).join(', ') : t.others : t.other}</small></span></button></li> })}</ul>
        <footer><button type="button" className="ws-do" disabled={!left.length} onClick={() => { close(); onBring(left) }}><Undo2 aria-hidden="true" /><span>{left.length === 1 ? t.bring : `${t.brings} ${left.length}`}</span></button></footer>
      </>}
    </Pop>
  )
}
