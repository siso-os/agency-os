// origin: siso build. What broke in front of a customer: a script that fell over, and a form or a file that did not get through twice. It goes
// to the page as text (`base/spoken.ts`), so it names nothing outside itself, and it is there before the script it watches. No message leaves
// the page: it could quote what they typed. What kind of error it was and where in our program is all that goes.
export interface Trouble { /** The kind of it, as an error calls itself, or `Upload 413`, `Form 0`. */ name: string; /** Where in the program: lines of a stack, without what stood before them. */ stack?: string; /** How often, when it is told only after more than one. */ times?: number }
/** So many go at one time, and so many from one page in all. */
export const MOST_TROUBLE = 25
export function trouble(to: string, most: number): void {
  const waits: Trouble[] = [], told = new Set<string>(), failed = new Map<string, number>(), real = window.fetch.bind(window)
  let timer: ReturnType<typeof setTimeout> | undefined, leaves = false, sent = 0
  const send = () => {
    timer = undefined
    if (!waits.length || !navigator.onLine) return
    const all = waits.splice(0, most)
    // What did not get there waits for the net, or for the next one.
    void real(to, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ page: location.pathname.split('/')[1], all }), keepalive: true }).catch(() => { waits.unshift(...all) })
  }
  const tell = (one: Trouble) => { const key = `${one.name} ${one.stack ?? ''}`; if (leaves || told.has(key) || sent >= most) return; told.add(key); sent += 1; waits.push(one); timer ??= setTimeout(send, 1500) }
  const broke = (error: unknown) => {
    if (!error || typeof error !== 'object') return
    const { name, message = '', stack = '' } = error as Error
    if (name === 'AbortError' || /^(Failed to fetch|Load failed|NetworkError)/.test(message)) return
    tell({ name: String(name || 'Error').slice(0, 60), stack: stack.slice(Math.max(0, stack.indexOf(message)) + message.length).split('\n').filter((line) => /^\s*at\s|@/.test(line)).slice(0, 8).join('\n').slice(0, 1500) })
  }
  addEventListener('error', (event) => { broke(event.error) }); addEventListener('unhandledrejection', (event) => { broke(event.reason) })
  addEventListener('pagehide', () => { if (waits.length) send(); leaves = true }); addEventListener('pageshow', () => { leaves = false }); addEventListener('online', send)
  /** Once can be the train going into a tunnel. The same form a second time is a customer who cannot go on. */
  const lost = (where: string, body: unknown, status: number) => {
    const file = body instanceof FormData && [...body.values()].some((one) => typeof one !== 'string' && one.size > 0), key = `${where.split('?')[0]} ${file ? 'Upload' : 'Form'}`, n = (failed.get(key) ?? 0) + 1
    failed.set(key, n); if (n === 2) tell({ name: `${file ? 'Upload' : 'Form'} ${status}`, times: n })
  }
  window.fetch = async (what, how) => {
    const where = typeof what === 'string' ? what : what instanceof URL ? what.pathname : what.url, form = how?.method === 'POST' && !!how.body
    try {
      const got = await real(what, how)
      // What the server fell over it wrote down itself; what stands before it says 502 to 504 when the server is away.
      if (form) { if (got.status === 400 || got.status === 413 || (got.status >= 502 && got.status <= 504)) lost(where, how.body, got.status); else if (got.ok) for (const kind of ['Upload', 'Form']) failed.delete(`${where.split('?')[0]} ${kind}`) }
      return got
    } catch (error) { if (form && (error as Error)?.name !== 'AbortError') lost(where, how.body, 0); throw error }
  }
}
/** What came in, as far as it is what it should be: anybody can send anything here. */
export function readTrouble(given: unknown): { page: string; all: Trouble[] } | null {
  const { page, all } = (given && typeof given === 'object' ? given : {}) as { page?: unknown; all?: unknown }
  if (typeof page !== 'string' || !['o', 's', 'p', 'r', 't'].includes(page) || !Array.isArray(all)) return null
  return { page: `/${page}`, all: all.slice(0, MOST_TROUBLE).flatMap((one: Partial<Trouble> | null): Trouble[] => (typeof one?.name === 'string' && one.name.length <= 60 ? [{ name: one.name, ...(typeof one.stack === 'string' ? { stack: one.stack.slice(0, 1500) } : {}), ...(Number.isInteger(one.times) && one.times! > 1 ? { times: Math.min(one.times!, 9) } : {}) }] : [])) }
}
