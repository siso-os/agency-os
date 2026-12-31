// origin: siso build. The words an account never says, found however they are written: with other letters that look the same, with signs nobody
// sees between them, over two lines. Never inside a longer word. The box you answer in, a kept line and the server ask the same.
import type { Desk } from '../base/model.ts'

type Has = { one: (of: 'desk', id: string | undefined) => Desk | undefined }
/** Letters of another alphabet that look like ours. */
const ALIKE: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ο: 'o', α: 'a', ν: 'v', ι: 'i' }
export const plainly = (words: string) => words.normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, '').toLowerCase().replace(/[а-яіјѕα-ω]/g, (one) => ALIKE[one] ?? one).replace(/\s+/g, ' ')
const literal = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The first of them that stands in these words, as the account wrote it down. */
export function breaks(never: string[], words: string): string | undefined {
  const said = plainly(words)
  return never.find((one) => { const no = plainly(one).trim(); return !!no && new RegExp(`(?<![\\p{L}\\p{N}])${literal(no)}(?![\\p{L}\\p{N}])`, 'u').test(said) })
}
export const breaksIn = (box: Has, desk: string | undefined, words: string) => { const one = desk ? box.one('desk', desk) : undefined; return one ? breaks(one.never, words) : undefined }
