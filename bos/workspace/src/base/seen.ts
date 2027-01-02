// origin: siso build. Who sees a thing that is only for some. A page says so itself or stands inside one that does; what is said on it
// and the rounds of a list go with it. The box asks here, so every list, search and link does too; a server asks before it sends.
import { readsGuard, seesIncident } from './guard-access.ts'
import type { Alarm, Amend, Card, Change, Checklist, Day, Digest, Doc, Goal, Guard, Incident, Kept, Kind, Kinds, Message, Past, Person, Question, Remark, Round, Table } from './model.ts'

type One = <K extends Kind>(of: K, id: string | null | undefined) => Kinds[K] | undefined
/** Whether a page or any ancestor in its parent chain carries "không cho AI đọc" (`noAi`). */
export function noAiInChain(one: One, doc: Doc | undefined): boolean {
  const been = new Set<string>()
  for (let at: Doc | undefined = doc; at && !been.has(at.id); at = one('doc', at.parent)) {
    if (at.noAi) return true
    been.add(at.id)
  }
  return false
}
/** Whether a message attachment (`carries`) points to a `noAi` doc or a file attached to one. */
export function carriesNoAi(one: One, carries: Message['carries'] | undefined): boolean {
  if (!carries) return false
  if (carries.of === 'doc') return noAiInChain(one, one('doc', carries.id))
  if (carries.of === 'file') {
    const ref = one('file', carries.id)?.of
    return !!ref?.startsWith('doc/') && noAiInChain(one, one('doc', ref.slice(4)))
  }
  return false
}
/** Whether a recorded change touches a `noAi` page, any child page under one, or its history/proposals/comments/files/messages. */
export function changeTouchesNoAi(one: One, change: Change): boolean {
  if (change.of === 'doc') {
    const cur = one('doc', change.item), was = change.was as Doc | null, now = change.now as Doc | null
    return noAiInChain(one, cur) || Boolean(was?.noAi) || Boolean(now?.noAi) || noAiInChain(one, was ?? undefined) || noAiInChain(one, now ?? undefined)
  }
  if (change.of === 'past') return noAiInChain(one, one('doc', ((change.was ?? change.now) as Past | null)?.doc))
  if (change.of === 'amend') return noAiInChain(one, one('doc', ((change.was ?? change.now) as Amend | null)?.doc))
  if (change.of === 'remark') {
    const on = ((change.was ?? change.now) as Remark | null)?.on
    return on?.of === 'doc' && noAiInChain(one, one('doc', on.id))
  }
  if (change.of === 'file') {
    const ref = ((change.was ?? change.now) as Kept | null)?.of
    return !!ref?.startsWith('doc/') && noAiInChain(one, one('doc', ref.slice(4)))
  }
  if (change.of === 'message') {
    return carriesNoAi(one, ((change.was ?? change.now) as Message | null)?.carries)
  }
  return false
}
/** A role stands in a list of people as `@` and its id: whoever has it is meant, today and later. */
export const roleIn = (id: string) => `@${id}`
export const isNamed = (some: string[], me: string, person: Pick<Person, 'roles'> | undefined) => some.includes(me) || !!person?.roles?.some((role) => some.includes(roleIn(role)))
export const lessFor = (less: Record<string, 'read' | 'none'> | undefined, id: string, person: Pick<Person, 'roles'> | undefined): 'read' | 'none' | undefined => {
  if (!less) return undefined
  const got = [less[id], ...(person?.roles?.map((role) => less[roleIn(role)]) ?? [])]
  return got.includes('none') ? 'none' : got.includes('read') ? 'read' : undefined
}
/** The people a page is for, itself or through a page it stands in. Nothing: everybody who works here. A guest reads what somebody shared with them. */
function docFor(one: One, doc: Doc, me: string): boolean {
  const been = new Set<string>(), who = one('person', me)
  if (who?.access === 'guest' && !sharedWith(one, who, doc)) return false
  for (let at: Doc | undefined = doc; at && !been.has(at.id); at = one('doc', at.parent)) { if ((at.only && !isNamed(at.only, me, who)) || lessFor(at.less, me, who) === 'none') return false; been.add(at.id) }
  return true
}
/** May they write in it? Whoever is named on it and on every page it stands in. An owner may, so a page never outlives all its writers. */
export function pennedBy(one: One, me: Person | undefined, doc: Doc): boolean {
  if (!me || me.access === 'guest' || !docFor(one, doc, me.id)) return false
  if (me.access === 'owner' && !me.agent) return true
  const been = new Set<string>()
  for (let at: Doc | undefined = doc; at && !been.has(at.id); at = one('doc', at.parent)) { if ((at.pen && !isNamed(at.pen, me.id, me)) || lessFor(at.less, me.id, me)) return false; been.add(at.id) }
  return true
}
/** Was it shared with them, and not only open to everybody? By name or by a role, on the page or on one it stands in; or everybody, or their team, is
 *  asked to read it, which leaves a guest out. What somebody wrote or keeps is theirs. For a guest, and for whoever has a role that shows no
 *  other pages (`roles/rights.ts`). */
