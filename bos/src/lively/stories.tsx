// uihub: siso:bos-stories
// Small things worth a look, as a row of round faces: a ring means there is something new. Press one and its pictures play
// full height, one after another; hold to stop, press a side to go on or back.
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useListen } from '../hooks/page.ts'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Face } from '../art/index.ts'
import './lively.css'

export interface StoryPage { id: string; picture?: string; title?: string; text?: string; action?: { label: string; href?: string; onPick?: () => void }; /** How long it stands, in seconds. */ seconds?: number }
export interface Story { id: string; name: string; photo?: string; /** Already written out: "2 hours ago". */ when?: string; seen?: boolean; pages: StoryPage[] }
export interface StoriesProps extends BosCommon {
  stories: Story[]
  /** The last page of a story was reached. */
  onSeen?: (id: string) => void
  /** Opens this one at once. */
  open?: string | null
  onOpen?: (id: string | null) => void
}
export function Stories({ stories, onSeen, open, onOpen, status, why, onRetry, className }: StoriesProps) {
  const t = useBosT(), [own, setOwn] = useState<string | null>(null), id = open === undefined ? own : open
  const list = useMemo(() => stories.filter((story) => story.pages.length), [stories]), at = list.findIndex((story) => story.id === id), show = (next: string | null) => { setOwn(next); onOpen?.(next) }
  return (
    <BosFrame status={status ?? (list.length ? 'ready' : 'empty')} why={why} onRetry={onRetry} label={t('story.label')} height={96}>{() => <>
      <ul className={['bos bos-stories', className].filter(Boolean).join(' ')} aria-label={t('story.label')}>{list.slice(0, 40).map((story) => (
        <li key={story.id}><button type="button" onClick={() => show(story.id)} aria-label={`${story.name}. ${t(story.seen ? 'story.seen' : 'story.fresh')}`}><span className="bos-story-ring" data-seen={story.seen || undefined}><Face name={story.name} src={story.photo} size={56} /></span><Trunc>{story.name}</Trunc></button></li>
      ))}</ul>
      <Dialog open={at >= 0} onOpenChange={(on) => { if (!on) show(null) }}>
        <DialogContent showCloseButton={false} className="bos-story-window">
          {at >= 0 ? <Player key={list[at]!.id} story={list[at]!} onDone={() => { onSeen?.(list[at]!.id); show(list[at + 1]?.id ?? null) }} onBack={() => show(list[at - 1]?.id ?? list[at]!.id)} onClose={() => show(null)} /> : null}
        </DialogContent>
      </Dialog>
    </>}</BosFrame>
  )
}
function Player({ story, onDone, onBack, onClose }: { story: Story; onDone: () => void; onBack: () => void; onClose: () => void }) {
  const t = useBosT(), [page, setPage] = useState(0), [held, setHeld] = useState(false), done = useRef(onDone), now = story.pages[page]!
  done.current = onDone
  const next = () => (page + 1 < story.pages.length ? setPage(page + 1) : done.current()), back = () => (page ? setPage(page - 1) : onBack())
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  useListen('visibilitychange', () => setHeld(document.hidden))
  const key = (event: KeyboardEvent) => { if (event.key === 'ArrowRight') next(); else if (event.key === 'ArrowLeft') back(); else if (event.key === ' ' && event.target === event.currentTarget) { event.preventDefault(); setHeld(!held) } }
  return (
    <div className="bos bos-story" tabIndex={-1} onKeyDown={key} data-held={held || undefined}>
      {now.picture ? <img className="bos-story-picture" src={now.picture} alt="" draggable={false} /> : null}
      <div className="bos-story-bars" aria-hidden="true">{story.pages.slice(0, 30).map((one, i) => <span key={one.id}><i data-past={i < page || undefined} data-now={i === page || undefined} style={{ '--for': `${one.seconds ?? 6}s` } as CSSProperties} onAnimationEnd={i === page && !calm ? next : undefined} /></span>)}</div>
      <header><Face name={story.name} src={story.photo} size={34} /><DialogTitle className="bos-story-name"><Trunc>{story.name}</Trunc>{story.when ? <small>{story.when}</small> : null}</DialogTitle><button type="button" aria-label={t('story.close')} onClick={onClose}><X aria-hidden="true" /></button></header>
      <div className="bos-story-sides" onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)} onPointerLeave={() => setHeld(false)}><button type="button" aria-label={t('story.back')} onClick={back}><ChevronLeft aria-hidden="true" /></button><button type="button" aria-label={t('story.next')} onClick={next}><ChevronRight aria-hidden="true" /></button></div>
      {now.title || now.text || now.action ? <footer aria-live="polite">{now.title ? <h3>{now.title}</h3> : null}{now.text ? <p>{now.text}</p> : null}{now.action ? now.action.href ? <a href={now.action.href} onClick={now.action.onPick}>{now.action.label}</a> : <button type="button" onClick={now.action.onPick}>{now.action.label}</button> : null}</footer> : null}
    </div>
  )
}
