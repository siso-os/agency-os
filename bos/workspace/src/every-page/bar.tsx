// origin: siso build. The round through every page, as a bar under the app: it takes room of its own and covers nothing, so each page stays one to press and try.
import { useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight, ChevronUp, MousePointer2 } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { PagePicture } from '../base/art.tsx'
import { words } from '../base/words.ts'
import type { Round } from './ask.ts'
import { showHow } from './how.ts'
import { Pages } from './pages.tsx'
import { useEveryPage } from './use-every-page.ts'
import './every-page.css'

const useT = words(
  { round: 'Every page, one after another', back: 'Page before', next: 'Next', show: 'Show me', then: 'Next: {it}', done: 'Done', all: 'How to use this page, and all pages', over: 'That was every page', overLine: 'You have opened {n} of {of}.' },
  { round: 'Xem lần lượt từng trang', back: 'Trang trước', next: 'Tiếp', show: 'Chỉ cho tôi', then: 'Tiếp: {it}', done: 'Xong', all: 'Cách dùng trang này và tất cả các trang', over: 'Bạn đã xem hết các trang', overLine: 'Đã mở {n} trên {of} trang.' },
)

export default function RoundBar({ at, round }: { at: string; round: Round }) {
  const it = useEveryPage(at, round), t = useT(), { toast } = useToast(), [open, setOpen] = useState(false)
  if (!it.stop) return null
  const { stop, on } = it
  const next = () => { if (on) return on.run(); toast({ type: 'success', title: t.over, description: t.overLine.replace('{n}', String(it.of)).replace('{of}', String(it.of)) }); it.end() }
  const keys = (event: KeyboardEvent) => { if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return; if (event.key === 'ArrowRight' && on) { event.preventDefault(); on.run() } if (event.key === 'ArrowLeft' && it.back) { event.preventDefault(); it.back() } }
  return <>
    <nav className="ws-every" aria-label={t.round} onKeyDown={keys}>
      <i className="ws-every-line" aria-hidden="true" style={{ inlineSize: `${(it.n / it.of) * 100}%` }} />
      <button type="button" className="ws-every-back" aria-label={t.back} disabled={!it.back} onClick={it.back}><ChevronLeft aria-hidden="true" /></button>
      <button type="button" className="ws-every-here" aria-expanded={open} aria-label={`${stop.label}, ${it.n} / ${it.of}. ${t.all}`} onClick={() => setOpen(true)}>
        <PagePicture id={stop.id} icon={stop.module.icon} size={40} />
        <span><b><span>{stop.label}</span><ChevronUp aria-hidden="true" /></b> <span><small>{it.n} / {it.of}</small> <em>{stop.line}</em></span></span>
      </button>
      <button type="button" className="ws-every-show" title={t.show} disabled={it.away} onClick={() => showHow(stop.id)}><MousePointer2 aria-hidden="true" /><span>{t.show}</span></button>
      <Button size="lg" className="ws-every-next" title={on ? t.then.replace('{it}', on.label) : undefined} onClick={next}>{on ? t.next : t.done}{on ? <ChevronRight aria-hidden="true" /> : null}</Button>
      <p className="sr-only" role="status">{`${stop.label}. ${stop.line}`}</p>
    </nav>
    <Pages open={open} onClose={() => setOpen(false)} it={it} round={round} />
  </>
}
