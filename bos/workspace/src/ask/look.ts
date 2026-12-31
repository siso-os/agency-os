// origin: siso build. Finding by the words of a question: the whole of it first, then its telling words one by one, so a page that has more of them stands
// higher, and what is on the page behind it is meant first.
import type { Box } from '../base/box.ts'
import { type Told, readableDocs, readableName, textOf } from './from.ts'
import { findAll } from '../finds.tsx'
import type { Found, Module } from '../modules.tsx'
import { enough, mentions, tellingOf, wordsOf, worthAmong } from './bears.ts'

const SMALL = new Set(['the', 'a', 'an', 'is', 'are', 'do', 'does', 'we', 'i', 'to', 'of', 'in', 'on', 'for', 'what', 'who', 'how', 'when', 'where', 'why', 'which', 'our', 'my', 'after', 'about', 'and', 'or'])
export interface Line { of: string; id: string; title: string; line?: string; href: string }

export function look(box: Box, modules: Module[], asked: string, near: Told): Line[] {
  const telling = asked.toLowerCase().replace(/[?.,!]/g, '').split(/\s+/).filter((one) => one.length > 2 && !SMALL.has(one)), score = new Map<string, { one: Found & { of: string }; n: number }>()
  for (const part of [telling.join(' '), ...telling]) for (const one of part ? findAll(box, modules, part) : []) { const had = score.get(one.href); score.set(one.href, { one, n: (had?.n ?? 0) + 1 + (one.worth ?? 0) / 100 }) }
  for (const one of score.values()) if (near.rows.has(one.one.id)) one.n += 2
  // One word in common with a longer question is no find, and what says nothing of its rarest word is none either.
  const tells = tellingOf(asked), docs = new Map(readableDocs(box).map((one) => [one.id, one]))
  const all = [...score.values()].map((each) => ({ ...each, words: wordsOf(`${each.one.title} ${each.one.line ?? ''} ${each.one.href.startsWith('#/docs/') ? textOf(docs.get(each.one.id)?.body ?? []) : ''}`) })), worth = worthAmong(all.map((each) => each.words))
  const list = all.filter(({ one, words }) => near.rows.has(one.id) || (enough(tells, words, worth) && mentions(tells, one.title, words, worth))).sort((a, z) => z.n - a.n), inBook = new Map(list.filter(({ one }) => one.href.startsWith('#/docs/')).map(({ one }) => [one.title, one.id]))
  // A page of the handbook that also stands in the help centre is one find, not two.
  return list.filter(({ one }) => !inBook.has(one.title) || inBook.get(one.title) === one.id).slice(0, 6).map(({ one }) => ({ of: one.of, id: one.id, title: one.title, ...(one.line ? { line: one.line } : {}), href: one.href }))
}
/** What goes along with a question: the page behind it, then what was found, with the words of a page of ours. */
export function context(box: Box, near: Told, found: readonly Line[]): { title: string; words: string; href: string }[] {
  const name = readableName(box), docs = new Map(readableDocs(box).map((one) => [one.id, one]))
  return [...near.found, ...found.map((one) => ({ title: one.title, words: (one.href.startsWith('#/docs/') ? textOf(docs.get(one.id)?.body ?? [], name) : '') || one.line || '', href: one.href }))]
}
