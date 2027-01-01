// origin: siso build. The round through every page, as a bar under the app: it takes room of its own and covers nothing, so each page stays one to press and try.
import { useEffect, useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight, ChevronUp, MousePointer2, Pause, Play } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { PagePicture } from '../base/art.tsx'
import { words } from '../base/words.ts'
import { backToMe, useAs } from '../roles/door.ts'
import { endRound, turnRound, type Round } from './ask.ts'
import { DutyCard } from './card.tsx'
import { useDuty } from './duties.ts'
import { Greet, wasThrough } from './greet.tsx'
import { showHow, useHow } from './how.ts'
import { PageMap } from './map.tsx'
import { play, usePlay } from './play.ts'
import { useEveryPage } from './use-every-page.ts'
import { useJobLink } from './use-job.ts'
import { ahead, goOn, hush, useVoice, useVoiceIn } from './voice.ts'
import './every-page.css'

const useT = words(
  { round: 'Every page, one after another', back: 'Page before', next: 'Next', show: 'Show me', then: 'Next: {it}', done: 'Done', all: 'All pages', runs: 'Play it for me', rests: 'Pause', seen: 'That was every page of yours. Look round as long as you like.' },
  { round: 'Xem lần lượt từng trang', back: 'Trang trước', next: 'Tiếp', show: 'Chỉ cho tôi', then: 'Tiếp: {it}', done: 'Xong', all: 'Tất cả các trang', runs: 'Tự chạy cho tôi xem', rests: 'Tạm dừng', seen: 'Đó là tất cả các trang của bạn. Cứ xem thêm bao lâu tuỳ thích.' },
)

export default function RoundBar({ at, round }: { at: string; round: Round }) {
  const it = useEveryPage(at, round), t = useT(), [open, setOpen] = useState(false), as = useAs(), { toast } = useToast(), how = useHow(), { stop, on } = it, duty = useDuty(stop?.id ?? '', it.lang), greets = !!round.greet && !round.job && !as
  // At the end the question comes back, with a tick on what was gone through.
  const next = () => { hush(); if (on) return on.run(); play(false); if (round.job) { toast({ title: t.seen }); return endRound() } wasThrough(as?.role ?? round.part ?? 'every'); if (as) void backToMe(); turnRound({ greet: true, only: undefined, before: undefined, part: undefined }) }
  const plays = usePlay(it.away || greets || open ? '' : at, it.away || greets || open ? undefined : duty?.[as ? 1 : 0], next)
  useEffect(() => () => play(false), [])
  useJobLink(round); useVoiceIn(round.voice)
  // What is said first is there when the question is answered.
  const { files } = useVoice(), first = greets ? duty : undefined
  useEffect(() => { if (first) ahead([first[0], first[1]]) }, [first, files])
  if (!stop) return null
  const back = it.back && (() => { hush(); it.back!() })
  const keys = (event: KeyboardEvent) => { if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return; if (event.key === 'ArrowRight' && on) { event.preventDefault(); next() } if (event.key === 'ArrowLeft' && back) { event.preventDefault(); back() } }
  return <>
    {duty && !how && !it.away && !greets && !round.turns ? <DutyCard stop={stop} duty={duty} then={on?.id} /> : null}
    <nav className="ws-every" aria-label={t.round} data-plays={plays || undefined} data-job={round.job} onKeyDown={keys}>
      <i className="ws-every-line" aria-hidden="true" style={{ inlineSize: `${(it.n / it.of) * 100}%` }} />
      <button type="button" className="ws-every-back" aria-label={t.back} disabled={!back} onClick={back}><ChevronLeft aria-hidden="true" /></button>
      <button type="button" className="ws-every-here" aria-expanded={open} aria-label={`${stop.label}, ${it.n} / ${it.of}. ${t.all}`} onClick={() => { play(false); setOpen(true) }}>
        <PagePicture id={stop.id} icon={stop.module.icon} size={40} />
        <span><b><span>{stop.label}</span><ChevronUp aria-hidden="true" /></b> <span><small>{it.n} / {it.of}</small> <em>{stop.line}</em></span></span>
      </button>
      <button type="button" className="ws-every-play" aria-label={plays ? t.rests : t.runs} title={plays ? t.rests : t.runs} onClick={() => { if (plays) hush(); else goOn(); play(!plays) }}>{plays ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
      <button type="button" className="ws-every-show" title={t.show} disabled={it.away || plays} onClick={() => showHow(stop.id)}><MousePointer2 aria-hidden="true" /><span>{t.show}</span></button>
      <Button size="lg" className="ws-every-next" title={on ? t.then.replace('{it}', on.label) : undefined} onClick={next}>{on ? t.next : t.done}{on ? <ChevronRight aria-hidden="true" /> : null}</Button>
      <p className="sr-only" role="status">{`${stop.label}. ${stop.line}`}</p>
    </nav>
    <PageMap open={open} onClose={() => setOpen(false)} it={it} round={round} />
    <Greet open={greets} it={it} round={round} />
  </>
}
