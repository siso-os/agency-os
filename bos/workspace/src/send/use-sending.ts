// origin: workspace. What goes outside, as the server has it: asked on open and refreshed reactively via SSE updates and reconnects.
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '@siso-blocks/ui'
import { useBox } from '../base/box.ts'
import { onSendUpdate } from '../base/stream.ts'
import type { Sending, SendRules } from './names.ts'

export function useSending() {
  const { source } = useBox(), { sending, line } = source, { toast } = useToast(), [now, setNow] = useState<Sending | null>(null), [busy, setBusy] = useState('')
  useEffect(() => {
    if (!sending) return
    let active = true, wasOffline = line?.since() !== null, pending = false
    const look = () => {
      if (!active || (typeof document !== 'undefined' && document.hidden)) { pending = true; return }
      pending = false
      void sending.list().then((next) => { if (active) setNow(next) }, () => {})
    }
    look()
    const stopSend = onSendUpdate(source, look)
    // Safe reconnect fallback: refresh once the SSE stream recovers from an offline period.
    const stopLine = line?.hear(() => {
      const offline = line.since() !== null
      if (wasOffline && !offline) look()
      wasOffline = offline
    })
    const onVisible = () => { if (!document.hidden && pending) look() }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      stopSend()
      stopLine?.()
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible)
    }
  }, [source, sending, line])
  const ask = useCallback(async (what: string, run: () => Promise<Sending>, said?: string) => { setBusy(what); try { setNow(await run()); if (said) toast({ type: 'success', title: said }) } catch (error) { toast({ type: 'error', title: (error as Error).message }); void sending?.list().then(setNow, () => {}) } finally { setBusy('') } }, [sending, toast])
  return {
    now, busy,
    /** Seen at once, and as the server has it a moment later. */
    rules: (next: SendRules) => { setNow((had) => had && { ...had, rules: next }); void ask('rules', () => sending!.rules(next)) },
    does: (id: string, does: 'again' | 'drop' | 'try' | 'resume', said?: string) => { void ask(id, () => sending!.does(id, does), said) },
  }
}
