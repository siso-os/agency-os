import { useEffect, useState } from 'react'

type Result<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'signedOut'; message: string }
  | { kind: 'offline'; message: string }
  | { kind: 'error'; status: number; message: string }

export type UsageKit = { call<T>(path: string, init?: RequestInit): Promise<Result<T>> }
export type LoginUsage = { login: string; agents: string[]; asks: number; answered: number; inputTokens: number; cachedInputTokens: number; outputTokens: number; costCents: number }
export type Usage = { company: string; days: number; people: LoginUsage[] }

export type UsageState = { kind: 'loading' } | { kind: 'ready'; usage: Usage } | { kind: 'error'; status: number; message: string }

/** What the agents were asked in the last `days` days, read once and again when the days change. */
export function useUsage(kit: UsageKit, days: number, onSignedOut?: () => void): UsageState {
  const [state, setState] = useState<UsageState>({ kind: 'loading' })
  useEffect(() => {
    let live = true
    kit.call<{ data: Usage }>(`/api/b/paperclip/usage?days=${days}`).then((r) => {
      if (!live) return
      if (r.kind === 'ok') setState({ kind: 'ready', usage: r.data.data })
      else if (r.kind === 'signedOut' && onSignedOut) onSignedOut()
      else setState({ kind: 'error', status: r.kind === 'error' ? r.status : 0, message: r.message })
    })
    return () => { live = false }
  }, [kit, days, onSignedOut])
  return state
}
