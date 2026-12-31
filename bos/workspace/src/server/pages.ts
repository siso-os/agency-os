// origin: siso build. Box replaces records on edit. Holding the projected arrays therefore
// freezes membership and values at one stream position, without copying the record bodies.
import { randomUUID } from 'node:crypto'
import type { Held, Kind, Kinds } from '../base/model.ts'

export type Snapshot = {
  who: string
  pass?: string
  shut: boolean
  as: string
  at: number
  held: Held
  expires: number
  /** Pre-images of records modified after `at`, for keyset-backed SQLite snapshots. */
  overlay?: Map<string, Kinds[Kind] | null>
  /** Keyset cursor offsets (`kind -> offset -> afterId`) for SQLite-backed paging. */
  offsets?: Map<Kind, Map<number, string>>
  /** Cached visible totals per big kind for this snapshot. */
  totals?: Map<Kind, number>
}
const LIFE = 120_000
/** `most`: how many openings are held at once. One of a business kept on the disk holds only the small lists, so there is room for more of them. */
export function pages(most = 16) {
  const active = new Map<string, Snapshot>()
  function remember(who: string, pass: string | undefined, shut: boolean, at: number, held: Held, as = '', totals?: Map<Kind, number>) {
    const key = randomUUID()
    active.set(key, { who, pass, shut, as, at, held, expires: Date.now() + LIFE, ...(totals ? { totals } : {}) })
    if (active.size > most) makeRoom()
    return key
  }
  /** What is over goes first. Then the oldest of whoever holds the most: many tabs of one person cost nobody else theirs. */
  function makeRoom() {
    const now = Date.now(), many = new Map<string, number>()
    for (const [key, one] of active) if (one.expires <= now) active.delete(key); else many.set(one.who, (many.get(one.who) ?? 0) + 1)
    if (active.size <= most) return
    const top = Math.max(...many.values())
    for (const [key, one] of active) if (many.get(one.who) === top) { active.delete(key); return }
  }
  function find(key: string, who: string, pass: string | undefined, shut: boolean, as = '') {
    const one = active.get(key)
    if (!one || one.expires <= Date.now() || one.who !== who || one.pass !== pass || one.shut !== shut || one.as !== as) return
    active.delete(key)
    one.expires = Date.now() + LIFE
    active.set(key, one)
    return one
  }
  function parse(kind: Kind, cursor: string) {
    const [key, of, offset] = cursor.split(':'), start = Number(offset)
    if (!key || of !== kind || !Number.isSafeInteger(start) || start < 0 || cursor !== token(key, kind, start)) return
    return { key, start }
  }
  function read(kind: Kind, cursor: string, limit: number, who: string, pass: string | undefined, shut: boolean, as = '') {
    const parsed = parse(kind, cursor)
    if (!parsed) return
    const { key, start } = parsed
    const one = find(key, who, pass, shut, as)
    const items = one?.held[kind] as Kinds[Kind][] | undefined
    if (!one || !items || (start && start >= items.length)) return
    // Keep wide pages bounded even for long documents. A single record must still make progress.
    let end = Math.min(items.length, start + limit)
    if (limit > 250) {
      let bytes = 0
      for (let i = start; i < end; i++) {
        bytes += Buffer.byteLength(JSON.stringify(items[i])) + 1
        if (i > start && bytes > 2_000_000) { end = i; break }
      }
    }
    return { rows: items.slice(start, end), at: one.at, total: items.length, nextCursor: end < items.length ? token(key, kind, end) : null }
  }
  const token = (key: string, kind: Kind, start = 0) => [key, kind, start].join(':')
  /** Record pre-images on live snapshots before SQLite reflects newer writes. */
  function record(step: readonly { of: Kind; item: string; had: Kinds[Kind] | null }[]) {
    if (!active.size || !step.length) return
    const now = Date.now()
    for (const [key, one] of active) {
      if (one.expires <= now) { active.delete(key); continue }
      let overlay = one.overlay
      for (const { of, item, had } of step) {
        if (one.held[of]) continue
        if (!overlay) one.overlay = overlay = new Map()
        const id = `${of}/${item}`
        if (!overlay.has(id)) overlay.set(id, had)
      }
    }
  }
  function revoke(changed: (who: string, as: string) => boolean) {
    for (const [key, one] of active) if (one.expires <= Date.now() || changed(one.who, one.as)) active.delete(key)
  }
  return { remember, read, parse, token, record, revoke, find }
}
