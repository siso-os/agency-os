// origin: siso build. What a server knows about the ways in: what a link is for, and where you are signed in.
import { useCallback, useEffect, useState } from 'react'
import { useBox } from '../base/box.ts'
import type { Session, Welcome } from '../base/model.ts'

/** Undefined while it is asked, null when the link opens nothing any more. */
export function useWelcome(link: string | undefined): Welcome | null | undefined {
  const { source } = useBox(), [said, setSaid] = useState<{ link: string; welcome: Welcome | null } | null>(null), waits = !!said?.welcome?.waits && said.link === link
  useEffect(() => {
    if (!link || !source.door) return
    let off = false
    void source.door.look(link).catch(() => null).then((welcome) => { if (!off) setSaid({ link, welcome }) })
    return () => { off = true }
  }, [link, source])
  // Whoever waits for a yes keeps the page open: it looks again by itself.
  useEffect(() => {
    if (!waits || !link || !source.door) return
    const door = source.door, clock = setInterval(() => { void door.look(link).then((welcome) => setSaid({ link, welcome }), () => {}) }, 15_000)
    return () => clearInterval(clock)
  }, [waits, link, source])
  return !link ? null : said?.link === link ? said.welcome : undefined
}
export function useSessions(): { list: Session[] | null; end: (id: string) => void } {
  const { source } = useBox(), [list, setList] = useState<Session[] | null>(null)
  const read = useCallback(() => { void source.sessions?.list().then(setList, () => setList([])) }, [source])
  useEffect(read, [read])
  return { list, end: (id) => { void source.sessions?.end(id).then(read, read) } }
}
