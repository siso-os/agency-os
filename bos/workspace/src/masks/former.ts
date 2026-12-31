// origin: siso build. Who somebody on the list was called before, and the numbers and addresses they had: other people's notes still say them, long after the
// one who is meant was written down anew. They are read out of the log once, a bit at a time, and kept up from then on. Whoever is taken off the list
// is not kept here, and of an erased one nothing stays, not even in another's past.
import type { Kind, Kinds, Row } from '../base/model.ts'
import type { Known, Reads } from './book.ts'
import { Book } from './kept.ts'
import { saidBy, together, type Were } from './left.ts'
import { norm, type Shelf } from './shelf.ts'
import { COMMON, STOP, TITLES } from './words.ts'

/** Some lines of the log, oldest first, and up to which one it was looked: those where something was another way before. */
export interface Earlier { to: number; end: boolean; lines: readonly { of: string; item: string; was: object }[] }
export type Log = (after: number) => Earlier | Promise<Earlier>
const OF = new Set<string>(['row', 'person', 'thread', 'order', 'bill', 'visit', 'claim', 'errand', 'buyer', 'account', 'entry'])
const BITE = 6, pause = () => new Promise<void>((done) => { setImmediate(done) })
/** "Khách mới" was nobody's name: it stood there until they had said theirs. */
const isNobody = (name: string) => (name.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).every((word) => TITLES.has(word) || STOP.has(word) || COMMON.has(word))
const FRESH = (): Were => together([])

export interface Former {
  ready(): Promise<void>
  known(): Known[] & { shelf?: Shelf }
  /** Without its spaces, as `accounts.ts` has them. */
  accounts(): ReadonlySet<string>
  changed(of: Kind, id: string, was: Kinds[Kind], now: Kinds[Kind] | null): void
  gone(ids: Iterable<string>, said: Were): void
  readonly size: number
}
export function formerOf({ box, log, now = () => performance.now() }: { box: Reads; log?: Log | undefined; now?: () => number }): Former {
  const book = new Book(), all = new Map<string, Were>(), held = new Map<string, number>()
  let accounts = new Set<string>(), read = !log, reading: Promise<void> | undefined
  /** Erased while the log is read: a line that was fetched before that is not taken in. */
  let erased = 0
  const many = (one: Were) => one.known.names.length + one.known.places.length + one.known.phones.size + one.known.numbers.size + one.accounts.length, has = (one: Were) => many(one) > 0
  const count = (some: readonly string[], by: 1 | -1) => { for (const one of some) { const n = (held.get(one) ?? 0) + by; if (n > 0) { held.set(one, n); accounts.add(one) } else { held.delete(one); accounts.delete(one) } } }
  const keep = (key: string, next: Were | undefined) => {
    const [of, id] = [key.slice(0, key.indexOf('/')) as Kind, key.slice(key.indexOf('/') + 1)], had = all.get(key), some = next && has(next) ? next : undefined
    if (!had && !some) return
    if (some) count(some.accounts, 1); if (had) count(had.accounts, -1)
    if (some) all.set(key, some); else all.delete(key)
    book.lay(of, id, some?.known)
  }
  const less = (one: Were, not: (is: 'name' | 'place' | 'number', said: string) => boolean): Were => ({ known: { ...one.known, names: one.known.names.filter(({ name }) => !not('name', norm(name))), places: one.known.places.filter((each) => !not('place', norm(each))), phones: new Set([...one.known.phones].filter((each) => !not('number', each))), numbers: new Set([...one.known.numbers].filter((each) => !not('number', each))) }, accounts: one.accounts.filter((each) => !not('number', each)) })
  const without = (one: Were, other: Were) => { const names = new Set(other.known.names.map(({ name }) => norm(name))), places = new Set(other.known.places.map(norm)), numbers = new Set([...other.known.phones, ...other.known.numbers, ...other.accounts]); return less(one, (is, said) => (is === 'name' ? names : is === 'place' ? places : numbers).has(said)) }
  function add(of: Kind, id: string, said: Were) {
    const mine = less(said, (is, one) => is === 'name' && isNobody(one)); if (!has(mine)) return
    const key = `${of}/${id}`; keep(key, together([all.get(key) ?? FRESH(), mine]))
  }
  async function readAll() {
    let bite = now() + BITE
    for (let after = 0; ;) {
      const at = erased, some = await log!(after)
      if (at !== erased) continue
      for (const { of, item, was } of some.lines) {
        if (!OF.has(of)) continue
        const one = box.one(of as Kind, item); if (!one) continue
        // The log has only what was changed: what a row says of somebody is said field by field.
        const { agent, way } = one as { agent?: boolean; way?: string }
        add(of as Kind, item, saidBy(of as Kind, (of === 'row' ? { ...one, values: (was as Row).values ?? {} } : { agent, way, ...was, id: item }) as Kinds[Kind], box))
        if (now() > bite) { book.settle(); await pause(); bite = now() + BITE; if (at !== erased) break }
      }
      book.settle()
      if (at !== erased) continue
      if (some.end) break
      after = some.to
      if (now() > bite) { await pause(); bite = now() + BITE }
    }
    read = true
  }
  return {
    get size() { return all.size },
    /** One that could not be read is read again by whoever asks next, and until then nobody is told anything. */
    async ready() { if (!read) await (reading ??= readAll().finally(() => { reading = undefined })) },
    known: () => { book.settle(); return Object.assign(book.known, { shelf: book.shelf }) },
    accounts: () => accounts,
    changed(of, id, was, next) {
      if (!OF.has(of)) return
      if (!next) { keep(`${of}/${id}`, undefined); return }
      add(of, id, without(saidBy(of, was, box), saidBy(of, next, box)))
    },
    gone(ids, said) { erased += 1; for (const id of ids) keep(id, undefined); for (const [key, one] of [...all]) { const next = without(one, said); if (many(next) < many(one)) keep(key, next) } },
  }
}
