// origin: siso build. The doors a bank knocks at, asked of the server when somebody looks and again while they do.
import { useCallback, useEffect, useState } from 'react'
import { useToast } from '@siso-blocks/ui'
import { useBox } from '../base/box.ts'
import type { Feeding, FeedSource } from './feed.ts'

export function useFeeds() {
  const { source: { feeds } } = useBox(), { toast } = useToast(), [had, setHad] = useState<{ ready: boolean; all: Feeding[] } | null>(null), [busy, setBusy] = useState('')
  const load = useCallback(async () => { if (feeds) setHad(await feeds.list()) }, [feeds])
  useEffect(() => { const look = () => { if (!document.hidden) void load().catch(() => {}) }, clock = setInterval(look, 20_000); look(); return () => clearInterval(clock) }, [load])
  const does = async <T,>(what: string, run: (feeds: FeedSource) => Promise<T>): Promise<T | undefined> => { setBusy(what); try { const got = await run(feeds!); await load(); return got } catch (error) { toast({ type: 'error', title: (error as Error).message }) } finally { setBusy('') } }
  return { had, does, busy }
}
