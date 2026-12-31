// origin: siso build. What the server does by itself often goes through every order or every row. In a large business that reading holds up everybody who
// saves, so it is done beforehand, in bites, and the work itself then runs in one piece on lists that are right at that moment.
import type { Box, BoxBacking } from '../base/box.ts'
import type { Kind, Kinds, Person } from '../base/model.ts'
import { inBites, theirRecords } from './big-query.ts'
import { bigBoxBacking, isBigKind, type BigKind, type BigTables } from './big-tables.ts'

/** So often the lists are made again when too much was written meanwhile. Then the work is done anyway, and reads them itself. */
const TRIES = 3
/** What is known to go through a whole list. What is not named here is learned the first time it runs. */
const KNOWN: Record<string, readonly BigKind[]> = { theirs: ['order', 'row'] }

/** What is asked for seldom and goes through whole lists: by where it is asked. They are read in bites before it begins. */
const ASKED: [where: RegExp, lists: readonly BigKind[]][] = [
  [/^\/api\/ground$/, ['payment']],
  [/^\/api\/pack\/transfer-qr\//, ['payment', 'bill']],
  [/^\/api\/pack\/figures\//, ['order', 'bill', 'payment', 'row']],
  [/^\/in\/stripe$/, ['payment', 'bill']],
  [/^\/v\//, ['row']],
]
const NONE: readonly BigKind[] = []
export const longLists = (path: string): readonly BigKind[] => ASKED.find(([where]) => where.test(path))?.[1] ?? NONE
/** Every page of the shop looks when the next price begins. Whoever orders, or looks at an order, needs the orders too. */
export const shopLists = (path: string, method: string): readonly BigKind[] => (method === 'POST' || /\/orders\//.test(path) ? ['row', 'order'] : ['row'])

/** `settled`: the disk and the world in memory say the same just now. `little`: a business this small is read in no time. */
export function wholeLists(box: Box, big: BigTables, settled: () => boolean, little: () => boolean) {
  // Nobody asks here but the server itself: it gets everything as it stands.
  const records = theirRecords(big, () => ({ box, here: box, me: { id: '' } as Person, as: undefined, shows: 'all' }), settled)
  const needs = new Map<string, Set<BigKind>>(Object.entries(KNOWN).map(([id, kinds]) => [id, new Set(kinds)]))
  const plain = bigBoxBacking(big), read = new Map<string, number>()
  /** The job that runs now, and its lists for as long as nothing more is on the disk. What it wrote itself the box lays over them. */
  let runs: { id: string; at: number; lists: Map<BigKind, unknown[]> } | undefined
  const backing: BoxBacking = {
    ...plain,
    all: ((kind: Kind) => {
      if (!isBigKind(kind)) return plain.all(kind)
      const mine = runs
      if (mine) {
        let kinds = needs.get(mine.id)
        if (!kinds) needs.set(mine.id, (kinds = new Set()))
        kinds.add(kind)
        const had = mine.at === big.logN() ? mine.lists.get(kind) : undefined
        if (had) return had
      }
      const ready = little() ? undefined : records.now(kind)
      if (!ready && mine) read.set(mine.id, (read.get(mine.id) ?? 0) + 1)
      const list = ready ?? plain.all(kind)
      if (mine && mine.at === big.logN()) mine.lists.set(kind, list)
      return list
    }) as BoxBacking['all'],
  }
  /** Runs `does` in one piece. Undefined: a list it needs is not at hand, and nothing was done. */
  const inOne = <T>(id: string, does: () => T, anyway: boolean): { did: T } | undefined => {
    const lists = new Map<BigKind, unknown[]>()
    if (!anyway) for (const kind of needs.get(id) ?? []) { const list = records.now(kind); if (!list) return undefined; lists.set(kind, list) }
    runs = { id, at: big.logN(), lists }
    try { return { did: does() } } finally { runs = undefined }
  }
  return {
    backing,
    /** How often a job read a whole list while everybody waited. */
    readAtOnce: (id: string) => read.get(id) ?? 0,
    /** Has these lists at hand, read in bites while others go on. For whatever cannot wait in the middle of its work. */
    async near(kinds: readonly BigKind[]) {
      if (!kinds.length || little() || !big.linksReady()) return
      for (const kind of kinds) if (!records.now(kind)) await records.ready(kind)
    },
    /** Which of a kind are to be looked at closer, asked of each while others go on. What is found may be old by then, so whoever writes asks again.
     *  Undefined: this business is small, or the list cannot be kept; then everything is looked at at once. */
    async sift<K extends BigKind>(kind: K, start: () => (one: Kinds[K]) => boolean, signal?: AbortSignal): Promise<string[] | undefined> {
      if (little() || !big.linksReady()) return undefined
      if (!records.now(kind)) await records.ready(kind)
      const all = records.now(kind)?.slice() as Kinds[K][] | undefined
      return all && inBites(() => true, function* () {
        const is = start(), out: string[] = []
        for (let n = 0; n < all.length && !signal?.aborted; n += 1) { if (is(all[n]!)) out.push(all[n]!.id); if (n % 50 === 49) yield }
        return out
      })
    },
    /** Gets the lists ready while others go on, then does the work inside `turn`, where nobody else writes. All it sees is from that one moment.
     *  Until then nothing was done, so what is cut off or begins again has nothing to undo, and sees whatever an earlier run wrote. */
    async run<T>(id: string, turn: <R>(work: () => Promise<R>) => Promise<R>, does: () => T, signal?: AbortSignal): Promise<T | undefined> {
      const act = (anyway: boolean) => turn(async () => { if (signal?.aborted) return { did: undefined }; const done = inOne(id, does, anyway); if (done) await box.settled(); return done })
      for (let tries = 0; tries < TRIES && needs.get(id)?.size && !little(); tries += 1) {
        // Without its indexes nothing can be kept. If they cannot be made, it is read as before.
        if (!big.linksReady() && !(await big.ready().then(() => big.linksReady(), () => false))) break
        for (const kind of needs.get(id)!) { if (signal?.aborted) return undefined; await records.ready(kind) }
        const done = await act(false)
        if (done) return done.did
      }
      return (await act(true))!.did
    },
  }
}
