// origin: siso build. The piece itself, version by version, and what should change on it: a place on a picture, a moment of a film. A mark is ticked off when it is done.
import { useState } from 'react'
import { Check, MapPin, X } from 'lucide-react'
import { Button, Input, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import type { Commission, CommissionTry } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { day } from '../deliver/say.ts'
import { clockOf, isOpen, mark, markDone } from './piece.ts'
import { useNames } from './parts.tsx'
import { noSays, useT } from './say.ts'
import { useFile, useFilm } from './use.ts'

type Put = { x?: number; y?: number; sec?: number }
export function Proof({ one }: { one: Commission }) {
  const t = useT(), [chosen, setChosen] = useState<string>(), at = one.tries.findIndex((each) => each.id === chosen), n = at < 0 ? one.tries.length - 1 : at, shown = one.tries[n]
  if (!shown) return <p className="ws-bsp-none"><b>{t.noVersion}</b>{t.noVersionLine}</p>
  return <>
    <Version key={shown.id} one={one} shown={shown} />
    {one.tries.length > 1 ? <div className="ws-bsp-versions" role="group" aria-label={t.piece}>{one.tries.map((each, k) => <button key={each.id} type="button" aria-pressed={k === n} onClick={() => setChosen(each.id)}>{fill(t.version, { n: k + 1 })}</button>)}</div> : null}
  </>
}
function Version({ one, shown }: { one: Commission; shown: CommissionTry }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), src = useFile(shown.file), names = useNames(), { film, at, goTo } = useFilm(), [aims, setAims] = useState(false), [put, setPut] = useState<Put>(), [words, setWords] = useState(''), on = (time: number) => day(dayIn(time, zoneOf(box)))
  const marks = one.marks.filter((each) => each.try === shown.id), open = isOpen(one), stop = () => { setAims(false); setPut(undefined); setWords('') }, last = one.tries.at(-1) === shown
  const keep = () => { const no = mark(box, one.id, { try: shown.id, ...put }, words); if (no) toast({ type: 'error', title: noSays(lang, no) }); else stop() }
  const point = (event: React.MouseEvent) => { if (!aims) return; const { left, top, width, height } = event.currentTarget.getBoundingClientRect(); setPut({ x: Math.round(((event.clientX - left) / width) * 1000) / 1000, y: Math.round(((event.clientY - top) / height) * 1000) / 1000 }) }
  const said = shown.said ? `${fill(shown.said.yes ? t.saidYes : t.saidNo, { w: shown.said.by ? names(shown.said.by) || t.them : t.them, d: on(shown.said.at) })}${shown.said.by ? '' : `, ${t.onPage}`}` : last && one.state === 'check' ? (shown.seen ? fill(t.seenOn, { d: on(shown.seen) }) : t.notSeen) : ''
  return (
    <div className="ws-bsp-proof">
      <div className="ws-bsp-stage" data-aims={aims || undefined}>
        {shown.film ? <video ref={film} {...(src ? { src } : {})} controls playsInline preload="metadata" /> : <div className="ws-bsp-canvas" onClick={point}>{src ? <img src={src} alt={one.title} draggable={false} /> : <span data-wait="" />}
          {marks.map((each, k) => (each.x === undefined || each.y === undefined ? null : <i key={each.id} data-done={each.done ? '' : undefined} style={{ insetInlineStart: `${each.x * 100}%`, insetBlockStart: `${each.y * 100}%` }}>{k + 1}</i>))}{put?.x === undefined ? null : <i data-new="" style={{ insetInlineStart: `${put.x * 100}%`, insetBlockStart: `${(put.y ?? 0) * 100}%` }}>{marks.length + 1}</i>}</div>}
      </div>
      <div className="ws-bsp-under"><p>{said}{shown.words ? <span>{shown.words}</span> : null}</p>{open && !aims && !put ? <button type="button" className="ws-quiet" onClick={() => (shown.film ? setPut({ sec: at() }) : setAims(true))}><MapPin aria-hidden="true" />{shown.film ? t.markFilm : t.mark}</button> : null}</div>
      {aims && !put ? <p className="ws-bsp-aim" role="status">{t.markStop}<button type="button" className="ws-quiet" onClick={stop}><X aria-hidden="true" />{t.cancel}</button></p> : null}
      {put ? <form className="ws-bsp-put" onSubmit={(event) => { event.preventDefault(); keep() }}><label><span>{t.markWhat}{put.sec === undefined ? '' : ` ${clockOf(put.sec)}`}</span><Input value={words} autoFocus maxLength={400} placeholder={t.markHint} onChange={(event) => setWords(event.target.value)} /></label><Button type="button" variant="ghost" onClick={stop}>{t.cancel}</Button><Button type="submit" variant="outline" disabled={!words.trim()}>{t.markPut}</Button></form> : null}
      {marks.length ? <ol className="ws-bsp-marks" aria-label={t.toChange}>{marks.map((each, k) => (
        <li key={each.id} data-done={each.done ? '' : undefined}>
          {each.sec === undefined ? <b>{k + 1}</b> : <button type="button" className="ws-bsp-sec" aria-label={fill(t.goTo, { t: clockOf(each.sec) })} onClick={() => goTo(each.sec!)}>{clockOf(each.sec)}</button>}
          <span>{each.words}<small>{each.by ? names(each.by) : t.theirs}</small></span>
          {each.done || !open ? null : <button type="button" className="ws-quiet" onClick={() => markDone(box, one.id, each.id)}><Check aria-hidden="true" />{t.markDone}</button>}
        </li>))}</ol> : null}
    </div>
  )
}
