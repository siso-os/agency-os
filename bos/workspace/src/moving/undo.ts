// origin: siso build. Takes back the last run that brought a business in, with one press: what came goes, what it changed is as it was, and the history says
// so. Whatever was done here since with what came (sold it, corrected it) is work of somebody, so it is never thrown away on the way: either nothing is
// taken back, or those things stay with all they need to be right, and the rest goes (`keep`).
import type { House, Kind } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { kindsSaid } from './words.ts'
import type { Run } from '../server/sql.ts'
import { countAgain, first, hasMoving, markOf, pen, read, sealOf } from './move.ts'

export interface Undone { dry: boolean; run: number; source: string; /** Things taken out again, and things put back as they were. */ out: number; back: number; /** What stays, by kind, because something here needs it. */ stays: Record<string, number>; /** What was made or changed here with it, by kind. */ used: Record<string, number>; stops: string[]; ms: number }
export class Stays extends Error { undone: Undone; constructor(undone: Undone) { super(undone.stops.join('\n')); this.undone = undone } }
export { kindsSaid }

export function undo(run: Run, { dry = false, keep = false, vi = false, now = Date.now() }: { dry?: boolean; keep?: boolean; vi?: boolean; now?: number } = {}): Undone {
  const began = performance.now(), which = hasMoving(run) ? first(run, 'SELECT run, source FROM moving_runs WHERE undone IS NULL ORDER BY run DESC LIMIT 1') : undefined
  const done: Undone = { dry, run: Number(which?.run ?? 0), source: String(which?.source ?? ''), out: 0, back: 0, stays: {}, used: {}, stops: [], ms: 0 }, stop = (en: string, viet: string): never => { done.stops.push(vi ? viet : en); done.ms = Math.round(performance.now() - began); throw new Stays(done) }
  if (!which) return stop('Nothing was brought in, or all of it was taken back already.', 'Chưa chuyển gì vào, hoặc đã hoàn tác hết.')
  const { source } = done, number = done.run, mark = markOf(source), key = (kind: string, id: string) => `${kind}/${id}`
  const house = read(run, 'house')[0]!, seat = house.me, more = (into: Record<string, number>, kind: string) => { into[kind] = (into[kind] ?? 0) + 1 }
  /** What this run made, with how it left it; and what it changed or took out, with how that was. */
  const made = new Map<string, string>(), was = new Map<string, { kind: Kind; id: string; value: string; now: string | null; row: string | null }>()
  for (const one of run("SELECT kind, id, seal FROM moving_items WHERE run = ? AND seal <> '' AND old <> '*book'", number)) made.set(key(String(one.kind), String(one.id)), String(one.seal))
  for (const one of run('SELECT kind, id, value, now, row FROM moving_was WHERE run = ?', number)) was.set(key(String(one.kind), String(one.id)), { kind: String(one.kind) as Kind, id: String(one.id), value: String(one.value), now: one.now === null ? null : String(one.now), row: one.row === null ? null : String(one.row) })

  // Everything that stays is read once, for what it names. Ids from an old system start with its mark, so what names one is found whatever kind it is.
  const names = new RegExp(`"(${mark}-[^"\\\\]+)"`, 'g'), needs = new Map<string, Set<string>>(), hangs = new Map<string, string[]>(), stays = new Set<string>(), named = new Set<string>(), byId = new Map<string, string[]>()
  for (const one of made.keys()) { const id = one.slice(one.indexOf('/') + 1), all = byId.get(id); if (all) all.push(one); else byId.set(id, [one]) }
  const look = (text: string) => { const all = new Set<string>(); for (const [, id] of text.matchAll(names)) if (byId.has(id!)) all.add(id!); return all }
  // The sheets everything stands in are named by every row, so they are kept only when a row of here stands in them.
  const HANGS = new Set(['trip', 'payment', 'bill', 'buyer'])
  // The tier of a customer is counted by the server each day, so it is nobody's work: it goes with the customer.
  for (const kind of [...run("SELECT DISTINCT kind FROM items WHERE kind <> 'memberTier'")].map((one) => String(one.kind))) for (const one of run('SELECT kind, id, value FROM items WHERE kind = ?', kind)) {
    const id = String(one.id), at = key(kind, id), text = String(one.value), seal = made.get(at)
    if (seal !== undefined && sealOf(text) === seal) {
      const all = look(text); all.delete(id); if (HANGS.has(kind)) { const { batch, order, bill } = JSON.parse(text) as { batch?: string; order?: string; bill?: string }; for (const on of [batch, order, bill]) if (on) { const own = hangs.get(on); if (own) own.push(at); else hangs.set(on, [at]) } }
      if (all.size) needs.set(at, all); continue
    }
    const before = was.get(at)
    if (seal !== undefined) { stays.add(at); more(done.used, kind) }
    else if (before && kind !== 'house') { if (before.now === null || sealOf(text) !== sealOf(before.now)) { stays.add(at); more(done.used, kind) } else continue }
    const all = look(text); if (all.size && seal === undefined && !before && kind !== 'house') more(done.used, kind); for (const each of all) named.add(each)
  }
  // Something taken out by the run comes back, unless somebody has made it again here.
  if (Object.keys(done.used).length && !keep) return stop(`People here have worked with what came in: ${kindsSaid(done.used, false)}. Nothing was taken back. You can take back the rest and keep what they used.`, `Ở đây đã có người làm việc với dữ liệu chuyển vào: ${kindsSaid(done.used, true)}. Chưa hoàn tác gì. Bạn có thể hoàn tác phần còn lại và giữ những gì đã dùng.`)
  const open = [...named, ...[...stays].map((one) => one.slice(one.indexOf('/') + 1))], seen = new Set<string>()
  while (open.length) { const id = open.pop()!; if (seen.has(id)) continue; seen.add(id); for (const at of [...(byId.get(id) ?? []), ...(hangs.get(id) ?? [])]) { stays.add(at); open.push(at.slice(at.indexOf('/') + 1), ...(needs.get(at) ?? [])) } }

  const { store, flush } = pen(run, { mark, number: number * 1000 + 999, seat, now, dry }), stored = (kind: string, id: string) => { const one = first(run, 'SELECT value FROM items WHERE kind = ? AND id = ?', kind, id); return one ? String(one.value) : null }
  if (!dry) run('PRAGMA cache_size = -262144')
  const last: string[] = []
  const takeOut = (at: string) => { const cut = at.indexOf('/'), kind = at.slice(0, cut) as Kind, id = at.slice(cut + 1), text = stored(kind, id); if (text !== null) { store(kind, id, text, null); done.out += 1 }; const tier = kind === 'row' ? stored('memberTier', id) : null; if (tier !== null) store('memberTier', id, tier, null); if (!dry) run('DELETE FROM moving_items WHERE kind = ? AND id = ?', kind, id) }
  for (const at of made.keys()) { if (stays.has(at)) more(done.stays, at.slice(0, at.indexOf('/'))); else if (at.startsWith('table/') || at.startsWith('role/')) last.push(at); else takeOut(at) }
  for (const [at, one] of was) {
    if (stays.has(at)) { more(done.stays, one.kind); continue }
    const text = stored(one.kind, one.id)
    if (one.kind === 'house') {
      // Of the house only the opening figures came, and that whoever sells sees their own sales: what else was set since stays.
      const { book: old, sellers } = JSON.parse(one.value) as House, brought = JSON.parse(one.now ?? one.value) as House, now = JSON.parse(text!) as House, next = { ...now }
      if (brought.sellers !== sellers && now.sellers === brought.sellers) { if (sellers) next.sellers = sellers; else delete next.sellers }
      if (!same(brought.book, old)) {
        if (sealOf(JSON.stringify(now.book)) !== first(run, "SELECT seal FROM moving_items WHERE kind = 'house' AND id = ?", `${mark}-book`)?.seal) { more(done.stays, 'house'); continue }
        if (old) next.book = old; else delete next.book
        if (!dry) { if (old && first(run, "SELECT 1 AS n FROM moving_items WHERE kind = 'house' AND id = ? AND run < ?", `${mark}-book`, number)) run("UPDATE moving_items SET seal = ? WHERE kind = 'house' AND id = ?", sealOf(JSON.stringify(old)), `${mark}-book`); else run("DELETE FROM moving_items WHERE kind = 'house' AND id = ?", `${mark}-book`) }
      }
      if (!same(next, now)) { store('house', one.id, text, JSON.stringify(next)); done.back += 1 }
      continue
    }
    if (text !== one.value) { store(one.kind, one.id, text, one.value); done.back += 1 }
    if (!dry && one.row) { const led = JSON.parse(one.row) as Record<string, string | number>; run('INSERT INTO moving_items (kind, id, source, area, old, seal, run) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET seal = excluded.seal, run = excluded.run', led.kind!, led.id!, led.source!, led.area!, led.old!, led.seal!, led.run!) }
  }
  for (const at of last) takeOut(at)
  if (!dry) {
    flush(); run("DELETE FROM moving_items WHERE run = ? AND seal = ''", number); run('DELETE FROM moving_files WHERE run = ?', number); run('DELETE FROM moving_left WHERE run = ?', number)
    run('DELETE FROM moving_was WHERE run = ?', number); run('UPDATE moving_runs SET undone = ? WHERE run = ?', now, number); countAgain(run); run('PRAGMA cache_size = -2000')
  }
  done.ms = Math.round(performance.now() - began); return done
}
