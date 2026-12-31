// origin: a partner's screen, taken over as code and set on the box. Why something could not be done, in words.
import { formatNumber } from '@siso-blocks/ui'
import type { Wrong } from './acts.ts'
import { fill, type T } from './say.ts'

export function wrongWords(t: T, { why, line, n: many, sum, twin }: Wrong, say: (cents: number) => string = String): string {
  const n = line?.words ?? '', words: Partial<Record<Wrong['why'], string>> = { lines: t.needLine, count: t.needCount, less: `${n}: ${t.tooMuch}`, codes: t.wrongCodes, which: t.wrongCodes, gone: t.wrongGone, twice: t.wrongTwice, none: t.wrongNone, sold: t.wrongSold, few: t.wrongSold, paid: t.wrongPaid, left: t.wrongLeft, kept: t.wrongKept, numbers: t.wrongNumbers, counted: t.wrongCounted, price: t.wrongPrice, order: t.wrongOrder, under: t.wrongUnder, uneven: t.wrongUneven, boxes: t.wrongBoxes, weight: t.wrongWeight, spread: t.wrongSpread, same: fill(t.wrongSame, { p: twin ?? '' }) }
  return fill(words[why] ?? t.wrongOther, { n, k: sum === undefined ? formatNumber(many ?? 0) : say(sum) })
}
