// uihub: chat-catch-up
import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { Check, ChevronLeft, CornerUpLeft, Undo2, X } from 'lucide-react'
import { pushedRows, type Pushes } from '../loved/index.ts'

/** The chat's window over the room, open for as long as it is drawn. `open={false}` lets it step aside; when it is back, what was read stands where it was. `first`: which of its parts gets the focus each time it opens. */
export function ChatDialog({ open = true, first, ...props }: ComponentPropsWithoutRef<'dialog'> & { first?: string }) {
  const dialog = useRef<HTMLDialogElement>(null), read = useRef<[Element, number][]>([])
  useLayoutEffect(() => {
    if (!open) return
    const node = dialog.current!
    node.showModal()
    if (first) node.querySelector<HTMLElement>(first)?.focus({ preventScroll: true })
    for (const [part, top] of read.current) part.scrollTop = top
    return () => {
      read.current = [...node.querySelectorAll('*')].flatMap((part): [Element, number][] => part.scrollTop ? [[part, part.scrollTop]] : [])
      node.close()
    }
  }, [open, first])
  return <dialog ref={dialog} {...props} />
}

export function ChatProgress({ label, value, max = 1 }: { label: string; value: number; max?: number }) {
  return <progress aria-label={label} max={Math.max(1, max)} value={value} />
}

interface Props {
  labels: Record<'title'|'close'|'skip'|'read'|'answer'|'undo'|'left', string>
  current?: string
  left: number
  total: number
  children: ReactNode
  status: ReactNode
  writing: boolean
  close: () => void
  move: (step: number) => void
  read: () => void
  skip: () => void
  answer: () => void
  undo?: () => void
}

/** Native modal keeps the room beneath inert, including when the last item disappears. */
export function CatchUp({labels: t, current, left, total, children, status, writing, close, move, read, skip, answer, undo}: Props) {
  const focus = useRef<HTMLDivElement>(null)
  const actions = useRef<Pushes>(null!)
  actions.current = {can: () => !writing, onGo: (id, way) => {
    if (id === current && !writing) (way === 'on' ? read : skip)()
  }}
  const swipe = useMemo(() => pushedRows(() => actions.current), [])
  useLayoutEffect(() => { if (!writing) focus.current?.focus({preventScroll:true}) }, [current, writing])
  useEffect(() => {
    const escape = () => close()
    window.addEventListener('hashchange', escape)
    return () => window.removeEventListener('hashchange', escape)
  }, [close])
  return <ChatDialog className="bos-catch" aria-label={t.title} onCancel={e => { e.preventDefault(); close() }}
    onKeyDown={e => {
      e.stopPropagation()
      if (e.nativeEvent.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.repeat || writing) return
      const key = e.key.toLowerCase()
      if ((key === 'u' || key === 'z') && undo) undo()
      else if (!current) return
      else if (key === 'r' || (key === 'enter' && e.target === focus.current)) answer()
      else if (key === 'e' || key === 'arrowright') read()
      else if (key === 'arrowleft') skip()
      else if (key === 'j' || key === 'arrowdown') move(1)
      else if (key === 'k' || key === 'arrowup') move(-1)
      else return
      e.preventDefault()
    }}>
    <header><strong>{t.title}</strong><span role="status">{t.left.replace('{n}',String(left))}</span>
      <button aria-label={t.close} onClick={close}><X/></button></header>
    <ChatProgress label={t.title} max={Math.max(1,total)} value={total-left}/>
    <div className="bos-catch-deck" ref={swipe}>
      <span className="bos-catch-direction" aria-hidden="true"><span>{t.read}</span><span>{t.skip}</span></span>
      <div key={current} data-row={writing ? undefined : current} tabIndex={-1} role="group" aria-labelledby={current ? "catch-conversation" : undefined} ref={focus}>{children}</div>
    </div>
    <div className="bos-catch-state" role="status">{status}{undo && <button onClick={undo} aria-keyshortcuts="U Z"><Undo2/>{t.undo}<kbd aria-hidden="true">Z</kbd></button>}</div>
    {current && !writing && <footer>
      <button onClick={skip} aria-keyshortcuts="ArrowLeft"><ChevronLeft/>{t.skip}<kbd aria-hidden="true">←</kbd></button>
      <button onClick={answer} aria-keyshortcuts="Enter R"><CornerUpLeft/>{t.answer}<kbd aria-hidden="true">R</kbd></button>
      <button onClick={read} aria-keyshortcuts="E ArrowRight"><Check/>{t.read}<kbd aria-hidden="true">→</kbd></button>
    </footer>}
  </ChatDialog>
}
