// origin: siso build. A page of up to 2,000 records, read in bites of a few milliseconds. Each bite is a small page of the same opening, so what was saved
// between two of them does not show, just as between two pages. Each record is written out once, and those texts are the answer.

/** What a small page gives: `readBigPage` and `pages().read`. */
export type Part = { rows: readonly unknown[]; at: number; total: number; nextCursor: string | null }
/** A page stays this small, also with long records in it. One record always goes. */
const LARGE = 2_000_000
/** A bite is to take so many milliseconds, and is never more records than this. */
const AIM = 2, MOST = 250

export function widePage(cursor: string, limit: number, clock: () => number = () => performance.now()) {
  const texts: string[] = []
  let place: string | null = cursor, size = 50, bytes = 0, last: Part | undefined
  return {
    /** One bite; true once the page is done. `read` is given anew each time: who asks and what they may see is looked at again.
     *  `undefined`: this opening is not there any more. */
    bite(read: (cursor: string, many: number) => Part | undefined): boolean | undefined {
      const from = clock(), many = Math.min(size, limit - texts.length), part = read(place!, many)
      if (!part) return undefined
      last = part
      const some = part.rows.map((row) => JSON.stringify(row)), more = some.reduce((sum, text) => sum + Buffer.byteLength(text) + 1, 0)
      if (bytes + more > LARGE && texts.length + some.length > 1) {
        // Too much for one page. What was there before this bite is the page; with nothing before it, fewer are taken.
        if (texts.length) return true
        size = Math.max(1, Math.floor(some.length / 4))
        return false
      }
      for (const text of some) texts.push(text)
      bytes += more
      place = part.nextCursor
      size = Math.max(1, Math.min(MOST, Math.round(many * Math.min(2, AIM / Math.max(0.1, clock() - from)))))
      return place === null || texts.length >= limit
    },
    text(): string {
      if (!last) throw new Error('Nothing was read')
      return `{"rows":[${texts.join(',')}],"at":${last.at},"total":${last.total},"nextCursor":${JSON.stringify(place)}}`
    },
  }
}
