// uihub: siso:agency-os
import { Suspense, useEffect, useRef, useState, type PointerEvent } from 'react'
import { useMedia, useNow } from '@siso-blocks/bos'
import { useAll, useMe } from '../base/box.ts'
import { called } from '../base/called.ts'
import { late } from '../base/late.ts'
import { dayStart, go, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { release } from './stroke.ts'
import { ShiftDialog } from './door.tsx'
import './edge.css'

const Quick = late(() => import('../time/time.tsx').then(({ Clock }) => ({ default: Clock })), 'large')
const useT = words(
  { start: 'Start the clock', stop: 'Stop', card: 'Time card', close: 'Close' },
  { start: 'Bắt đầu tính giờ', stop: 'Dừng', card: 'Thẻ giờ', close: 'Đóng' },
)
export default function Edge() {
  const has = useHas()
  return has('time') ? <PersonalEdge /> : null
}
function PersonalEdge() {
  const me = useMe(),
    shifts = useAll('shift').filter((s) => s.who === me.id),
    on = shifts.find((s) => s.end === undefined)
  const now = useNow(60000),
    t = useT(),
    still = useMedia('(prefers-reduced-motion: reduce)')
  const [open, setOpen] = useState<{ id?: string }>()
  const dialog = useRef<HTMLDialogElement>(null)
  const pressed = useRef<{ x: number; y: number; id: number; shift?: string } | undefined>(undefined)
  const closeTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (open) dialog.current?.showModal()
    return () => clearTimeout(closeTimer.current)
  }, [open])
  if (!open && (!shifts.length || (!on && shifts.some((s) => s.end && s.end >= dayStart(now))))) return null
  function pull() {
    if (open) return
    if (on && Date.now() - on.start > 14 * 3600000) {
      go('time')
      return
    }
    setOpen({ id: on?.id })
  }
  function down(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pressed.current = { id: e.pointerId, x: e.clientX, y: e.clientY, shift: on?.id }
    void Promise.all([Quick.ready(), import('./machine.tsx')]).catch(() => {})
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const p = pressed.current
    if (!p || p.id !== e.pointerId || still) return
    e.currentTarget.style.translate = '0 ' + Math.min(26, Math.max(0, e.clientY - p.y) * 0.5) + 'px'
  }
  function up(e: PointerEvent<HTMLButtonElement>) {
    const p = pressed.current
    if (!p || p.id !== e.pointerId) return
    pressed.current = undefined
    e.currentTarget.style.removeProperty('translate')
    if (e.type === 'pointerup' && p.shift === on?.id && release(e.clientY - p.y, e.clientX - p.x) !== 'return') pull()
  }
  const elapsed = on ? Math.max(0, Math.floor((now - on.start) / 60000)) : 0
  return (
    <>
      <button
        type="button"
        className="pc-edge"
        aria-label={on ? t.stop : t.start}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
        onClick={(e) => {
          if (!e.detail) pull()
        }}
      >
        <span>{called(me)}</span>
        {on && (
          <b>
            {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
          </b>
        )}
      </button>
      {open && (
        <ShiftDialog dialog={dialog} label={t.card} closeLabel={t.close} onClose={() => setOpen(undefined)}>
          <Suspense fallback={<span>{t.card}</span>}>
            <Quick
              quick={open}
              done={(immediate) => {
                if (immediate) return dialog.current?.close()
                closeTimer.current = window.setTimeout(() => dialog.current?.close(), 1550)
              }}
            />
          </Suspense>
        </ShiftDialog>
      )}
    </>
  )
}
