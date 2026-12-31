// origin: siso build. One server in front of a business that can step aside: the business is shut, somebody is alone with its file for a while, and it is
// opened again. The door itself never closes, so a page that asks meanwhile is told to come back in a moment and a shop's customer sees why.
import type { Open } from './start.ts'

type Handle = (request: Request, from: string) => Promise<Response>
export interface Standing {
  handle: Handle; line: Open['line']; writersOpen(): boolean; now(): Open
  /** Shuts the business, lets `work` be alone with it, and opens it again whatever came of that. */ aside<T>(work: () => Promise<T>): Promise<T>
  close(): Promise<void>
}
const WAIT = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="4"><title>Back in a moment</title><style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;font:17px/1.5 system-ui,sans-serif;padding:24px}h1{font-size:24px;margin:0 0 6px}p{margin:0;opacity:.7}</style><h1>Back in a moment</h1><p>This page opens again by itself.</p><p lang="vi">Sẽ mở lại ngay. Trang này tự tải lại.</p>`
/** What is said while it is shut. It is not gone: whoever watches it from outside must not start it anew in the middle of this. */
export function away(request: Request): Response {
  const { pathname } = new URL(request.url), head = { 'cache-control': 'no-store', 'retry-after': '4', 'x-content-type-options': 'nosniff' }
  if (pathname === '/api/alive' || pathname === '/health') return Response.json({ ok: true, moving: true }, { headers: head })
  if (request.method === 'GET' && (request.headers.get('accept') ?? '').includes('text/html')) return new Response(WAIT, { status: 503, headers: { ...head, 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } })
  return Response.json({ moving: true, why: 'A business is being moved in. Back in a moment. / Đang chuyển dữ liệu vào. Sẽ mở lại ngay.' }, { status: 503, headers: head })
}
/** How long it waits for the ones inside, in ms. */
const LONGEST = 5_000
/** `open` opens the business; `answering` makes of it what answers here; `shown` are the built pages, which are there all the time. */
export async function standing({ open, answering, shown, lost }: { open: () => Promise<Open>; answering: (now: Open) => Handle; shown: Handle; /** It could not be opened again. */ lost: (error: unknown) => void }): Promise<Standing> {
  let now = await open(), handle = answering(now), out: Promise<unknown> | null = null, ending = false
  /** Whoever came in before the door was shut. */
  const inside = new Set<Promise<unknown>>()
  const enter = (answer: Promise<Response>) => { const done = answer.catch(() => {}).finally(() => inside.delete(done)); inside.add(done); return answer }
  return {
    now: () => now,
    writersOpen: () => !out && now.writersOpen(),
    handle: (request, from) => (!out ? enter(handle(request, from)) : new URL(request.url).pathname.startsWith('/assets/') ? shown(request, from) : Promise.resolve(away(request))),
    line: (request, socket, head) => { if (out) socket.destroy(); else now.line(request, socket, head) },
    async aside(work) {
      if (out || ending) throw new Error('The business is shut already.')
      let through = () => {}; out = new Promise<void>((done) => { through = done })
      try {
        // They get their answer from the business they came into: shut under them, it would say that something broke. Who takes too long is not waited for.
        let late: ReturnType<typeof setTimeout> | undefined
        await Promise.race([Promise.all(inside), new Promise((done) => { late = setTimeout(done, LONGEST) })]); clearTimeout(late)
        await now.os.close()
        try { return await work() } finally {
          if (!ending) try { now = await open(); handle = answering(now); out = null } catch (error) { lost(error) }
        }
      } finally { through() }
    },
    // Whoever is alone with the file finishes first: half a business is not left behind.
    async close() { ending = true; if (out) await out; else await now.os.close() },
  }
}
