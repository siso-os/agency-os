// origin: siso build. The live part of Accounts: what the desk knows, the screen of a browser that is signed in, and when either ends.
import { useEffect, useRef, useState } from 'react'
import type { AccountSource, Desk, Screen } from './contract.ts'

/** What the server says of the accounts here, asked again when one of them changes or somebody else looks. */
export function useDesk(api: AccountSource | undefined, offline: Desk, records: readonly unknown[], me: string): Desk {
  const [desk, setDesk] = useState<Desk>(offline)
  useEffect(() => {
    let current = true
    setDesk(offline)
    if (api) void api.desk().then((value) => { if (current) setDesk(value) }, () => {})
    return () => { current = false }
  }, [api, offline, records, me])
  return desk
}

/** The browser's screen drawn into a canvas, a frame at a time, until it fails or its time is up. Gives back the time, for a code that runs out. */
export function useFrames(api: AccountSource, screen: Screen, stop: () => void) {
  const canvas = useRef<HTMLCanvasElement>(null), [now, tick] = useState(Date.now), [broken, failed] = useState(false)
  useEffect(() => {
    const abort = new AbortController()
    let next: number | undefined
    async function paint() {
      try {
        const frame = await createImageBitmap(await api.frame(screen.address, abort.signal))
        try {
          const node = canvas.current
          if (!node || abort.signal.aborted) return
          node.width = frame.width
          node.height = frame.height
          node.getContext('2d')!.drawImage(frame, 0, 0)
        } finally { frame.close() }
        next = window.setTimeout(() => void paint(), 1200)
      } catch { if (!abort.signal.aborted) failed(true) }
    }
    void paint()
    const timer = window.setInterval(() => tick(Date.now()), 500)
    return () => { abort.abort(); window.clearInterval(timer); window.clearTimeout(next) }
  }, [api, screen.address])
  useEffect(() => { if (broken || screen.until <= now) stop() }, [broken, now, screen.until, stop])
  return { canvas, now }
}

/** Opening one account in a browser that is signed in. It is shut when the page is left, and its code is forgotten when it runs out. */
export function useScreen(api: AccountSource | undefined, id: string, launch: boolean, consumed: () => void) {
  const [busy, wait] = useState(false), [error, fail] = useState(false), [session, show] = useState<Screen>()
  const mounted = useRef(true), pending = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  async function open() {
    if (!api || pending.current) return
    pending.current = true
    wait(true); fail(false)
    try {
      const screen = await api.open(id)
      if (!mounted.current) { await api.close(screen.address); return }
      show(screen)
    } catch { fail(true) } finally { pending.current = false; wait(false) }
  }
  useEffect(() => { if (launch) { consumed(); void open() } }, [launch])
  const address = session?.address
  useEffect(() => {
    if (!address || !api) return
    const end = () => { void api.close(address).catch(() => {}) }
    const hide = () => { show(undefined); end() }
    window.addEventListener('pagehide', hide)
    return () => { window.removeEventListener('pagehide', hide); end() }
  }, [api, address])
  useEffect(() => {
    const until = session?.code?.until
    if (!until) return
    const timer = window.setTimeout(() => show((value) => value && { address: value.address, until: value.until }), Math.max(0, until - Date.now()))
    return () => window.clearTimeout(timer)
  }, [session])
  /** Something done here, with the page saying that it waits and whether it went wrong. */
  async function during(work: () => Promise<unknown>) { wait(true); fail(false); try { await work() } catch { fail(true) } finally { wait(false) } }
  return { busy, error, session, open, stop: () => show(undefined), during }
}
