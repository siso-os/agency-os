// Keep autosave, composition, retries and back navigation together for both headers.
import { useEffect, useRef, useState } from 'react'
import { useToast } from '@siso-blocks/bos/ui'
import { useBox, useSaving } from '../base/box.ts'
import { go } from '../base/words.ts'
import { draft } from './draft.ts'

export function useNote(allowed: boolean, layered: boolean, close: () => void, t: Record<'cleared' | 'undo' | 'revoked' | 'failed' | 'waiting' | 'saving' | 'saved', string>) {
  const box = useBox(), saving = useSaving()
  const [note] = useState(() => draft(box))
  const [failed, fail] = useState(false), [busy, setBusy] = useState(false)
  const [text, setText] = useState(''), [dirty, mark] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null), composing = useRef(false)
  const timer = useRef<number | undefined>(undefined), closing = useRef(false)
  const { toast } = useToast()
  const pending = box.waitsWith('doc', note.id)
  const waiting = pending && saving.state === 'waiting'
  const refused = failed || (!composing.current && !dirty && note.started && !pending && !note.matches(text))
  const status = !allowed ? t.revoked
    : refused ? t.failed : waiting ? t.waiting
    : dirty || pending ? t.saving : note.started ? t.saved : ''

  function flush() {
    clearTimeout(timer.current)
    if (!allowed || composing.current || !field.current) return false
    try {
      note.save(field.current.value)
      mark(false)
      fail(false)
      return true
    } catch {
      fail(true)
      return false
    }
  }

  function change(value: string) {
    setText(value)
    if (composing.current || refused) return
    if (!note.started) { flush(); return }
    mark(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 500)
  }

  async function finish(open = false) {
    if (closing.current || composing.current) return
    if (!allowed) { close(); return }
    if (refused || !flush()) return
    closing.current = true
    setBusy(true)
    const value = field.current!.value
    if (note.started) await box.settled()
    if (note.started && !note.matches(value)) {
      closing.current = false
      setBusy(false)
      fail(true)
      return
    }
    if (note.canRestore) toast({ type: 'info', title: t.cleared, action: { label: t.undo, onClick: () => note.restore() } })
    close()
    if (open && note.started) go('docs', note.id)
  }

  const dismiss = useRef(finish)
  dismiss.current = finish
  useEffect(() => {
    // Horizon already owns a history step for each sheet.
    if (layered) return
    const path = location.href
    history.pushState({ ...history.state, privateNote: note.id }, '')
    const back = () => { if (path === location.href) void dismiss.current() }
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('popstate', back)
      if (history.state?.privateNote === note.id && path === location.href) history.back()
    }
  }, [layered, note])
  useEffect(() => () => clearTimeout(timer.current), [allowed])

  return { field, composing, timer, busy, status, started: note.started, refused, change, flush, finish }
}
