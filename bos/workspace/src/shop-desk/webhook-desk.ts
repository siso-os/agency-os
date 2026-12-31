// origin: siso build. What the server says of the other storefronts of one shop, and what an owner asks of it. The screen is webhooks.tsx.
import { useCallback, useEffect, useState } from 'react'
import type { Site } from '../base/model.ts'
import type { ChannelStatus } from '../storefront-webhooks/index.ts'
import { insideOf } from './which.ts'

interface Said { at: string; channels: ChannelStatus[]; secret?: string; error?: string }
type Wrong = 'NAME' | 'MANY' | 'ADDRESS' | 'wrong'
const KNOWN = new Set<string>(['NAME', 'MANY', 'ADDRESS'])

export function useWebhookDesk(site: Site) {
  const [now, setNow] = useState<Said | null>(null), [secret, setSecret] = useState<{ of: string; is: string } | null>(null), [wrong, setWrong] = useState<Wrong | null>(null), [busy, setBusy] = useState(false), address = insideOf(site, location.origin)
  const ask = useCallback(async (body?: object): Promise<Said | null> => {
    if (!address) return null
    const got = await fetch(`${address}/webhooks`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined)
    return got.headers.get('content-type')?.startsWith('application/json') ? (await got.json()) as Said : null
  }, [address])
  useEffect(() => { let live = true; void ask().then((said) => { if (live) setNow(said) }).catch(() => {}); return () => { live = false } }, [ask])
  /** Whether it was done. A secret is said once, so it stands here until the next thing is asked. */
  const act = async (what: 'open' | 'fresh' | 'shut' | 'again', channel: string, more: object = {}): Promise<boolean> => {
    setBusy(true); setWrong(null)
    try {
      const said = await ask({ do: what, channel, ...more })
      if (!said || said.error) { setWrong(said?.error && KNOWN.has(said.error) ? said.error as Wrong : 'wrong'); return false }
      setNow(said); setSecret(said.secret ? { of: channel, is: said.secret } : null); return true
    } catch { setWrong('wrong'); return false } finally { setBusy(false) }
  }
  return { now, secret, wrong, busy, act }
}
