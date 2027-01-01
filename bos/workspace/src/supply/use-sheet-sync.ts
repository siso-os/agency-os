// origin: siso build. How the daily reading of suppliers' Google Sheets stands, asked from the server; never any key material.
import { useEffect, useState } from 'react'

export type SyncOffReason = 'no_key' | 'invalid_key' | 'no_sources'
export type ServiceEmailState = 'known' | 'unknown' | 'missing'
export interface SheetSyncState {
  enabled: boolean
  reason: 'ok' | SyncOffReason
  googleSheetSources: number
  serviceEmail?: string
  serviceEmailState?: ServiceEmailState
}

/** Fetches the read-only Google Sheet sync status (and service email for users permitted to add sources). */
export function useSheetSync(skip = false): SheetSyncState | null {
  const [state, setState] = useState<SheetSyncState | null>(null)
  useEffect(() => {
    if (skip || typeof fetch !== 'function') return
    const stop = new AbortController()
    void fetch('/api/supply/sync', { credentials: 'same-origin', signal: stop.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: SheetSyncState | null) => {
        if (!body || typeof body.enabled !== 'boolean') return
        setState(body)
      })
      .catch(() => {})
    return () => { stop.abort() }
  }, [skip])
  return state
}

/** "Copied", for two seconds. */
export function useCopied() {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  return [copied, setCopied] as const
}
