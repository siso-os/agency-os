// origin: siso build. The ready-made business that is nearest to what somebody says theirs is, in a word or in a whole sentence.
import { fold } from '../base/words.ts'
import { READY, type Ready } from './list.ts'

const SMALL = new Set(['we', 'are', 'a', 'an', 'the', 'and', 'our', 'have', 'run', 'my', 'is', 'in', 'of', 'with', 'for', 'to', 'i', 'it', 'us', 'that', 'small', 'business', 'company', 'shop', 'chung', 'toi', 'la', 'cua', 'mot', 'va', 'co'])
/** The nearest first. Every word counts by itself, so a whole sentence finds something too; the words as they were said, side by side, count once more. */
export function nearest(asked: string): Ready[] {
  const said = fold(asked).trim(), all = said.split(/[^\p{L}\d]+/u).filter(Boolean), wanted = all.filter((one) => one.length > 1 && !SMALL.has(one)), sought = wanted.length ? wanted : all
  if (!sought.length) return READY
  return READY.map((one) => { const name = fold([...one.trade, one.also].join(' ')), rest = fold([...one.line, ...one.tables.map(([table]) => table)].join(' ')); return { one, worth: sought.reduce((sum, word) => { const stem = word.replace(/(ing|ers|er|es|s)$/, ''), at = stem.length > 2 ? stem : word; return sum + (name.includes(at) ? 3 : rest.includes(at) ? 1 : 0) }, name.includes(said) ? 1 : 0) } }).filter((one) => one.worth).sort((a, z) => z.worth - a.worth).map((one) => one.one)
}
