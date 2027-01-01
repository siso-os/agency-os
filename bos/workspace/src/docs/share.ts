// origin: siso build. Who reads a page and who writes in it, the way it is set: everybody, or by name. What is inside a page takes it over
// (base/seen.ts), so a page can be narrower than the one it stands in and never wider.
import type { Box } from '../base/box.ts'
import type { Doc, Person } from '../base/model.ts'
import { isNamed, lessFor, roleIn, sharedWith } from '../base/seen.ts'
import { sharedOnly } from '../roles/rights.ts'

export type Level = 'write' | 'read' | 'none'
export type Privacy = 'me' | 'roles' | 'all'
/** One plain label for the three sharing levels of a Knowledge page. */
export function privacyOf(doc: Pick<Doc, 'only'>, meId: string): Privacy {
  if (!doc.only) return 'all'
  if (doc.only.length === 1 && doc.only[0] === meId) return 'me'
  if (doc.only.length > 0 && doc.only.every((entry) => entry === meId || entry.startsWith('@'))) return 'roles'
  return doc.only.length === 1 ? 'me' : 'roles'
}
/** Set a page to one of the three plain sharing levels: only me, chosen positions, or everybody. */
export function setPrivacy(box: Box, doc: Doc, next: Privacy, roleIds: readonly string[] = []) {
  const me = box.me
  if (next === 'me') {
    box.patch('doc', doc.id, { only: [me], pen: undefined, less: undefined, with: undefined, web: undefined })
    return
  }
  if (next === 'roles') {
    const picked = [...new Set([me, ...roleIds.map((id) => (id.startsWith('@') ? id : roleIn(id)))])]
    box.patch('doc', doc.id, { only: picked, less: undefined })
    return
  }
  box.patch('doc', doc.id, { only: undefined, pen: undefined, less: undefined })
}
const here = (box: Box) => box.all('person').filter((one) => !one.left)
/** Those the page above lets in: nobody else can be asked in here. */
export function ways(box: Box, doc: Doc): Doc[] { const out: Doc[] = [], been = new Set([doc.id]); for (let at = box.one('doc', doc.parent); at && !been.has(at.id); at = box.one('doc', at.parent)) { been.add(at.id); if (at.only || at.pen || at.less) out.push(at) } return out }
const cap = (one: Person, level: Level): Level => (level === 'write' && one.access === 'guest' ? 'read' : level)
const on = (doc: Doc, one: Person): Level => ((doc.only && !isNamed(doc.only, one.id, one)) || lessFor(doc.less, one.id, one) === 'none' ? 'none' : cap(one, !(one.access === 'owner' && !one.agent) && ((doc.pen && !isNamed(doc.pen, one.id, one)) || lessFor(doc.less, one.id, one) === 'read') ? 'read' : 'write'))
const LESS: Level[] = ['none', 'read', 'write']
/** The least of what the page and all it stands in give them. */
export const levelOf = (box: Box, doc: Doc, one: Person): Level => (sharedOnly(box, one) && !sharedWith((of, id) => box.one(of, id), one, doc) ? 'none' : LESS[Math.min(...[doc, ...ways(box, doc)].map((each) => LESS.indexOf(on(each, one))))]!)
/** What a role gives whoever has it, on the page itself. */
export const levelFor = (doc: Doc, role: string): Level => ((doc.only && !doc.only.includes(roleIn(role))) || doc.less?.[roleIn(role)] === 'none' ? 'none' : (doc.pen && !doc.pen.includes(roleIn(role))) || doc.less?.[roleIn(role)] === 'read' ? 'read' : 'write')
export const everyone = (doc: Doc): Level => (doc.only ? 'none' : doc.pen ? 'read' : 'write')
/** Everybody who may come near it, those who write first. */
export const invited = (box: Box, doc: Doc) => here(box).map((one) => ({ one, level: levelOf(box, doc, one) })).filter(({ level }) => level !== 'none').sort((a, z) => LESS.indexOf(z.level) - LESS.indexOf(a.level))
/** Nobody can lock themselves out, so a page always has somebody. */
export function setLevel(box: Box, doc: Doc, who: 'all' | string, level: Level) {
  const people = here(box), me = box.me, clean = (one: Doc['less']) => (one && Object.keys(one).length ? one : undefined)
  const set = (only: string[] | undefined, pen: string[] | undefined, less: Doc['less']) => box.patch('doc', doc.id, { only: only && [...new Set([me, ...only])], pen: pen && [...new Set([me, ...pen])], less: clean(less) })
  if (who === 'all') return level === 'write' ? set(undefined, undefined, undefined) : level === 'read' ? set(undefined, doc.pen ?? [], undefined) : set(doc.only ?? doc.pen ?? [], doc.pen, undefined)
  if (who === me) return
  // A guest, or somebody whose role shows only what is shared with them: they are named on it, and nobody else loses it.
  const them = people.find((one) => one.id === who), held = !doc.only && sharedOnly(box, them), others = (doc.with ?? []).filter((id) => id !== who)
  if (held) box.patch('doc', doc.id, { with: level === 'none' ? (others.length ? others : undefined) : [...others, who] })
  if (held && (them?.access === 'guest' || level === 'none' || (level === 'write') === (!doc.pen || doc.pen.includes(who)))) return
  const { [who]: _was, ...rest } = doc.less ?? {}, drop = (list: string[]) => list.filter((id) => id !== who)
  // Somebody who is in by a role and is to be out: the others who have it stay, by name.
  const role = who.startsWith('@') ? [] : people.find((one) => one.id === who)?.roles ?? [], named = (list: string[]) => drop(role.some((id) => list.includes(roleIn(id))) ? list.flatMap((id) => (role.some((each) => id === roleIn(each)) ? people.filter((one) => one.roles?.includes(id.slice(1))).map((one) => one.id) : [id])) : list)
  if (level === 'none') return doc.only ? set(named(doc.only), doc.pen && named(doc.pen), rest) : set(undefined, doc.pen && named(doc.pen), { ...rest, [who]: 'none' })
  if (level === 'read') return doc.pen ? set(doc.only && [...doc.only, who], named(doc.pen), rest) : set(doc.only && [...doc.only, who], undefined, { ...rest, [who]: 'read' })
  set(doc.only && [...doc.only, who], doc.pen && [...doc.pen, who], rest)
}
