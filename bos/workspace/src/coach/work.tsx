// origin: siso build. The work itself, on the left of a look: a talk, a call that was written down, something practised, a film with its marks. A place in it can be pressed, and what was said about it stands there as a number.
import { MapPin, ChevronLeft, ChevronRight } from 'lucide-react'
import { Button, Textarea } from '@siso-blocks/bos/ui'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Practice, Score } from '../base/model.ts'
import { useKept } from '../files/use-kept.ts'
import { clockOf as hourOf } from '../rota/say.ts'
import { zoneOf } from '../base/clock.ts'
import { clockOf, jump, markAt } from './film.ts'
import { partNamed } from './play.ts'
import { turnsIn } from './score.ts'
import { usePlayer } from './use-film.ts'
import { useT } from './words.ts'

/** Which lines speak of a place: its number, in the order of the lines. */
export type Pins = { n: number; at: string; words: string }[]
export interface Aim { pins: Pins; /** The place that is shown now. */ shown?: string; /** Set while a place is asked for, or can be given. */ onPlace?: (at: string) => void; /** It is waited for. */ aims?: boolean }
interface Said { id: string; mine: boolean; name: string; words: string; when?: string }

export function Work({ on, who, ...aim }: { on: Score['on']; who: string } & Aim) {
  const box = useBox(), t = useT(), people = usePeople(), zone = zoneOf(box), name = called(people.get(who)) || '…'
  if (on.of === 'thread') {
    const thread = box.one('thread', on.id)
    return <Talk {...aim} said={turnsIn(box, on.id).map((one) => ({ id: one.id, mine: one.way === 'out' && one.by === who, name: one.way === 'in' ? thread?.who.name ?? '…' : called(people.get(one.by)) || '…', words: one.words, when: hourOf(one.at, zone) }))} />
  }
  if (on.of === 'call') { const call = box.one('call', on.id); return <div className="co-note"><p>{call?.words || t.nothingKept}</p></div> }
  if (on.of === 'practice') {
    const one = box.one('practice', on.id); if (!one) return <div className="co-note"><p>{t.gone}</p></div>
    return one.how === 'film' ? <Film {...aim} one={one} /> : <Talk {...aim} said={(one.said ?? []).map((each) => ({ id: each.id, mine: each.by === 'me', name: each.by === 'me' ? name : partNamed(one.name)?.who ?? one.name, words: each.words }))} />
  }
  if (on.of === 'file') return <Film {...aim} one={{ film: on.id }} />
  return <div className="co-note"><p>{t.nothingKept}</p></div>
}

function Talk({ said, pins, shown, onPlace, aims }: { said: Said[] } & Aim) {
  const t = useT()
  return <ol className="co-talk" data-aims={aims || undefined}>{said.map((one, n) => {
    const own = pins.filter((pin) => pin.at === one.id), inside = <><span>{one.words}</span>{own.length ? <span className="co-pins">{own.map((pin) => <i key={pin.n} title={pin.words}>{pin.n}</i>)}</span> : null}</>
    return <li key={one.id} id={`co-at-${one.id}`} data-mine={one.mine || undefined} data-shown={shown === one.id || undefined}>
      {said[n - 1]?.name !== one.name || said[n - 1]?.mine !== one.mine ? <small>{one.name}{one.when ? <time>{one.when}</time> : null}</small> : null}
      {onPlace && one.mine ? <button type="button" title={t.here} onClick={() => onPlace(one.id)}>{inside}</button> : <p>{inside}</p>}
    </li>
  })}</ol>
}

/** The film, and what was pressed while it ran. A press on a mark goes there. */
export function Film({ one, pins, shown, onPlace, src }: { one: Pick<Practice, 'film' | 'marks'>; src?: string } & Aim) {
  const t = useT(), box = useBox(), kept = useKept(one.film ? box.one('file', one.film) ?? { id: one.film } : undefined, !src), url = src ?? kept, { ms, goTo, props } = usePlayer(), marks = one.marks ?? [], now = markAt(marks, ms), go = (way: 1 | -1) => { const at = jump(marks, ms, way); if (at) goTo(at.at) }
  return <div className="co-film">
    {url ? <video {...props} key={url} src={shown ? `${url}#t=${Number(shown) / 1000}` : url} controls playsInline preload="metadata" /> : <p className="co-film-none">{t.noFilm}</p>}
    {marks.length ? <div className="co-film-go"><button type="button" className="co-press" aria-label={t.up} disabled={!jump(marks, ms, -1)} onClick={() => go(-1)}><ChevronLeft aria-hidden="true" /></button><b>{now?.words ?? ''}</b><button type="button" className="co-press" aria-label={t.next} disabled={!jump(marks, ms, 1)} onClick={() => go(1)}><ChevronRight aria-hidden="true" /></button></div> : null}
    {onPlace ? <Button variant="secondary" size="sm" disabled={!url} onClick={() => onPlace(String(Math.round(ms)))}><MapPin aria-hidden="true" />{t.here} <span className="co-num">{clockOf(ms)}</span></Button> : null}
    <ol className="co-marks" aria-label={t.marks}>{[...marks.map((mark) => ({ key: mark.id, at: mark.at, words: mark.words, n: 0 })), ...pins.map((pin) => ({ key: `pin-${pin.n}`, at: Number(pin.at), words: pin.words, n: pin.n }))].sort((a, z) => a.at - z.at).map((mark) => <li key={mark.key}><button type="button" aria-current={now?.id === mark.key ? 'true' : undefined} onClick={() => goTo(mark.at)}><span className="co-num">{clockOf(mark.at)}</span><span>{mark.words}</span>{mark.n ? <i>{mark.n}</i> : null}</button></li>)}</ol>
  </div>
}

/** One sentence written by hand: kept with a press, or let go. */
export function Say({ label, hint, value = '', does, onSay, onLeave, minor }: { label: string; hint: string; value?: string; does?: string; onSay: (words: string) => void; onLeave?: () => void; minor?: boolean }) {
  const t = useT(), { lang } = useHouse()
  return <form className="co-say" lang={lang} onSubmit={(event) => { event.preventDefault(); onSay(String(new FormData(event.currentTarget).get('words') ?? '')); event.currentTarget.reset() }}>
    <label><b>{label}</b><Textarea name="words" rows={2} required maxLength={600} defaultValue={value} placeholder={hint} /></label>
    <div>{onLeave ? <Button type="button" variant="ghost" onClick={onLeave}>{t.cancel}</Button> : null}<Button type="submit" variant={minor ? 'secondary' : 'default'}>{does ?? t.keep}</Button></div>
  </form>
}
