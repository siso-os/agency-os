// One-tap Knowledge capture button in the workspace header (replaces the text-only note button).
import { lazy, Suspense, useRef, useState } from 'react'
import { SquarePen } from 'lucide-react'
import { useListen } from '@siso-blocks/bos'
import { useBox, useMe } from '../base/box.ts'
import { words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { canCapture } from './capture-core.ts'

const useT = words({ label: 'Quick save' }, { label: 'Ghi nhanh' })
const CaptureSheet = lazy(() => import('./capture.tsx'))

export function Pen({ layered }: { layered: boolean }) {
  const box = useBox(), me = useMe(), has = useHas(), { label } = useT()
  const [open, setOpen] = useState(false)
  const origin = useRef<HTMLElement | null>(null)
  function start() {
    origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setOpen(true)
  }
  function close() {
    setOpen(false)
    requestAnimationFrame(() => origin.current?.focus({ preventScroll: true }))
  }
  const allowed = canCapture(box, me, has('docs'))
  useListen('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey ||
      !(event.code === 'Period' || event.key === '>' || event.key === '.')) return
    if (event.isComposing || event.repeat || event.defaultPrevented || document.querySelector('dialog[open],[role=dialog],[role=alertdialog]')) return
    event.preventDefault()
    start()
  }, allowed && !open)
  return <>
    {allowed && <button type="button" className="ws-bell" data-pen="" style={{ width: 44, height: 44 }} title={label} aria-label={label}
      aria-keyshortcuts="Meta+Shift+. Control+Shift+." aria-haspopup="dialog" onClick={start}><SquarePen aria-hidden="true" /></button>}
    {open && <Suspense fallback={null}><CaptureSheet {...{ allowed, label, layered, close }} /></Suspense>}
  </>
}
