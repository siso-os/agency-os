import { lazy, Suspense, useRef, useState } from 'react'
import { Pencil } from 'lucide-react'
import { useListen } from '@siso-blocks/bos'
import { useBox, useMe } from '../base/box.ts'
import { words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { limitsOf } from '../roles/limits.ts'
import { lotOf } from '../roles/things.ts'

const useT = words({ label: 'Private note' }, { label: 'Ghi chú riêng' })
const Note = lazy(() => import('./note.tsx'))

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
  const allowed = !box.still && !me.left && !me.talent && me.access !== 'guest' && has('docs') &&
    limitsOf(box, me).every(({ roles, withheld }) => !withheld?.includes('docs.add') &&
      roles.some(role => { const lot = lotOf(role, 'docs'); return lot.sees !== 'none' && lot.add }))
  useListen('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey ||
      !(event.code === 'Period' || event.key === '>' || event.key === '.')) return
    if (event.isComposing || event.repeat || event.defaultPrevented || document.querySelector('dialog[open],[role=dialog],[role=alertdialog]')) return
    event.preventDefault()
    start()
  }, allowed && !open)
  return <>
    {allowed && <button type="button" className="ws-bell" data-pen="" style={{ width: 44, height: 44 }} title={label} aria-label={label}
      aria-keyshortcuts="Meta+Shift+. Control+Shift+." aria-haspopup="dialog" onClick={start}><Pencil aria-hidden="true" /></button>}
    {open && <Suspense fallback={null}><Note {...{ allowed, label, layered, close }} /></Suspense>}
  </>
}
