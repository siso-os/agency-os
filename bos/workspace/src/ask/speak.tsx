// origin: siso build. Speaking to Ask: hold, say it, let go. The words stand where the written ones would, as they are said; the line under them is the voice itself.
import { useRef, useState, type PointerEvent } from 'react'
import { Mic, X } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import type { Hearing, Lang } from './hear.ts'
import { useAskWords } from './say.ts'
import { useWave } from './use-hearing.ts'

/** So far from the button a finger has slid away from it, and nothing is asked. */
const AWAY = 96
const NAMES: Record<Lang, string> = { en: 'English', vi: 'Tiếng Việt' }
const BARS = Array.from({ length: 48 }, (_, n) => n)

export function MicButton({ ear, into, onDrop }: { ear: Hearing; into: Lang; /** It was taken back; what was heard so far. */ onDrop: (words: string) => void }) {
  const t = useAskWords(), by = useRef(false), from = useRef<[number, number]>([0, 0]), on = ear.on || ear.state === 'ends'
  const isAway = (event: PointerEvent) => Math.hypot(event.clientX - from.current[0], event.clientY - from.current[1]) > AWAY
  const [away, setAway] = useState(false)
  return <button type="button" className="ask-mic" data-on={on || undefined} data-away={(on && away) || undefined} aria-pressed={on} aria-label={on ? ear.free ? t.tapAgain : t.letGo : t.speak} title={on ? undefined : t.speakTip} disabled={ear.state === 'ends'} onContextMenu={(event) => event.preventDefault()}
    onPointerDown={(event) => { if (event.button !== 0) return; event.preventDefault(); by.current = true; from.current = [event.clientX, event.clientY]; setAway(false); event.currentTarget.setPointerCapture?.(event.pointerId); void ear.hold(into) }}
    onPointerMove={(event) => { if (event.buttons && ear.on && !ear.free && isAway(event) !== away) setAway(!away) }}
    onPointerUp={(event) => { if (isAway(event) && ear.on && !ear.free) onDrop(ear.drop()); else ear.release(); setAway(false) }} onPointerCancel={() => { onDrop(ear.drop()); setAway(false) }}
    onKeyDown={(event) => { if (event.key !== ' ' && event.key !== 'Enter') return; event.preventDefault(); if (!event.repeat) void ear.hold(into) }} onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); ear.release() } }}
    onClick={() => { if (by.current) by.current = false; else ear.press(into) }}><Mic aria-hidden="true" /></button>
}

/** In place of the field while somebody speaks. */
export function Hears({ ear, into, phone, onLang }: { ear: Hearing; into: Lang; phone: boolean; onLang: (next: Lang) => void }) {
  const t = useAskWords(), line = useRef<HTMLSpanElement>(null), other: Lang = into === 'en' ? 'vi' : 'en'; useWave(line, ear.level)
  return <div className="ask-hears">
    <p lang={into} data-none={!ear.words || undefined}>{ear.words || (ear.state === 'opens' ? t.opensMic : t.hearing)}</p>
    <span ref={line} className="ask-wave" aria-hidden="true">{BARS.map((n) => <i key={n} />)}</span>
    <small><span>{ear.state === 'ends' ? t.lastWords : `${ear.free ? t.tapAgain : t.letGo} · ${phone && !ear.free ? t.slideDrops : t.escDrops}`}</span>
      {ear.free ? <button type="button" title={t.hearIn.replace('{lang}', NAMES[other])} aria-label={t.hearIn.replace('{lang}', NAMES[other])} onClick={() => onLang(other)}>{NAMES[into]}</button> : <span className="sr-only">{t.listensIn.replace('{lang}', NAMES[into])}</span>}</small>
  </div>
}

/** What stands in the way, in one sentence; and before the first time, where the sound goes. */
export function SpeakNote({ ear, name }: { ear: Hearing; /** The business's. */ name: string }) {
  const t = useAskWords(), [ready, setReady] = useState(false)
  if (ready && ear.on) setReady(false)
  if (ear.state === 'asks') return <div className="ask-may" role="group" aria-label={t.speakAsk}><b>{t.speakAsk}</b><p>{t.speakLine}</p><span><Button size="sm" autoFocus onClick={() => { ear.answer(true); setReady(true) }}>{t.speakOn}</Button><Button size="sm" variant="ghost" onClick={() => ear.answer(false)}>{t.speakNot}</Button></span></div>
  if (ear.why) return <p className="ask-why" role="status"><span>{t[`m_${ear.why}`].replace('{business}', name)}</span><button type="button" aria-label={t.shut} onClick={() => ear.hush()}><X aria-hidden="true" /></button></p>
  if (ready && ear.state === 'quiet') return <p className="ask-why" role="status"><span>{t.speakReady}</span></p>
  return null
}