export function sharedWith(one: One, who: Person, doc: Doc): boolean {
  const been = new Set<string>(), works = who.access !== 'guest'
  for (let at: Doc | undefined = doc; at && !been.has(at.id); at = one('doc', at.parent)) { if (at.by === who.id || at.keeper === who.id || (works && (at.must || (at.way !== undefined && (!at.way || at.way === who.team)))) || [at.only, at.pen, at.with].some((some) => some && isNamed(some, who.id, who))) return true; been.add(at.id) }
  return false
}
/** A table with amounts in it. */
export const isMoney = (table: Table) => table.fields.some((one) => one.type === 'money' || (one.type === 'sum' && !!one.currency) || (one.type === 'live' && (one.live ?? 'hours') !== 'hours'))
/** A card, goal or alarm about the house's money is for owners, for an agent that may work with it, and for whoever made it (they see their
 *  own bills in it). One about a table is for those who see the table. For anybody else neither its figure nor its name is there. */
export function numberFor(one: One, me: string, { ask, by }: { ask: Question; by: string }): boolean {
  const who = one('person', me)
  if (!who) return true
  if (who.access === 'guest') return false
  const table = ask.of === 'table' ? one('table', ask.table) : undefined
  const moneyish = ask.of === 'money' || ask.of === 'payments'
  const salesish = ask.of === 'orders' || ask.of === 'lines' || ask.of === 'buyers'
  if (who.agent) {
    if (ask.of === 'customers' && who.may?.customers === 'never') return false
    if ((moneyish || salesish || (table && isMoney(table))) && who.may?.money === 'never') return false
  }
  const list = ask.of === 'checks' ? one('list', ask.table) : undefined
  if (list?.only && !list.only.includes(me)) return false
  return !moneyish || by === me || !!who.agent || who.access === 'owner'
}
export function seenBy<K extends Kind>(one: One, me: string, of: K, item: Kinds[K]): boolean {
  if (of === 'doc') return docFor(one, item as Doc, me)
  if (of === 'card') { const { goal } = item as Card, aim = one('goal', goal); return numberFor(one, me, item as Card) && (!aim || numberFor(one, me, aim)) }
  if (of === 'goal') return numberFor(one, me, item as Goal)
  if (of === 'alarm') return numberFor(one, me, item as Alarm)
  if (of === 'digest') {
    const who = one('person', me), d = item as Digest
    if (!who) return true
    if (who.access === 'guest') return false
    if (d.card) { const card = one('card', d.card); if (card && !numberFor(one, me, card)) return false }
    return who.access === 'owner' || d.by === me || d.to.includes(me)
  }
  if (of === 'remark' && (item as Remark).health !== undefined) {
    const { on } = item as Remark, who = one('person', me), row = on.of === 'row' && one('row', on.id)
    return !!who && !who.left && !who.talent && who.access !== 'guest' && !!row && !row.erased && row.table === 'projects'
  }
  if (of === 'remark') { const on = (item as Remark).on, doc = on.of === 'doc' ? one('doc', on.id) : undefined; return !doc || docFor(one, doc, me) }
  if (of === 'amend') { const { by, state } = item as Amend, doc = one('doc', (item as Amend).doc); return by === me || (state !== 'draft' && !!doc && docFor(one, doc, me)) }
  if (of === 'past') { const doc = one('doc', (item as Past).doc); return !!doc && docFor(one, doc, me) }
  if (of === 'list') { const { only } = item as Checklist; return !only || only.includes(me) }
  if (of === 'round') { const only = one('list', (item as Round).list)?.only; return !only || only.includes(me) }
  // What must not leave the house is not even known of in here: only theirs, and to the one who keeps it (`care/`).
  if (of === 'guard') return readsGuard({ one }, one('person', me), item as Guard)
  if (of === 'incident') return seesIncident({ one }, one('person', me), item as Incident)
  return true
}
/** The kinds that can be for some only: the others are never asked about. */
export const PRIVATE = new Set<Kind>(['doc', 'past', 'amend', 'remark', 'list', 'round', 'card', 'goal', 'digest', 'alarm', 'guard', 'incident'])
/** An event somebody may read. A private one is, to everybody else, only an hour that is taken. */
export const openDay = (one: Pick<Day, 'private' | 'by' | 'people'>, me: string) => !one.private || one.by === me || one.people.includes(me)
