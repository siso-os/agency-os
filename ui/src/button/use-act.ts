// origin: siso build. A pending reversal belongs to the completed action, even if the next render supplies a new callback.
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { useKitT } from '../i18n/kit.ts'
import { went, type Answer } from '../touch/index.ts'

type Work = () => Answer | Promise<Answer>
const HOLD = 650, WINDOW = 8000
export function useAct(work: Work, back: Work | undefined, hold: boolean | string | undefined, off: boolean) {
  const t = useKitT()
  const [waiting, wait] = useState(false), [reason, explain] = useState(''), [seconds, show] = useState(0)
  const pending = useRef<{ until: number; reverse: Work } | null>(null), lock = useRef(false)
  // Keep the original footprint through shorter progress, Undo and retry labels.
  // A longer explanation can still grow, and the next idle label measures afresh.
  const sized = useRef<HTMLButtonElement | null>(null)
  useLayoutEffect(() => {
    if (!waiting && !seconds && !reason && sized.current) {
      sized.current.style.removeProperty('--kit-act-width')
      sized.current = null
    }
  })
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancel = () => { clearTimeout(timer.current); timer.current = undefined }
  useEffect(() => { if (off) cancel(); return cancel }, [off, hold])
  useEffect(() => {
    if (!seconds) return
    const tick = setInterval(() => {
      const left = (pending.current?.until ?? 0) - Date.now()
      if (left <= 0) { pending.current = null; explain('') }
      show(Math.max(0, Math.ceil(left / 1000)))
    }, 100)
    return () => clearInterval(tick)
  }, [!!seconds])
  const run = async (el: HTMLButtonElement) => {
    if (off || lock.current || !el.isConnected) return
    const prior = pending.current
    if (prior && prior.until <= Date.now()) { pending.current = null; show(0); explain(''); return }
    if (!sized.current) {
      sized.current = el
      el.style.setProperty('--kit-act-width', getComputedStyle(el).width)
    }
    lock.current = true; wait(true); explain('')
    const refused = () => navigator.onLine === false ? t('act.offline') : t('act.again')
    const fail = (why: string) => {
      // A late Undo failure must never label a fresh forward action as a retry.
      if (prior && prior.until <= Date.now()) went(el, 'no', why)
      else { explain(why); went(el, 'no') }
    }
    try {
      const result = await (prior?.reverse ?? work)()
      if (result === false || typeof result === 'string') { fail(result || refused()); return }
      if (!prior && back && result === true) {
        pending.current = { until: Date.now() + WINDOW, reverse: back }
        show(8)
      } else { pending.current = null; show(0); if (result === true) went(el, 'done') }
    } catch { fail(refused()) }
    finally { lock.current = false; wait(false) }
  }
  const deliberate = !!hold && !seconds
  const press = (event: PointerEvent<HTMLButtonElement>) => {
    const el = event.currentTarget
    if (!deliberate || off || lock.current || event.button !== 0 || event.isPrimary === false) return
    cancel()
    timer.current = setTimeout(() => { cancel(); if (!el.matches(':disabled,[aria-disabled=true]')) void run(el) }, HOLD)
  }
  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    if (event.detail && hold) {
      // The native click after a hold must never trigger the newly visible Undo.
      if (deliberate || !event.currentTarget.hasAttribute('data-back-down')) return
      event.currentTarget.removeAttribute('data-back-down')
    }
    if (deliberate && !window.confirm(typeof hold === 'string' ? hold : (event.currentTarget.getAttribute('aria-label') ?? event.currentTarget.textContent) + '?')) return
    void run(event.currentTarget)
  }
  return {
    waiting, seconds, hold: deliberate,
    label: waiting ? t('act.saving') : reason || (seconds ? t('act.undo') : undefined),
    events: {
      'data-act-label': waiting || seconds || reason ? '' : undefined,
      onClick, onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        e.currentTarget.toggleAttribute('data-back-down', !!seconds); press(e)
      },
      onPointerCancel: cancel, onPointerLeave: cancel, onPointerUp: cancel, onBlur: cancel,
    },
  }
}
