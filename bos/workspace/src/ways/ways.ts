// origin: a partner's rules, taken over and told again. How things are done here, a short page for each. Whoever only reads one may propose a change to it: that
// lies beside the page until somebody who writes there agrees, and then everybody is asked to read it again. Never two at once on a page, never agreed by whoever
// proposed it, and never laid over a page that moved in between unless they say so. Pure.
import type { Amend, Doc, Person, Shows } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { isNamed, pennedBy } from '../base/seen.ts'
import { hasRead } from '../docs/pages.ts'
import { textOf, type Block } from '../docs/door.ts'
import type { World } from '../base/line.ts'
import { limitsOf, stopped } from '../roles/rights.ts'

type Here = Pick<World, 'all' | 'one'>
export type AmendWhy = 'gone' | 'fixed' | 'name' | 'theirs' | 'waits' | 'same' | 'said' | 'own' | 'moved' | 'why'
/** Nobody but whoever writes it sees it yet. */
export const isDraft = (doc: Doc) => doc.only?.length === 1
export const waysOf = (docs: Doc[]) => docs.filter((one) => one.way !== undefined && !one.bin && !one.shelf)
export const forThem = (doc: Doc, one: Pick<Person, 'team'>) => !doc.way || doc.way === one.team
/** An answer about this app: it is asked for when it is needed, and nobody is told to read it. */
export const isAnswer = (doc: Doc) => !!doc.guide?.id.startsWith('app-') && !doc.must
export type Reading = 'read' | 'again' | 'new'
export const readingOf = (doc: Doc, who: string): Reading => (hasRead(doc, who) ? 'read' : doc.seen?.[who] ? 'again' : 'new')
/** May they write in it, by the page itself and by what their roles give them? */
export function mayWrite(here: Here, me: Person | undefined, doc: Doc): boolean {
  const world = here as World; return !!me && !doc.bin && pennedBy((of, id) => here.one(of, id), me, doc) && !stopped(world, me, limitsOf(world, me), 'doc', doc, { ...doc, title: `${doc.title} `, by: me.id }, () => true)
}
export const openOn = (all: Amend[], doc: string) => all.find((one) => one.doc === doc && one.state === 'open')
export const hasMoved = (doc: Doc, one: Pick<Amend, 'from'>) => doc.at !== one.from
const says = (title: string, body: unknown[]) => `${title.trim()}\n${JSON.stringify(plain(body as Block[]))}`
const plain = (body: Block[]): unknown[] => body.flatMap((one) => { const words = Array.isArray(one.content) ? one.content.filter((bit) => bit.type !== 'text' || bit.text) : one.content; return one.type === 'paragraph' && !one.children?.length && Array.isArray(words) && !words.length ? [] : [[one.type, one.props?.level, one.props?.checked, words, plain(one.children ?? [])]] })
export const isSame = (a: { title: string; body: unknown[] }, z: { title: string; body: unknown[] }) => says(a.title, a.body) === says(z.title, z.body)

const STAND = ['state', 'said'] as const
const kept = (was: Amend, now: Amend, but: readonly string[]) => [...new Set([...Object.keys(was), ...Object.keys(now)])].every((key) => but.includes(key) || same(was[key as keyof Amend], now[key as keyof Amend]))
/** Why this may not be done to a proposed change, or nothing. */
export function wrongAmend(here: Here, me: Person, was: Amend | null, now: Amend | null): AmendWhy | undefined {
  if (!now) return was?.state === 'draft' && was.by === me.id ? undefined : 'fixed'
  const doc = here.one('doc', now.doc)
  if (!was || was.state === 'draft') {
    if (now.by !== me.id) return 'name'; if (was && (was.by !== me.id || was.doc !== now.doc)) return 'fixed'; if (now.said || (now.state !== 'draft' && now.state !== 'open')) return 'fixed'
    if (!doc || doc.bin || (doc.only && !isNamed(doc.only, me.id, me))) return 'gone'; if (now.guide && !mayWrite(here, me, doc)) return 'theirs'; if (now.state === 'draft') return
    if (doc.shelf || isDraft(doc)) return 'gone'; if (here.all('amend').some((one) => one.id !== now.id && one.doc === now.doc && one.state === 'open')) return 'waits'
    return isSame(doc, now) ? 'same' : undefined
  }
  if (was.state !== 'open') return 'said'; if (!kept(was, now, STAND)) return 'fixed'
  if (now.state === 'back') return was.by === me.id ? undefined : 'theirs'
  if ((now.state !== 'yes' && now.state !== 'no') || now.said?.by !== me.id) return 'fixed'
  if (!doc || doc.bin) return 'gone'; if (!mayWrite(here, me, doc)) return 'theirs'
  // Whoever takes a ready guide over is asked by the guide, not by themselves.
  if (was.by === me.id && !was.guide) return 'own'
  if (now.state === 'no') return now.said.why?.trim() ? undefined : 'why'
  return hasMoved(doc, was) && !now.said.over ? 'moved' : undefined
}

/** A short sign of some words: the same words give the same one. */
export function signOf(text: string): string { let at = 0x811c9dc5; for (let n = 0; n < text.length; n++) at = Math.imul(at ^ text.charCodeAt(n), 0x01000193) >>> 0; return at.toString(36) }
/** The new blocks under the names of the old ones where they are the same, or stand in the same place: a compare then shows words, not whole pages. */
export function named(was: Block[], now: Block[]): Block[] {
  const left = new Map(was.map((one, n) => [one.id, n])), words = (one: Block) => `${one.type} ${textOf([one])}`, to = new Map<number, Block>()
  now.forEach((one, n) => { const found = was.find((old) => left.has(old.id) && words(old) === words(one)); if (found) { left.delete(found.id); to.set(n, found) } })
  let low = -1
  return now.map((one, n) => {
    let old = to.get(n); if (old) low = was.indexOf(old)
    else { const next = [...to].filter(([k]) => k > n).map(([, block]) => was.indexOf(block)).filter((at) => at > low).sort((a, z) => a - z)[0] ?? was.length; old = was.slice(low + 1, next).find((each) => left.has(each.id) && each.type === one.type); if (old) { left.delete(old.id); low = was.indexOf(old) } }
    return old ? { ...one, id: old.id, ...(one.children?.length ? { children: named(old.children ?? [], one.children) } : {}) } : one
  })
}

export interface Ready { id: string; title: string; text: string; shows?: Shows; asked?: string[] }
/** What a ready guide becomes when it is taken: a draft; nothing, where it was taken already, thrown away or turned down; a draft made anew, where nobody touched
 *  it; and beside a page that is out, a proposed change. */
export type Takes = 'new' | 'same' | 'gone' | 'touched' | 'anew' | 'no' | 'waits' | 'amend'
export function takes(here: Here, one: Ready): { is: Takes; doc?: Doc; amend?: Amend } {
  const sign = signOf(`${one.title}\n${one.text}`), all = here.all('doc').filter((doc) => doc.guide?.id === one.id), doc = all.find((each) => !each.bin); if (!doc) return { is: all.length ? 'gone' : 'new' }
  if (doc.guide!.sign === sign) return { is: 'same', doc }; if (isDraft(doc)) return { is: doc.at === doc.guide!.at ? 'anew' : 'touched', doc }
  const mine = here.all('amend').filter((each) => each.doc === doc.id), open = mine.find((each) => each.state === 'open'); if (mine.some((each) => each.state === 'no' && each.guide === sign)) return { is: 'no', doc }
  return open ? (open.guide && open.guide !== sign ? { is: 'amend', doc, amend: open } : { is: 'waits', doc, amend: open }) : { is: 'amend', doc }
}
