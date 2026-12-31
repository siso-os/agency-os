// uihub: siso:copy-text (after Stripe's and Vercel's ids that copy themselves; a siso build)
// CopyText  a number people carry somewhere else (a phone, an invoice, a parcel, an address): one press beside it copies it,
//           and the icon turns into a check for a moment. `children`: how it is shown when that is more than the words, such
//           as a link that rings. A browser that keeps its clipboard shut is left with the words chosen, ready for Ctrl C.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { TurnIcon } from '../icon-moves/index.ts'
import { usePartT } from './words.ts'
import './copy-text.css'

const LONG = 1600

export function CopyText({ text, children, className }: { text: string; children?: ReactNode; className?: string }) {
  const t = usePartT(), shown = useRef<HTMLSpanElement>(null), [did, tell] = useState<'copied' | 'chosen'>()
  useEffect(() => {
    if (!did) return
    const timer = setTimeout(() => tell(undefined), did === 'copied' ? LONG : LONG * 4)
    return () => clearTimeout(timer)
  }, [did])
  const copy = async () => {
    tell(undefined)
    try { await navigator.clipboard.writeText(text) } catch {
      if (shown.current) window.getSelection()?.selectAllChildren(shown.current)
      return tell('chosen')
    }
    tell('copied')
  }
  return (
    <span className={['ds-copy', className].filter(Boolean).join(' ')}>
      <span ref={shown} translate="no" className="notranslate">{children ?? text}</span>
      <button type="button" aria-label={t('copy.it', { what: text })} title={t('copy.copy')} data-did={did} onClick={() => void copy()}><TurnIcon from="copy" to="done" on={did === 'copied'} size={14} /></button>
      <span className={did === 'chosen' ? 'ds-copy-why' : 'sr-only'} role="status">{did ? t(`copy.${did}`) : ''}</span>
    </span>
  )
}
