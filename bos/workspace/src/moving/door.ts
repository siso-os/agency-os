// origin: siso build. The desk where a business is moved in, as the page asks it. Whoever comes here is an owner: the server has seen to that.
import { createReadStream, statSync } from 'node:fs'
import { Readable } from 'node:stream'
import { Cannot, type MovingDesk } from './desk.ts'
import { PIECE } from './names.ts'

export { besideIt, Cannot, movingDesk, othersDone, type MovingDesk, type Runs } from './desk.ts'
/** What writes, and what takes customers out of the house, waits for the owner to show once more that it is them. */
export const movingAsksProof = (method: string, path: string): boolean => (method === 'POST' && (path === '/moving/does' || path === '/moving/changes')) || (method === 'GET' && path === '/moving/changes')

async function pieceOf(request: Request): Promise<Uint8Array> {
  const parts: Uint8Array[] = []; let all = 0
  for await (const one of (request.body ?? []) as AsyncIterable<Uint8Array>) { all += one.length; if (all > PIECE) throw new Cannot(413, 'That piece is too large.', 'Phần tệp này quá lớn.'); parts.push(one) }
  return new Uint8Array(Buffer.concat(parts))
}
const unread = () => new Cannot(400, 'That could not be read.', 'Không đọc được nội dung này.')
/** Nothing when there is no such place. */
export async function movingAnswer(desk: MovingDesk, request: Request, path: string, who?: string): Promise<Response | null> {
  const { method } = request, fresh = { headers: { 'cache-control': 'no-store' } }, json = (value: unknown) => Response.json(value, fresh)
  if (path === '/moving') return method === 'GET' ? json(desk.now()) : null
  if (path === '/moving/file' && method === 'DELETE') return json(desk.drop())
  if (path === '/moving/file' && method === 'PUT') {
    const given = new URL(request.url).searchParams, bytes = await pieceOf(request)
    return json(desk.piece({ name: given.get('name') ?? '', mark: given.get('mark') ?? '', size: Number(given.get('size')) }, Number(given.get('at') ?? NaN), bytes, who))
  }
  if (path === '/moving/changes' && method === 'GET') {
    const file = desk.changed(); if (!file) return null
    return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { 'cache-control': 'no-store', 'content-type': 'application/x-ndjson', 'content-length': String(statSync(file).size), 'content-disposition': `attachment; filename="changes-${new Date(desk.now().changes!.at).toISOString().slice(0, 10)}.jsonl"` } })
  }
  if (method !== 'POST') return null
  if (path === '/moving/changes') return json(desk.changes())
  const { what, leave, keep, copy } = ((await request.json().catch(() => null)) ?? {}) as { what?: unknown; leave?: unknown; keep?: unknown; copy?: unknown }
  if (path === '/moving/look') {
    if ((what !== 'in' && what !== 'undo') || (leave !== undefined && !(Array.isArray(leave) && leave.every((one) => typeof one === 'string')))) throw unread()
    return json(desk.would(what, { leave: leave as string[] | undefined, keep: keep === true }))
  }
  if (path === '/moving/does') { if (what !== 'in' && what !== 'undo' && what !== 'back') throw unread(); return json(desk.does(what, typeof copy === 'string' ? copy : undefined)) }
  return null
}
