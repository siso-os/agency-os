// origin: a partner's supplier page, taken over as code and set on the box. The lists suppliers keep at an address, read once a day before the shop opens where
// somebody switched that on, and at once when somebody asks; and those that are sent here, by a mail service or their own machine. What cannot be read
// changes nothing and what looks wrong waits for a person (`supply/hold.ts`): the last good list stays. Only what anybody on the internet could open is
// read (`reach.ts`).
import type { Box } from '../base/box.ts'
import type { Supply } from '../base/model.ts'
import { HOUR, dayIn, wall, zoneOf } from '../calendar/times.ts'
import { comesAlone, hold, strange } from '../supply/hold.ts'
import { keepOriginal } from '../supply/archive-api.ts'
import { readInto, readWrong } from '../supply/lists.ts'
import { nightOf } from '../supply/night.ts'
import { readList, type List } from '../supply/read.ts'
import { cellsOf } from '../sheets-in/bring.ts'
import { readXlsx, wordsOf } from '../sheets-in/xlsx.ts'
import { NotThere, type Reach } from './reach.ts'

const FROM = 5, BIG = 12_000_000, SHEET = /\.(xlsx|csv|tsv|txt)$/i
/** A sheet somebody shares by its page is asked for as the file it can hand out. */
export function fileOf(url: string): string {
  const at = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/.exec(url.trim()), sheet = /[#&?]gid=(\d+)/.exec(url)
  return at && !/\/export\?|\/pub\b/.test(url) ? `https://docs.google.com/spreadsheets/d/${at[1]}/export?format=csv${sheet ? `&gid=${sheet[1]}` : ''}` : url.trim()
}
/** Asked for; or, where it comes by itself, a new day has begun and it is past five where the business is; or it went wrong an hour ago. */
export function dueNow(one: Supply, now: number, zone: string): boolean {
  if (one.way !== 'link' || !one.url || one.off) return false
  const last = one.reads.at(-1); if (one.ask && one.ask > (last?.at ?? 0)) return true
  if (!comesAlone(one)) return false
  if (!last) return true
  // One that waits for somebody was read well: the next one comes tomorrow.
  return last.wrong && !one.held && !last.no ? now - last.at >= HOUR : dayIn(last.at, zone) < dayIn(now, zone) && new Date(wall(now, zone)).getUTCHours() >= FROM
}
interface Lists { keep?: Parameters<typeof keepOriginal>[0]; box: Box; reach: Reach | undefined; inTurn: <T>(run: () => Promise<T>) => Promise<T> }
export function openLists({ box, reach, inTurn, keep }: Lists) {
  let busy = false
  /** A file, or a page where a file should be: it wants a sign-in, or it is the page about the file. */
  const understand = async (one: Supply, bytes: Uint8Array<ArrayBuffer>, type = ''): Promise<List | string> => {
    try {
      const packed = bytes[0] === 0x50 && bytes[1] === 0x4b
      if (!packed && (/html/i.test(type) || /^\s*<(!doctype|html)/i.test(new TextDecoder().decode(bytes.subarray(0, 200))))) return 'page'
      const list = readList(packed ? await readXlsx(bytes, { supplier: true }) : [{ name: one.name, cells: cellsOf(wordsOf(bytes)) }], { ...(one.map ? { map: one.map } : {}), currency: one.currency, fixed: true })
      return 'wrong' in list ? list.wrong : list.needsUnit?.length ? 'unit' : list
    } catch { return 'head' }
  }
  const read = async (one: Supply): Promise<List | string> => { try { const { bytes, type } = await reach!(fileOf(one.url!), BIG); return await understand(one, bytes, type) } catch (error) { return error instanceof NotThere ? error.why : 'head' } }
  /** The list as it stands now, with what came: taken, held, or only told of. */
  const settle = (still: Supply, got: List | string, by: { by: string; at: number; file?: string }): Supply => { if (typeof got === 'string') return readWrong(still, got, by); const why = still.read === undefined ? [] : strange(still.lines, got.lines).filter(issue => issue.what !== 'jump'); return why.length ? hold(still, got, why, by) : readInto(still, got, by) }
  async function look(now = Date.now()): Promise<number> {
    if (busy || !reach) return 0
    let many = 0
    busy = true
    try {
      for (const one of box.all('supply').filter((each) => dueNow(each, now, zoneOf(box)))) {
        many += 1; const got = await read(one), by = { by: 'server', at: Math.max(now, one.ask ?? 0) }
        await inTurn(async () => {
          const still = box.one('supply', one.id); if (!still || still.url !== one.url || still.off) return
          // What is new in it waits for the morning. It changes nothing by itself.
          const night = typeof got === 'string' ? undefined : nightOf(box, still.seller, by.at)
          box.put('supply', settle(still, got, by)); night?.(); await box.settled()
        })
      }
      return many
    } finally { busy = false }
  }
  /** Somebody's machine hands a list in at its address: the file as it is, or one of the files of a mail that a mail service passes on. Nobody is told more than that it came. */
  async function drop(request: Request, key: string, body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>): Promise<number> {
    if (request.method !== 'POST' && request.method !== 'PUT') return 405
    const one = key.length > 20 ? box.all('supply').find((each) => each.drop === key) : undefined; if (!one || one.off || !comesAlone(one)) return 404
    const bytes = await body(request, BIG); if (!bytes) return 413
    const type = request.headers.get('content-type') ?? '', named = /filename="?([^";]+)/i.exec(request.headers.get('content-disposition') ?? '')?.[1]; let file = named, inside = bytes, kind = type
    if (/^multipart\/form-data/i.test(type)) {
      const form = await new Response(bytes, { headers: { 'content-type': type } }).formData().catch(() => null), files = form ? [...form.values()].filter((each): each is File => typeof each !== 'string' && each.size > 0) : [], sheet = files.find((each) => SHEET.test(each.name))
      if (!form) return 400; if (!sheet) return 202
      file = sheet.name; inside = new Uint8Array(await sheet.arrayBuffer()); kind = sheet.type
    }
    const got = await understand(one, inside, kind)
    await inTurn(async () => {
      const still = box.one('supply', one.id)
      if (!still || still.drop !== key || still.off || !comesAlone(still)) return
      const next = settle(still, got, { by:'server', at:Date.now(), ...(file ? { file:file.slice(0,200) } : {}) })
      const name = file?.slice(0,200) || (inside[0] === 0x50 && inside[1] === 0x4b ? 'list.xlsx' : 'list.csv')
      const night = typeof got === 'string' ? undefined : nightOf(box, still.seller, Date.now())
      box.put('supply', keep && typeof got !== 'string' ? await keepOriginal(keep,next,got,inside,kind,name) : next)
      night?.(); await box.settled()
    })
    return 202
  }
  return { look, drop }
}
