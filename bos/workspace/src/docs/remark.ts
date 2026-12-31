// origin: siso build. A comment, and who hears of it: whoever is named in it, whoever the thing was given to, and whoever wrote in a
// thread there that is still open. A settled thread rings nobody again.
import type { Box } from '../base/box.ts'
import { short } from '../base/cut.ts'
import { hrefOf, nameOf } from '../base/links.ts'
import { newId, type Person, type Remark } from '../base/model.ts'
import { seenBy } from '../base/seen.ts'
import { list } from '../fields/api.ts'
import { whoOf } from '../mine/api.ts'
import { hrefOn, limitsOf, openTable } from '../roles/api.ts'
import { namesOut } from '../talk/api.ts'

export interface Hears { id: string; named: boolean }
type Of = Remark['on']

/** Nobody is told of what they cannot open. */
export function opens(box: Box, who: Person, on: Of): boolean {
  if (on.of === 'doc') { const doc = box.one('doc', on.id); return !!doc && seenBy((of, id) => (id ? box.one(of, id) : undefined), who.id, 'doc', doc) }
  if (who.access === 'guest' || !hrefOn(box, hrefOf(box, on), who)) return false
  return on.of !== 'row' || openTable(box, limitsOf(box, who), box.one('row', on.id)?.table)
}
/** Whose it is: the people on a row, whoever wrote a page last. */
function whose(box: Box, { of, id }: Of): string[] {
  if (of === 'row') { const row = box.one('row', id), table = row && box.one('table', row.table), field = table && whoOf(table); return field ? list(row!.values[field.id]) : [] }
  return [box.one(of, id)?.by ?? '']
}
/** Everybody who hears of these words, the named first. `under`: the thread they answer. */
export function hears(box: Box, on: Of, words: string, under?: string): Hears[] {
  const named = new Set(namedIn(words))
  const said = box.all('remark').filter((one) => one.on.of === on.of && one.on.id === on.id && one.health === undefined), shut = new Set(said.filter((one) => one.done).map((one) => one.id))
  const there = said.filter((one) => (under ? one.id === under || one.under === under : !shut.has(one.under ?? one.id)))
  return [...new Set([...named, ...whose(box, on), ...there.map((one) => one.by)])].flatMap((id) => {
    const who = id === box.me ? undefined : box.one('person', id)
    return who && !who.left && !who.agent && opens(box, who, on) ? [{ id, named: named.has(id) }] : []
  })
}
/** Who is named in the words. */
const namedIn = (words: string) => [...words.matchAll(/@\[person:([^\]]+)\]/g)].map((met) => met[1]!)
/** Whoever is named only now, when a comment is changed: nobody hears the same words twice. */
export function newlyNamed(box: Box, one: Remark, words: string): Hears[] { const had = new Set(namedIn(one.words)); return hears(box, one.on, words, one.under).filter((each) => each.named && !had.has(each.id)) }
/** Other words for a comment of one's own. */
export function rewrite(box: Box, one: Remark, words: string): void {
  const said = words.trim(); if (!said || said === one.words) return
  const to = newlyNamed(box, one, said)
  box.together(() => { box.patch('remark', one.id, { words: said, edited: Date.now() }); tell(box, { ...one, words: said }, to) })
}
/** Writes it down and tells them, as one step. What they get leads to the comment itself. */
export function remarkOn(box: Box, on: Of, words: string, part: Partial<Remark> = {}): Remark | undefined {
  const said = words.trim(); if (!said) return undefined
  const to = hears(box, on, said, part.under)
  return box.together(() => { const one = box.put('remark', { ...part, id: newId(), on, by: box.me, at: Date.now(), words: said }); tell(box, one, to); return one })
}
function tell(box: Box, one: Remark, to: Hears[]) {
  const vi = box.one('house', 'house')?.lang === 'vi', called = nameOf(box), at = Date.now()
  const title = short(called(one.on.of, one.on.id) || (vi ? 'trang chưa đặt tên' : 'a page without a name'), 48), line = short(namesOut(one.words.replace(/\s+/g, ' '), called).words, 110)
  const does = (named: boolean) => (named ? (vi ? 'nhắc đến bạn trong' : 'named you on') : one.under ? (vi ? 'trả lời trong' : 'answered on') : vi ? 'viết trong' : 'wrote on')
  for (const { id, named } of to) box.put('notice', { id: newId(), to: id, by: box.me, at, words: `${does(named)} “${title}”: ${line}`, on: { ...one.on, at: one.id } })
}
