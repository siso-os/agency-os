// origin: siso build. Who sees what, and who may change what. Nothing else on the server decides that: what is sent, what is followed
// and what is written all ask here. Pure, so every rule can be tried alone; a new kind of thing does not compile until it is in both lists.
import { available, type Picked } from '../mine/plan.ts'
import { dayIn } from '../base/clock.ts'
import { wouldLoop } from '@siso-blocks/bos'
import { unseal } from '../prices/batch.ts'
import type { Box } from '../base/box.ts'
import type { GatheredKind } from '../base/gather.ts'
import type { Why } from '../base/kind.ts'
export type { Why } from '../base/kind.ts'
import type { SeesCtx, SeesFn } from '../base/server-kind.ts'
import { onto, same } from '../base/merge.ts'
import { heldLook } from '../settings/style.ts'
import { KINDS } from '../base/model.ts'
import type { Bill, Change, Deed, House, Kind, Kinds, Letter, Person, Room, Row, Snag, Stay, Table, Turn, Week } from '../base/model.ts'
import { carriesNoAi, changeTouchesNoAi, isMoney, seenBy } from '../base/seen.ts'
export { isMoney } from '../base/seen.ts'
import { isWageBill } from '../money/index.ts'
import { mayAnswer, mayAnswerJob, ownersPrice } from '../hands/answer.ts'
import { paced } from '../agents/purse.ts'
import { mayReplace } from '../ai-billing/api.ts'
import { forPeople } from '../hands/goods.ts'
import { isOwnAiDeputy } from '../hands/own-ai-policy.ts'
import { REACHES, leashOf, opensUp } from '../hands/may.ts'
import { KEY } from '../doors/keys.ts'
import { MOST, sealOf } from '../print/letters.ts'
import { canonical } from '../print/sheet.ts'
import { isAbove, isDeputyOrOwner, isOwner, lineOf, manages } from '../base/line.ts'
import { wrongStay } from '../people/stay-may.ts'
import { stayFor } from '../people/stay.ts'
import { mayRival } from '../roles/api.ts'
import { allows, blind, costless, cut, holds, limitsOf, makesOwn, mayGive as mayGiveRoles, mentioned, hiddenWords, raises, seesCell, shutTo, sound, stopped, turns } from '../roles/rights.ts'
import { validLayout } from '../desk/layout.ts'
import { validChoices } from '../yours/choices.ts'
import { exceptionStop, exceptions, principals } from '../roles/exceptions.ts'
import { assignee } from '../roles/assignment.ts'
import { closedTo } from '../roles/pages.ts'
import { no } from '../roles/refused.ts'
import { kept, saysMore, stays, without, type Eyes } from '../roles/hides.ts'
import { openFrom, ownLine, runBalance, wrongRun } from '../pay/run.ts'
import { overLeftSays, seenChangedSays } from '../pay/seen.ts'
import { goodRate } from '../pay/abroad.ts'
import { isDay } from '../fields/comes.ts'
import { visibleWeek, weekBalance, wrongWeek } from '../pay/week.ts'
import { seesCosts } from '../profit/earned.ts'
import { isGone, left, maySayTo, missingApprover } from '../yes/gate.ts'
import { cutHushed, hushed, isHushed, putBack, turnsHush } from '../trade/hush.ts'
import { takenIn } from '../proof/numbers.ts'
import { pictures, picturedKinds } from './pictured.ts'
import { faultOf, routeOf } from '../snags/fault.ts'
import { deliverRefuses } from '../deliver/fleet-no.ts'
import { siteCheckRefuses } from '../after/site-check.ts'
import { wrongRoute } from '../came/route.ts'
import { wrongCopy, wrongPitch } from '../marketing/may.ts'
import { validJoin, validNames } from '../goods-way/join-guard.ts'
import { heldBack, validSpecs, validFactEdit, validReport } from '../goods/ready.ts'
import { validateMake } from '../making/recipe.ts'
import { gatheredPlainly, gatheredSees, gatheredSeesOther, gatheredSigned, gatheredTurnsSight, gatheredWrites } from '../server-kinds.ts'
import { keeps, mayUse, siteOf, trailFor, wrongWho } from '../logins/logins.ts'
import { heldFile, seesOn, wrongHatch } from '../hatch/hatch.ts'
import { forTalent, isTalent, talentSees, talentWrites, ticked } from '../talent/who.ts'
import { openNetOf } from '../talent/shares.ts'
import { blurs, veiled } from '../quests/quests.ts'
import { decideTenantWall, type TenantWallBoundary, type WallDecision, type WallOp } from './pg-store/tenant.ts'

/** Enough of a workspace to judge by, optionally bound to a fail-closed tenant isolation wall. */
export type Here = Pick<Box, 'one' | 'all'> & { readonly tenantWall?: TenantWallBoundary }
export interface Edit { of: Kind; was: Kinds[Kind] | null; now: Kinds[Kind] | null; /** It puts back, unchanged, what this same person took away. */ back?: boolean; /** The app of theirs that does it (`server/apps.ts`). Only the server says so. */ app?: string }

const hasOwn = (value: unknown, key: string): boolean => typeof value === 'object' && value !== null && key in value
const taggedTenant = (value: unknown): { readonly tagged: boolean; readonly value: unknown } =>
  hasOwn(value, 'tenantId') && (value as { tenantId?: unknown }).tenantId !== undefined
    ? { tagged: true, value: (value as { tenantId?: unknown }).tenantId }
    : { tagged: false, value: undefined }

function tenantDecision(here: Here, me: Person | undefined, op: WallOp, ...items: readonly (unknown | null | undefined)[]): WallDecision {
  const wall = here.tenantWall
  const meTag = taggedTenant(me)
  const itemTags = items.map(taggedTenant).filter((tag) => tag.tagged)
  if (!wall && !meTag.tagged && itemTags.length === 0) return 'ALLOW'
  if (wall && meTag.tagged && meTag.value !== wall.tokenTenant) return 'DENY_CROSS_TENANT'
  const tokenTenant = wall ? wall.tokenTenant : meTag.value
  const policy = {
    op,
    tenantZone: wall && 'tenantZone' in wall ? wall.tenantZone : 'OPEN',
    targetZone: wall && 'targetZone' in wall ? wall.targetZone : 'LOCAL_HOST',
    envTier: wall && 'envTier' in wall ? wall.envTier : 'DEV',
    dataClass: wall && 'dataClass' in wall ? wall.dataClass : 'TENANT',
    hasSecret: wall && 'hasSecret' in wall ? wall.hasSecret : false,
  }
  const targets: unknown[] = []
  if (wall) targets.push(wall.tenant)
  for (const tag of itemTags) targets.push(tag.value)
  if (targets.length === 0) targets.push(meTag.value)
  for (const recordTenant of targets) {
    const decision = decideTenantWall({ ...policy, tokenTenant, tenant: recordTenant })
    if (decision !== 'ALLOW') return decision
  }
  return 'ALLOW'
}

/** Bind a fail-closed Rattle LUT tenant isolation wall to a workspace view. */
export function withTenantWall(here: Here, tenantWall: TenantWallBoundary): Here {
  return { one: here.one.bind(here), all: here.all.bind(here), tenantWall }
}

/** Inspect the exact fail-closed tenant wall decision for a sight read or write boundary. */
export function tenantWallDecision(here: Here, who: string, op: WallOp, ...items: readonly (unknown | null | undefined)[]): WallDecision {
  return tenantDecision(here, here.one('person', who), op, ...items)
}

const isGuest = (one: Person) => one.access === 'guest'
const inRoom = (me: Person, room: Room | undefined) => !!room && (room.people.includes(me.id) || (room.kind === 'room' && !room.closed && !isGuest(me)))
const inside = (me: Person) => !isGuest(me)
const customers = (me: Person) => inside(me) && (!me.agent || leashOf(me, 'customers') !== 'never')
const tills = (me: Person) => inside(me) && (!me.agent || leashOf(me, 'money') !== 'never')
/** The bank of the business: for its owners, and for an agent that works for one and may at least ask to do something with money. A role that
 *  shows every bill shows it too (`raises`). */
function books(here: Here, me: Person) {
  if (!me.agent) return isOwner(me)
  const chain = principals(here, me), last = chain.at(-1)!
  if (last.agent && last.boss) return false
  return chain.every(p => p.agent ? leashOf(p, 'money') !== 'never' : isOwner(p) || raises(limitsOf(here, p), p, 'entry'))
}
/** Whoever is given the cash book is given what it is made of, the tills too: to read, for each till is written by whoever has it. */
const keepsBook = (here: Here, me: Person) => books(here, me) || raises(limitsOf(here, me), me, 'entry')
/** They see the row it is about; one that is gone hides nothing any more. */
const ofRow = (here: Here, me: Person, id: string) => { const row = here.one('row', id); return !row || sees(here, me.id, 'row', row) }
const at = (here: Here) => <K extends Kind>(of: K, id: string | null | undefined) => here.one(of, id)
/** Theirs, or of somebody under them. An owner is above everybody. */
const over = (here: Here, me: Person, who: string) => who === me.id || isOwner(me) || isAbove(here, me.id, who)

/** Whom a guest knows: those they talk with, and whoever wrote, keeps or said something about a page that was shared with them. */
function metBy(here: Here, me: Person): Set<string> {
  const pages = new Set(here.all('doc').flatMap((one) => (sees(here, me.id, 'doc', one) ? [one] : [])))
  const said = here.all('remark').filter((one) => one.on.of === 'doc' && [...pages].some((page) => page.id === one.on.id))
  return new Set([...here.all('room').flatMap((one) => (inRoom(me, one) ? one.people : [])), ...[...pages].flatMap((one) => [one.by, ...(one.keeper ? [one.keeper] : [])]), ...said.map((one) => one.by)])
}
/** All a guest may be shown, and each only as far as its own rule below goes. A kind that is not named here is not theirs, whatever its module says. */
const GUEST_SEES = new Set<Kind>(['house', 'person', 'doc', 'remark', 'room', 'message', 'notice', 'snag', 'role', 'login', 'file', 'feed'])
/** What a guest is told of the house (how it is called and looks, what is on) and of somebody else: their card. Every other part stays in. */
const GUEST_HOUSE = ['id', 'name', 'mark', 'logo', 'line', 'look', 'second', 'mode', 'currency', 'zone', 'lang', 'ground', 'groundChosen', 'frame', 'letters', 'icons', 'corners', 'spacing', 'sheet', 'glow', 'side', 'faces', 'iconsMove', 'sounds', 'keeps', 'icon', 'places', 'front', 'trial', 'me']
const GUEST_PERSON = ['id', 'name', 'called', 'role', 'team', 'email', 'access', 'photo', 'cover', 'about', 'zone', 'phone', 'presence', 'agent', 'icon', 'left']
function forGuest<T>(who: string, of: Kind, item: Kinds[Kind], some: T): T {
  const keep = of === 'house' ? GUEST_HOUSE : of === 'person' && item.id !== who ? GUEST_PERSON : undefined
  return keep && some && typeof some === 'object' ? Object.fromEntries(Object.entries(some).filter(([key]) => keep.includes(key))) as T : some
}
type ModuleSight = keyof ReturnType<typeof gatheredSees>
type BaseKind = Exclude<Kind, ModuleSight>
const seesCtx = (here: Here): SeesCtx => ({ here, inside, tills, customers, books, over, ofRow, paysFor, isOwner, isAbove, sees, seenBy: (h, who, of, item) => seenBy(at(h), who, of, item), inRoom, seesOther: gatheredSeesOther })
const BASE_SEES: { [K in BaseKind]: (me: Person, item: Kinds[K], here: Here) => boolean } = {
  house: () => true, person: (me, one, here) => inside(me) || one.id === me.id || metBy(here, me).has(one.id),
  table: inside, row: inside,
  remark: (me, one, here) => { if (inside(me) && one.on.of === 'row') return true; const on = here.one(one.on.of, one.on.id); return !!on && sees(here, me.id, one.on.of, on) },
  room: (me, one) => inRoom(me, one),
  message: (me, one, here) => inRoom(me, here.one('room', one.room)) && !(me.agent && carriesNoAi(at(here), one.carries)),
  job: inside,
  notice: (me, one) => one.to === me.id,
  later: (me, one) => one.by === me.id,
  // What went wrong may say what is in a page: it is for whoever said it and for the owners.
  snag: (me, one) => one.by === me.id || isOwner(me),
  // What an agent did is for whoever answers for it, and for anybody who sees all that it changed.
  deed: (me, one, here) => !(me.agent && one.changes.some((ch) => changeTouchesNoAi(at(here), ch))) && (one.settingsRequest ? isOwner(me) || one.by === me.id : one.by === me.id || mayAnswer(here, me.id, one) || (inside(me) && !me.agent && one.changes.every(({ of, was, now }) => sees(here, me.id, of, (now ?? was) as never)))),
  // Coming and going is between somebody, those above them and the owners. Whoever only asks to come in is for the owners to answer.
  stay: (me, one, here) => !me.agent && (one.asks ? isOwner(me) : inside(me) && over(here, me, one.id)),
  gate: inside,
  // What was sent stands word for word as the page or the invoice it is of: for whoever sees all of that. It holds an address that opens it.
  letter: (me, one, here) => { if (!inside(me)) return false; const on = here.one(one.on.of, one.on.id); return on ? sees(here, me.id, one.on.of, on) && same(asSeen(here, me.id, one.on.of, on), on) : one.by === me.id || isOwner(me) },
  // Whoever may use it, whoever keeps it and the owners; never an agent. The password is in none of it.
  login: (me, one, here) => mayUse(here, one, me),
  // Whoever sees the customer, the order or the case the files are for.
  hatch: (me, one, here) => inside(me) && seesOn(here, one, (of, item) => sees(here, me.id, of, item)),
  // What a role shows is said to whoever has it, and to those who give it.
  role: (me, one, here) => isOwner(me) || holds(here, me, one.id) || (inside(me) && limitsOf(here, me).some(({ roles }) => roles.some((role) => role.gives))),
  // A link of ours names nobody.
  route: inside,
  department: inside,
}
const PLAINLY = gatheredPlainly()
const SEES: { [K in Kind]: (me: Person, item: Kinds[K], here: Here) => boolean } = {
  ...BASE_SEES,
  ...(Object.fromEntries(
    Object.entries(gatheredSees()).map(([key, fn]) => [key, (me: Person, item: unknown, here: Here) => (fn as SeesFn<unknown>)(me, item, seesCtx(here))]),
  ) as { [K in ModuleSight]: (me: Person, item: Kinds[K], here: Here) => boolean }),
}
/** The owner it was made for, else any other. */
export const ownerOf = (here: Here): Person | undefined => { const own = here.all('person').filter(isOwner), me = here.one('house', 'house')?.me; return own.find((one) => one.id === me) ?? own[0] }
const COSTLY = new Set<Kind>(['journal', 'asset', 'handed', 'plan'])
export function sees<K extends Kind>(here: Here, who: string, of: K, item: Kinds[K]): boolean {
  if (of === 'row' && (item as Row).erased) return false
  const me = here.one('person', who)
  if (tenantDecision(here, me, 'READ', item) !== 'ALLOW') return false
  const limits = limitsOf(here, me)
  if (of === 'notice') {
    const note = item as Kinds['notice']
    if (note.to !== who || (('supplierTerms' in note || note.id.startsWith('sale-audit-')) && !isOwner(me))) return false
    // What somebody may see changes after a notice came: another job, another role. So its words are theirs for as long as the thing itself is, whatever it is.
    const on = note.on, about = on && (KINDS as string[]).includes(on.of) ? on.of as Kind : undefined
    if (on && about) {
      const it = here.one(about, on.id)
      if (it ? !sees(here, who, about, it as never) : about === 'order' || shutTo(limits, about)) return false
    }
  }
  if (isTalent(me)) return !me.left && talentSees(here, me, of, item)
  if (me && isGuest(me) && !GUEST_SEES.has(of)) return false
  if (COSTLY.has(of) && !seesCosts(here, who)) return false
  if (of === 'bill' && isWageBill(here, item as Kinds['bill']) && !paysFor(here, me)) return false
  return !!me && !me.left && (SEES[of](me, item, here) || raises(limits, me, of) || (of === 'drawer' && keepsBook(here, me))) && (limits.length ? allows(here, limits, of, item, seenBy_(here, who)) : !(costless(limits) && of === 'file' && here.all('invoice').some((one) => one.file === item.id) && (item as Kinds['file']).by !== who)) && !isHushed(here, me, of, item)
}
const seenBy_ = (here: Here, who: string) => (of: Kind, item: Kinds[Kind]) => sees(here, who, of, item as never)
export function visibleName(here: Here, who: string, id: string) {
  const person = here.one('person', id)
  return person && sees(here, who, 'person', person) ? asSeen(here, who, 'person', person).name : undefined
}
function readsProjectSpend(here: Here, me: Person | undefined, id: string) {
  const row = here.one('row', id), fields = here.one('table', 'projects')?.fields
  return !!me && !isGuest(me) && !me.talent && !me.agent && !!row && row.table === 'projects'
    && ['spent', 'budget'].every(key => fields?.some(f => f.id === key) && seesCell(here, limitsOf(here, me), row.table, key, row))
}
/** Keep the conversation intact when an old summary outlives access to one of its projects.
 * A bell preview, saved reminder or quoted reply may hold a copy of its words. */
function weekFor<T>(here: Here, me: Person | undefined, of: Kind, item: Kinds[Kind], some: T): T {
  const on = of === 'notice' ? (item as Kinds['notice']).on : undefined
  const linked = of === 'later' ? (item as Kinds['later']).of : on?.of === 'room' ? on.at : undefined
  const message = of === 'message' ? item as Kinds['message'] : linked ? here.one('message', linked) : undefined
  if (!message || !some || typeof some !== 'object') return some
  const quote = !message.projectWeek && message.under, source = quote ? here.one('message', quote) : message, ids = source?.projectWeek
  if (ids === undefined || (me && !isGuest(me) && !me.talent && !me.agent && Array.isArray(ids) && ids.length && ids.every(id => {
    const row = here.one('row', id)
    return !!row && row.table === 'projects' && sees(here, me.id, 'row', row)
      && (source?.projectSpend === undefined || (Array.isArray(source.projectSpend) && (!source.projectSpend.includes(id) || readsProjectSpend(here, me, id))))
  }))) return some
  const line = here.one('house', 'house')?.lang === 'vi' ? 'Dự án tuần này, dành cho nhóm' : 'This week’s projects, for the team'
  const { words, projectWeek: _ids, projectSpend: _costs, carries: _link, as: _name, ...rest } = some as Partial<Kinds['message']>
  if (quote) return typeof words === 'string' && /^> ?/m.test(words) ? { ...rest, words: words.replace(/(?:^>[^\n]*(?:\n|$))+/gm, '> ' + line + '\n').trimEnd() } as T : some
  return { ...rest, ...('words' in some ? { words: line } : {}) } as T
}
/** An item as this person gets it: the house is the same for all but for who is looking, and days off say why only to whom that concerns,
 *  and a private event is an hour somebody is busy. */
export const asSeen = <T extends Kinds[Kind]>(here: Here, who: string, of: Kind, item: T): T => (of === 'house' ? { ...(isTalent(here.one('person', who)) ? told : plainly)(here, who, of, item, item), me: who } : told(here, who, of, item, item))
/** The same for a part of it (`some`): what changed. What their roles hide is cut out here, whichever way it goes to them. */
export function told<T>(here: Here, who: string, of: Kind, item: Kinds[Kind], some: T): T {
  const me = here.one('person', who)
  // A room can be shared. Its read position belongs to this reader alone, also in partial edits.
  if (of === 'room' && some && typeof some === 'object' && 'read' in some) {
    const read = (some as Partial<Room>).read
    some = { ...some, read: read?.[who] === undefined ? {} : { [who]: read[who] } }
  }
  if (of === 'remark' && (some as Partial<Kinds['remark']>)?.projectFacts?.spent !== undefined && !readsProjectSpend(here, me, (item as Kinds['remark']).on.id)) {
    const { spent: _spent, ...facts } = (some as Kinds['remark']).projectFacts!
    some = { ...some, projectFacts: facts }
  }
  if (of === 'message' || of === 'notice' || of === 'later') some = weekFor(here, me, of, item, some)
  if (of === 'person' && !isOwner(me) && some && typeof some === 'object') {
    const { exception: _access, ...rest } = some as Partial<Person>
    const access = exceptions(here.all('person'))
    // What is kept from them they are told themselves: their own pages say "closed" then, and add up no zeros.
    const mine = item.id === who && me ? principals(here, me).flatMap(p => access.get(p.id) ?? []) : [], kept = Object.fromEntries((['deny', 'rights', 'screens'] as const).flatMap((key) => { const all = [...new Set(mine.flatMap((one) => one[key] ?? []))]; return all.length ? [[key, all]] : [] }))
    some = (Object.keys(kept).length ? { ...rest, exception: kept } : rest) as T
  }
  if (of === 'person' && item.id !== who && some && typeof some === 'object') {
    const { personal: _private, dayPlan: _plan, sort: _order, ...rest } = some as Partial<Person>
    some = rest as T
    // An owner may keep the numbers of the people here to themselves. An agent knows as much as whoever it works for.
    if (here.one('house', 'house')?.contactsFor === 'owner' && !(item as Person).agent && !(me && principals(here, me).some((one) => one.id === item.id || isOwner(one)))) {
      const { phone: _phone, ...open } = some as Partial<Person>
      some = { ...open, ...('email' in open ? { email: '' } : {}) } as T
    }
  }
  if (of === 'person' && item.id === who && (some as Partial<Person>)?.dayPlan) {
    const dayPlan = (some as Partial<Person>).dayPlan!.filter(pick => visiblePick(here, who, pick))
    some = { ...some, dayPlan }
  }
  if (isTalent(me)) return forTalent(here, me, of, item, some as Partial<Kinds[Kind]>) as T
  const limits = limitsOf(here, me), part = plainly(here, who, of, item, some, me), left = unnamed(here, who, of, item, limits.length || costless(limits) ? cut(here, limits, of, item, part, seenBy_(here, who)) : part)
  if (!me || (!limits.length && !isGuest(me) && !hushed(here, me))) return left
  const eyes = eyesOf(here, me), shown = without(of, item, left, eyes, tableOf(here), of === 'past' ? here.one('doc', (item as Kinds['past']).doc)?.took : undefined)
  // What an agent did holds the things themselves.
  if (of !== 'deed' || !(shown as Partial<Deed>).changes) return isGuest(me) ? forGuest(who, of, item, shown) : shown
  const had = (shown as Deed).changes, changes = had.map((one) => { const it = here.one(one.of, one.item) ?? one.now ?? one.was, side = (each: Change['now']) => each && it && without(one.of, it as Kinds[Kind], each, eyes, tableOf(here)); return { ...one, was: side(one.was), now: side(one.now) } })
  if (changes.every((one, n) => same(one, had[n]))) return shown
  const { why: _why, called: _called, ...rest } = shown as Deed
  return { ...rest, told: '', changes } as T
}
/** How something was called when it was shown in a talk is for those who see all of it: of a private event others know only the hour. */
function unnamed<T>(here: Here, who: string, of: Kind, item: Kinds[Kind], some: T): T {
  const on = of === 'message' && 'as' in (some as object) ? (item as Kinds['message']).carries : undefined
  if (!on) return some
  const there = here.one(on.of, on.id.split('~')[0]!), me = here.one('person', who)
  // Gone, nobody can say whom it was for: a row was for everybody who works here and has no role.
  if (there ? sees(here, who, on.of, there as never) && same(asSeen(here, who, on.of, there), there) : on.of === 'row' && !!me && inside(me) && !limitsOf(here, me).length) return some
  const { as: _as, ...rest } = some as Partial<Kinds['message']>
  return rest as T
}
/** Who is said to have made an edit: nobody, where the thing itself keeps the name from them. */
export const saidBy = (here: Here, who: string, of: Kind, item: Kinds[Kind], by: string): string => { const me = here.one('person', who); return of === 'questdone' && me && blurs(here, me, (item as Kinds['questdone']).who) && by === (item as Kinds['questdone']).who ? veiled(here, by) : by }
const tableOf = (here: Here) => (row: string) => here.one('row', row)?.table
/** What somebody sees of the places words came from. A row that is gone is judged by its table. */
const eyesOf = (here: Here, me: Person): Eyes => ({
  words: hiddenWords(here),
  cell: (table, id, field) => { const on = here.one('table', table), row = here.one('row', id); return !!on && sees(here, me.id, 'table', on) && on.fields.some((one) => one.id === field) && (!row || sees(here, me.id, 'row', row)) && seesCell(here, limitsOf(here, me), table, field, row) },
  thing: (of, id) => { const there = here.one(of, id); return !!there && sees(here, me.id, of, there as never) },
})
const paysFor = (here: Here, me: Person | undefined) => isOwner(me) || (!!me && raises(limitsOf(here, me), me, 'payrun'))
function plainly<T>(here: Here, who: string, of: Kind, item: Kinds[Kind], some: T, me = here.one('person', who)): T {
  if (of === 'house' && (!me || isGuest(me) || me.talent) && some && typeof some === 'object' && 'projectAsk' in some) {
    const { projectAsk: _schedule, ...shown } = some as Partial<House>
    some = shown as T
  }
  if (of === 'house' && !isOwner(me) && (some as Partial<House>).settings) {
    const { settings: _settings, ...shown } = some as Partial<House>
    some = shown as T
  }
  // Share the open drawer's identity so another counter can take a payment without exposing its cash report.
  if (of === 'drawer' && (item as Kinds['drawer']).by !== who && !(me && keepsBook(here, me))) {
    const { float: _float, moves: _moves, closed: _end, ...visible } = some as Partial<Kinds['drawer']>
    return { ...visible, ...(_float === undefined ? {} : { float: 0 }), ...(_moves === undefined ? {} : { moves: [] }) } as T
  }
  // What there was in the tills and at the bank is for whoever may see the books.
  // Whoever is not an owner hears of a page for a few only whether they are one of them.
  if (of === 'house' && !(me && isOwner(me)) && (some as Partial<House>).trial) { const all = (some as Partial<House>).trial!, closed = me ? closedTo({ all: ((kind: Kind) => here.all(kind)) as Here['all'], one: ((kind: Kind, id: string) => (kind === 'house' ? { trial: all } : here.one(kind, id))) as Here['one'] }, me) : new Set(Object.keys(all)); some = { ...some, trial: Object.fromEntries(Object.keys(all).map((id) => [id, closed.has(id) ? [] : [who]])) } }
  // Whoever has the address of the house may ask to come in: only an owner gives it out.
  if (of === 'house' && !(me && isOwner(me)) && (some as Partial<House>).joins?.open) { const { open: _open, ...joins } = (some as Partial<House>).joins!; some = { ...some, joins } }
  // What went to somebody they do not know of has left the shelf, and nobody says to whom; so with every other thing that is about more than them.
  some = cutHushed(here, me, of, some)
  if (of === 'accounts') {
    const one = here.one('login', (item as Kinds['accounts']).id)
    if (!one || !keeps(one, me)) {
      const { recent: _recent, request: _request, ...safe } = some as Partial<Kinds['accounts']>
      return safe as T
    }
  }
  if (of === 'login') { const { trail } = some as Partial<Kinds['login']>; return trail ? { ...some, trail: trailFor(item as Kinds['login'], me, trail) } : some }
  if (of === 'house' && !(me && isOwner(me)) && (some as Partial<House>).morning) { const { morning: _morning, ...left } = some as Partial<House>; some = left as typeof some }
  if (of === 'house' && !(me && isOwner(me)) && (some as Partial<House>).shopJobs) { const { shopJobs: _shopJobs, ...left } = some as Partial<House>; some = left as typeof some }
  // What AI costs and what an hour of ours is worth is for the owners.
  if (of === 'house' && !(me && isOwner(me)) && (some as Partial<House>).ai) { const { ai: _ai, ...left } = some as Partial<House>; some = left as typeof some }
  if (of === 'house' && !(me && isOwner(me)) && (some as Partial<House>).making) { const { making: _making, ...left } = some as Partial<House>; some = left as typeof some }
  const ownPlainly = PLAINLY[of as GatheredKind]
  if (ownPlainly) return (ownPlainly as (item: unknown, some: T, ctx: { here: Here; who: string; me: Person | undefined; paysFor: typeof paysFor }) => T)(item, some, { here, who, me, paysFor })
  if (of === 'stay') return stayFor(item as Stay, some as Partial<Stay>, who, paysFor(here, me)) as T
  if (of === 'house') { if (me && keepsBook(here, me)) return some; const { book: _book, safe: _safe, ledger: _ledger, cashPlan: _cashPlan, saleChecks: _saleChecks, ...left } = some as Partial<House>; return left as T }
  // A view of one's own is on nobody else's screen.
  if (of === 'table') { const { views } = some as Partial<Table>; return views?.some((one) => one.own && one.own !== who) ? { ...some, views: views.filter((one) => !one.own || one.own === who) } : some }
  if (of === 'deed' && !isOwner(me)) {
    const deed = item as Deed
    if (deed.settingsRequest || deed.changes.some(c => c.of === 'house' && ((c.was as House | null)?.settings || (c.now as House | null)?.settings))) {
      const { settingsRequest: _request, asked: _asked, why: _why, called: _called, changes, told, ...rest } = some as Partial<Deed>
      const digest = _asked && /^[0-9a-f]{64}$/.test(_asked) ? _asked : undefined
      return { ...rest, ...(digest ? { asked: digest } : {}), ...(changes ? { changes: [] } : {}), ...(told !== undefined ? { told: '' } : {}) } as T
    }
  }
  if (of === 'deed' && (some as Partial<Deed>).changes?.some(one => ['case','week','share','payrun','supply'].includes(one.of))) {
    // A deed can hold several kinds at once: each is hidden by its own rule, and one that touched a case says nothing in words.
    const { told: _text, called: _label, why: _why, ...rest } = some as Deed
    const secret = (some as Deed).changes.some(one => one.of === 'case')
    return { ...(secret ? { ...rest, told: '' } : some), changes: (some as Deed).changes.map(one => {
      const hide = (side: Change['now']) => !side ? side : one.of === 'case' ? null : one.of === 'week'
        ? visibleWeek(here, me, one.item.split(' ')[0]!, side as Partial<Week>) as Change['now']
        : one.of === 'payrun' || one.of === 'share' || one.of === 'supply' ? plainly(here,who,one.of,here.one(one.of,one.item) ?? side,side) : side
      return { ...one, was:hide(one.was), now:hide(one.now) }
    }) } as T
  }
  return some
}
/** What happened to a row, as far as this person may know it: only while they see the row itself, only fields it still has (one that
 *  was taken away may have held anything), and of linked rows and files only those they see. */
export function seenPast(here: Here, who: string, id: string, changes: Change[]): Change[] {
  const row = here.one('row', id), table = row && here.one('table', row.table)
  if (!row || !table || !sees(here, who, 'row', row)) return []
  const hidden = blind(here, limitsOf(here, here.one('person', who)), row.table, row), fields = new Map(table.fields.filter((one) => !hidden?.has(one.id)).map((one) => [one.id, one]))
  const part = (item: Change['now']): Change['now'] => {
    if (!item) return null
    const { values, bin, body } = item as Row, shown = Object.entries(values ?? {}).flatMap(([key, value]) => {
      const field = fields.get(key), of = field?.type === 'link' ? 'row' : field?.type === 'file' ? 'file' : null
      if (!field) return []
      return [[key, of && Array.isArray(value) ? value.filter((one: string) => { const there = here.one(of, one); return !!there && sees(here, who, of, there) }) : value]]
    })
    return { ...('bin' in item ? { bin } : {}), ...(body ? { body: [] } : {}), ...(values ? { values: Object.fromEntries(shown) } : {}) } as Change['now']
  }
  return changes.map((one) => ({ id: one.id, of: one.of, item: one.item, by: one.by, at: one.at, was: part(one.was), now: part(one.now) }))
}
/** Does this edit change what somebody sees of other things? Then all of it is sent to them anew. */
export function turnsSight(here: Here, who: string, { of, item, was, now }: { of: Kind; item: string; was: unknown; now: unknown }): boolean {
  if (turns(here, here.one('person', who), { of, item, was, now }) || turnsHush(here, here.one('person', who), { of, item, was, now })) return true
  if (of === 'login' && here.one('accounts', item)) return true
  const ownTurn = gatheredTurnsSight()[of as GatheredKind]
  if (ownTurn) return ownTurn({ here, who, item, was, now, isGuest, seenBy: (h, w, k, it) => seenBy(at(h), w, k, it), inRoom })
  // What a talent has follows their own few things: any of them changed, all of it is sent anew.
  if (isTalent(here.one('person', who)) && ['talent', 'booking', 'tstatement', 'row'].includes(of)) return true
  if (!was || !now) return false
  // The table shows names or it does not; whoever leaves it leaves it at once.
  if (of === 'house' && ((was as House).contactsFor === 'owner') !== ((now as House).contactsFor === 'owner')) return true
  if (of === 'house' && !!(was as House).game?.blur !== !!(now as House).game?.blur) return true
  if (of === 'house' && (!same((was as House).guard?.keeper, (now as House).guard?.keeper) || !same((was as House).guard?.leads, (now as House).guard?.leads))) return true
  if (of === 'house' && !!here.one('person', who)?.agent && !same((was as House).agentMay, (now as House).agentMay)) return true
  if (of === 'person' && !!(was as Person).plain !== !!(now as Person).plain) return true
  // Whoever has other people under them now sees other hours and bills.
  if (of === 'person' && (['boss', 'left', 'away'] as const).some((key) => !same((was as Person)[key], (now as Person)[key]))) return true
  if (of === 'person') return item === who && ((was as Person).access !== (now as Person).access || (was as Person).agent !== (now as Person).agent || !same((was as Person).may, (now as Person).may))
  if (of === 'room') { const a = (was as Room).people ?? [], z = (now as Room).people ?? []; return a.includes(who) !== z.includes(who) || (!!(was as Room).closed !== !!(now as Room).closed && !here.one('room', item)?.people.includes(who)) }
  if (of === 'table') { const me = here.one('person', who); return !!me && (isGuest(me) || !!me.agent) && !!(was as Table).fields && !!(now as Table).fields && isMoney(was as Table) !== isMoney(now as Table) }
  return false
}
/** May they open what is in a file? A picture in a page is there for whoever reads the page. */
export function opens(here: Here, who: string, id: string): boolean {
  const file = here.one('file', id)
  if (tenantDecision(here, here.one('person', who), 'READ', file) !== 'ALLOW') return false
  if (file?.of?.startsWith('thread/')) return sees(here, who, 'file', file)
  if (file && sees(here, who, 'file', file)) return true
  // A picture of a claim, a visit, a piece: there for whoever sees that record, in the way they see it.
  if (!file && picturedKinds.some((of) => here.all(of).some((one) => pictures(of, one, id) && sees(here, who, of, one) && pictures(of, told(here, who, of, one, one), id)))) return true
  const kept = JSON.stringify(`kept:${id}`), shown = (item: unknown) => JSON.stringify(item).includes(kept)
  return here.all('doc').some((one) => !one.bin && sees(here, who, 'doc', one) && shown(one)) || here.all('board').some((one) => !one.bin && sees(here, who, 'board', one) && (one.cover === `kept:${id}` || Object.values(one.pictures ?? {}).some((pic) => pic.url === `kept:${id}`))) || here.all('row').some((one) => !one.bin && shown(one) && sees(here, who, 'row', one) && shown(told(here, who, 'row', one, one))) || here.all('letter').some((one) => shown(one.sheet) && sees(here, who, 'letter', one))
}

const WHY: Record<Why, readonly [string, string]> = {
  busy: ['Busy', 'Bận'],
  never: ['This account never says that. Find another word.', 'Tài khoản này không bao giờ nói như vậy. Hãy chọn từ khác.'],
  unfit: ['They are not on then, do not know that account, or have enough already.', 'Người này không có ca lúc đó, chưa quen tài khoản này, hoặc đã đủ việc.'],
  lead: ['Only the lead of that account, or somebody above them, can change that.', 'Chỉ người phụ trách tài khoản này hoặc cấp trên của họ mới đổi được.'],
  coach: ['Only somebody above them can say how it went.', 'Chỉ cấp trên của họ mới được nhận xét.'],
  show: ['Every line needs an answer, and every miss a sentence.', 'Mỗi dòng cần một câu trả lời, mỗi chỗ thiếu cần một lời giải thích.'],
  onething: ['One thing at a time. Finish the one they work on first.', 'Mỗi lần một việc thôi. Hãy xong việc đang tập đã.'],
  promised: ['Somebody was promised something. Say who looks after it.', 'Có khách đã được hứa một việc. Hãy chọn người lo tiếp.'],
  sealed: ['Only they and whoever keeps the list can write in it.', 'Chỉ người đó và người giữ danh sách mới ghi được.'],
  everyday: ['That is a word of every day, or a name somebody works under. Write more of it.', 'Đó là từ dùng hằng ngày hoặc tên đang dùng để làm việc. Hãy ghi đầy đủ hơn.'],
  closing: ['Somebody else closes it: whoever came to help.', 'Người tới giúp sẽ đóng vụ này, không phải bạn.'],
  gone: ['That is not here, or it is not for you.', 'Mục này không có, hoặc không dành cho bạn.'],
  guest: ['A guest can read here and join the talk. Changing things is for the people who work here.', 'Khách chỉ có thể đọc và trò chuyện. Chỉ người làm việc ở đây mới được sửa.'],
  owner: ['Only an owner can change that.', 'Chỉ chủ mới được đổi mục này.'],
  above: ['Only an owner, or somebody above them, can do that.', 'Chỉ chủ hoặc cấp trên của họ mới làm được việc này.'],
  last: ['There has to be an owner. Make somebody else one first.', 'Phải có ít nhất một chủ. Hãy chọn một chủ khác trước.'],
  name: ['Nobody can write in somebody else’s name.', 'Không ai được viết thay tên người khác.'],
  theirs: ['Only the person who wrote it can change it.', 'Chỉ người viết mới được sửa.'],
  pen: ['Only the people named on this page can write in it.', 'Chỉ những người được chọn mới viết được vào trang này.'],
  circle: ['A page cannot stand inside itself.', 'Trang không thể nằm trong chính nó.'],
  price: ['The price has changed since. Look at it again: nothing was decided and nothing went out.', 'Giá đã đổi. Hãy xem lại: chưa có gì được duyệt và chưa có gì được đăng.'],
  typed: ['A price is typed into it by hand. Put in the one that reads itself.', 'Trong bài có giá gõ tay. Hãy dùng ô giá tự điền.'],
  own: ['Somebody else has to answer that, not you.', 'Việc này phải do người khác trả lời, không phải bạn.'],
  reader: ['Only the person it is for can change that.', 'Chỉ người nhận mới được đổi mục này.'],
  fixed: ['That part stays as it was made.', 'Phần này không đổi được sau khi đã tạo.'],
  agent: ['An agent cannot give itself a yes, or be an owner.', 'Trợ lý không thể tự đồng ý với mình, cũng không thể làm chủ.'],
  open: ['Opening something to the world is for a person to say.', 'Mở ra cho bên ngoài thì phải có người đồng ý.'],
  server: ['The server keeps that by itself.', 'Máy chủ tự ghi phần này.'],
  role: ['Your role does not let you do that.', 'Vai trò của bạn không cho phép việc này.'],
  unpicked: ['Say why first.', 'Hãy ghi lý do trước.'],
  give: ['You can only give roles to people who answer to you, and never more than you may do yourself.', 'Bạn chỉ có thể giao vai trò cho cấp dưới của mình, và không vượt quá quyền của bạn.'],
  held: ['Somebody still has this role. Give them another one first.', 'Vẫn còn người giữ vai trò này. Hãy giao cho họ vai trò khác trước.'],
  goods: ['There is not that much of it there any more. Look again.', 'Chỗ đó không còn đủ hàng. Hãy xem lại.'],
  step: ['This step is for somebody else.', 'Bước này dành cho người khác.'],
  learn: ['Not finished yet: read every page and get every answer right.', 'Chưa xong: đọc hết các trang và trả lời đúng tất cả.'],
  nothing: ['What it was about is gone, so it can only be closed.', 'Mục được hỏi không còn nữa nên chỉ có thể đóng lại.'],
  stepped: ['Somebody was quicker: this step is taken or done. Look again.', 'Có người đã nhận hoặc làm xong bước này. Hãy xem lại.'],
  unready: ['This is not ready for the shop on the web. See on its page what it still needs, and whether its price is right.', 'Sản phẩm chưa đủ điều kiện lên web. Xem trên trang sản phẩm còn thiếu gì và giá đã đúng chưa.'],
  unfilled: ['Something has to be filled in first.', 'Còn chỗ phải điền trước đã.'],
  waits: ['A change to this page already waits for an answer.', 'Trang này đã có một đề xuất đang chờ trả lời.'],
  said: ['That has been answered already.', 'Việc này đã được trả lời rồi.'],
  alike: ['Nothing is different from the page as it is.', 'Đề xuất chưa khác gì trang hiện tại.'],
  moved: ['The page has changed since this was written. Look at it again.', 'Trang đã đổi từ khi viết đề xuất. Hãy xem lại.'],
  shut: ['That day is closed. What was sent stands.', 'Ngày đó đã đóng. Báo cáo đã gửi giữ nguyên.'],
  early: ['That day has not begun yet.', 'Ngày đó chưa bắt đầu.'],
  rest: ['That is more than the days off that are left.', 'Nhiều hơn số ngày nghỉ còn lại.'],
  recount: ['Something changed since this was counted. Count it again.', 'Số liệu đã đổi từ lúc tính. Hãy tính lại.'],
  seen: ['This week is not as it was any more. Look at what changed.', 'Tuần này đã khác so với lúc nộp. Hãy xem phần thay đổi.'],
  righted: ['These hours were put right by whoever leads them, so they stand. Ask there.', 'Giờ này đã được người phụ trách chỉnh lại nên giữ nguyên. Hãy hỏi họ.'],
  fixes: ['Somebody’s hours change only with what stood before kept beside them.', 'Chỉ sửa được giờ của người khác khi giữ lại giờ cũ bên cạnh.'],
  handed: ['That week is handed in, so its hours stand. Take it back first, or ask whoever agrees to it.', 'Tuần đó đã nộp nên giờ làm giữ nguyên. Hãy lấy lại tuần, hoặc nhờ người duyệt sửa.'],
  agreed: ['That month is agreed. Begin after it.', 'Tháng đó đã duyệt. Hãy bắt đầu từ sau tháng đó.'],
  first: ['Somebody holds those days before you, or they are taken. Whoever looks after them can still say yes.', 'Những ngày đó đã có người giữ trước hoặc đã kín lịch. Người phụ trách vẫn có thể đồng ý.'],
  tell: ['What everybody hears about their work is for a person to say.', 'Báo lịch làm cho mọi người thì phải do một người quyết định.'],
  stopped: ['They asked not to be written to again, so nobody can message them on any channel.', 'Họ đã từ chối nhận tin, nên không ai được nhắn lại trên mọi kênh.'],
  pii: ['Do not save customer phone numbers, emails, or street addresses in selling notes.', 'Không lưu số điện thoại, email hoặc địa chỉ khách vào ghi chú bán hàng.'],
} as const
export const whyWords = (here: Here, why: Why) => WHY[why][here.one('house', 'house')?.lang === 'vi' ? 1 : 0]

type Asked<K extends Kind> = { me: Person; was: Kinds[K] | null; now: Kinds[K] | null; here: Here; app?: string; isOwner: typeof isOwner; books: typeof books; paysFor: typeof paysFor; same: typeof same; sees: typeof sees; only: typeof only; moved: typeof moved; ownKey: typeof ownKey; touched: typeof touched; inRoom: typeof inRoom; saysMore: (item: unknown) => boolean }
const moved = (was: object, now: object) => [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((key) => !same((was as Record<string, unknown>)[key], (now as Record<string, unknown>)[key]))
const only = (was: object, now: object, keys: string[]) => moved(was, now).every((key) => keys.includes(key))
/** In a record kept by person, only your own entry may change. */
const ownKey = (me: Person, was: object | undefined, now: object | undefined) => only(was ?? {}, now ?? {}, [me.id])
const ownMarks = (me: Person, was: Record<string, string[]> = {}, now: Record<string, string[]> = {}) => moved(was, now).every((mark) => { const a = was[mark] ?? [], z = now[mark] ?? []; return [...a.filter((id) => !z.includes(id)), ...z.filter((id) => !a.includes(id))].every((id) => id === me.id) })

/** `by` is whoever changed it last. */
const touched = ({ me, was, now }: { me: Person; was: { by?: string } | null; now: { by?: string } | null }): true | Why => !now || now.by === me.id || (!!was && was.by === now.by) || 'name'
/** Ticked for the shop on the web just now, and it lacks what the house asks for, or would sell under what it cost. */
const putsOut = ({ was, now, here }: Asked<'row'>): boolean => {
  const table = here.one('table', now?.table), tick = table?.sell?.online; if (!now || !table || !tick || now.values[tick] !== true || was?.values[tick] === true) return false
  return heldBack(table, now, here.one('house', 'house')!)
}
/** Is it ticked for the shop on the web? */
const isOut = (here: Here, row: Row | null) => { const tick = row && here.one('table', row.table)?.sell?.online; return !!tick && row!.values[tick] === true }
/** What a rule can make, and what a live value can stand in. */
const TAKES = new Set<Kind>(['doc', 'row', 'message', 'notice', 'job', 'turn', 'remark', 'day'])
const TOUCHED = new Set<Kind>(['doc', 'table', 'row', 'panel'])
/** Undo gives a thing back the name it had. Whoever undoes it is the one who changed it last. */
export function signed(who: string, of: Kind, was: Kinds[Kind] | null, now: Kinds[Kind] | null, here?: Here): Kinds[Kind] | null {
  // What a job took and what is put aside for it is reckoned here, over what every other job holds at this moment (`agents/purse.ts`).
  if (of === 'job' && now && here) now = paced(here, was as Kinds['job'] | null, now as Kinds['job'])
  // Who put a row in stands on it where that decides who sees it, and nobody writes that but the server.
  if (of === 'row' && now) { const row = now as Row, maker = was ? (was as Row).maker : here && makesOwn(here, here.one('person', who), row.table) ? who : undefined; if (row.maker !== maker) { const { maker: _maker, ...left } = row; now = maker ? { ...left, maker } : left } }
  if (of === 'row' && was && now && here && isTalent(here.one('person', who))) return ticked(here, was as Row, now as Row)
  if (of === 'row' && was && now && here) now = putBack(here, here.one('person', who), was as Row, now as Row)
  if (of === 'row' && was && now && here) now = unseal(here, was as Row, now as Row)
  // Once it has stood in the shop on the web it goes back there by nobody's hand but a person's.
  if (of === 'row' && now && here && !(now as Row).stood && ((was as Row | null)?.stood || isOut(here, was as Row | null) || isOut(here, now as Row))) now = { ...(now as Row), stood: true }
  // A page restricted by `only` or `noAi` (itself or via an ancestor) loses its public web link immediately.
  if (of === 'doc' && now && (now as Kinds['doc']).web) {
    const doc = now as Kinds['doc']
    let restricted = Boolean(doc.only || doc.noAi)
    if (!restricted && here) {
      const seen = new Set<string>([doc.id])
      for (let up = doc.parent ? here.one('doc', doc.parent) : undefined; up && !seen.has(up.id); up = up.parent ? here.one('doc', up.parent) : undefined) {
        if (up.only || up.noAi) { restricted = true; break }
        seen.add(up.id)
      }
    }
    if (restricted) {
      const { web: _web, ...rest } = doc
      now = rest
    }
  }
  const ownSigned = gatheredSigned()[of as GatheredKind]
  if (ownSigned) return (ownSigned as (w: string, a: unknown, z: unknown, h?: Here) => Kinds[Kind] | null)(who, was, now, here)
  // What a page says of its own fault is read once more here: a page that is open since yesterday still sends all of it.
  if (of === 'snag' && now) { const said = now as Snag, one = said.version === undefined || /^[\w-]{4,24}$/.test(said.version) ? said : { ...said, version: undefined }; return one.how === 'broke' && one.page.startsWith('#') ? { ...one, page: routeOf(one.page), ...(one.error ? { error: faultOf(one.error) } : {}) } : one.error ? { ...one, error: faultOf(one.error) } : one }
  if (was && now && TAKES.has(of)) now = kept(was, stays(was, now, 'took'))
  if (!was || !now || !TOUCHED.has(of)) return now
  const one = now as Kinds['doc']
  return one.by !== who && one.by !== (was as Kinds['doc']).by ? { ...one, by: who } : now
}
/** Files that leave a cell of a row, or go with it, remember which column they stood in: hanging nowhere, they would be anybody's. */
export function takenOut(here: Here, of: Kind, was: Kinds[Kind] | null, now: Kinds[Kind] | null): Kinds['file'][] {
  if (of !== 'row' || !was) return []
  const row = was as Row, next = (now as Row | null)?.values ?? {}, fields = here.one('table', row.table)?.fields.filter((one) => one.type === 'file' || one.type === 'picture') ?? []
  const ids = (value: unknown) => (Array.isArray(value) ? value : value ? [value] : []).map((one) => String(one).replace(/^kept:/, ''))
  const left = new Map<string, Kinds['file']>()
  for (const field of fields) for (const id of ids(row.values[field.id])) {
    const file = left.get(id) ?? here.one('file', id), cell = `${row.table}/${field.id}`
    if (file && !ids(next[field.id]).includes(id) && !file.cell?.includes(cell)) left.set(id, { ...file, cell: [...(file.cell ?? []), cell] })
  }
  return [...left.values()]
}
/** What anybody may change on their own page. */
const YOURS = ['dayPlan', 'desk', 'personal', 'name', 'called', 'paper', 'role', 'about', 'photo', 'cover', 'zone', 'phone', 'email', 'presence', 'icon', 'away', 'sort', 'wins', 'plain', 'toured', 'learn']
/** What whoever is above them may change on it. `refused` (people/line.ts) says the rest: no circles, and never past themselves. */
const ABOVE = ['boss', 'left', 'off', 'away', 'presence', 'gifts', 'gaps']
/** Whoever covered for somebody leaves: they are away still, with nobody in their place. */
const uncovers = (here: Here, me: Person, was: Person, now: Person) => only(was, now, ['away']) && !!was.away?.cover && same({ until: was.away.until }, now.away) && isAbove(here, me.id, was.away.cover)

/** What an agent that sets the business up may say of it: how it is called and how it looks, and never who may do what. */
/** An agent's logo was read by the first page that had it before it (settings/finish-logo.ts): what the agent did is now the finished one. */
const looked = (was: Change[], now: Change[]) => now.length === was.length && now.every((one, n) => same(one, was[n]) || (one.of === 'house' && !!(was[n]!.now as House | null)?.logo?.rough && !!one.now && only(was[n]!, one, ['now']) && only(was[n]!.now!, one.now, ['logo', 'look'])))
const SHOWN = ['name', 'head', 'mark', 'line', 'look', 'ground', 'currency', 'logo', 'letters', 'frame', 'paper']
/** Somebody's own view is changed by nobody else, and a table always keeps one that is everybody's. */
const ownViews = ({ me, was, now }: Asked<'table'>): boolean => {
  if (!now) return true
  const had = new Map(was?.views.map((one) => [one.id, one])), next = new Map(now.views.map((one) => [one.id, one]))
  return [...new Set([...had.keys(), ...next.keys()])].every((id) => { const a = had.get(id), z = next.get(id); return same(a, z) || [a, z].every((one) => !one?.own || one.own === me.id) }) && (now.views.some((one) => !one.own) || !was?.views.some((one) => !one.own))
}
const writes = (): { [K in Kind]: (asked: Asked<K>) => true | Why } => ({
  house: ({ me, was, now, here }) => (!was || !now || !mayReplace(was.ai?.billing, now.ai?.billing) || was.rates?.some((had) => !now.rates?.some((one) => same(had, one))) || (!same(was.rates, now.rates) && now.rates?.some((one) => !goodRate(one, now.currency) || (one.by !== me.id && !was.rates?.some((had) => same(had, one))))) ? 'fixed' : isOwner(me) || (!me.agent && !!was.rivalsClosed && only(was, now, ['rivalFetch', 'rivalSearch']) && mayRival(here, me, 'keep')) || (!!me.agent && leashOf(me, 'setup', was.agentMay) === 'alone' && only(was, now, SHOWN)) || 'owner'),
  person: ({ me, was, now: next, here }) => {
    let now = next
    if (now && !same(was?.roles, now.roles)) { if (now.roles?.some((id) => !here.one('role', id))) return 'gone'; if (was && !mayGiveRoles(here, me, was, now.roles ?? [])) return 'give'; if (was && !isOwner(me)) now = { ...now, roles: was.roles } }
    if (!isOwner(me)) return !was || !now || me.agent ? 'owner' : only(was, now, was.id === me.id ? YOURS : isAbove(here, me.id, was.id) ? ABOVE : !isOwner(was) && !lineOf(here.all('person')).boss.has(was.id) && manages(here, me.id) ? ['boss'] : []) || uncovers(here, me, was, now) || 'owner'
    if (now?.trust?.hourly && Object.entries(now.trust.hourly).some(([key, n]) => !REACHES.some(reach => reach === key) || !Number.isSafeInteger(n) || n < 1 || n > 5000)) return 'fixed'
    if (now?.agent && now.access === 'owner') return 'agent'
    // A person who became an agent could be given a key, and somebody else would write as them.
    if (was && now && !!was.agent !== !!now.agent) return 'fixed'
    return !was || !isOwner(was) || (!!now && isOwner(now)) || here.all('person').some((one) => one.id !== was.id && isOwner(one)) || 'last'
  },
  table: (asked) => !validNames(asked.me,asked.was,asked.now) || !validSpecs(asked.here, asked.me, asked.was, asked.now) ? 'fixed' : (ownViews(asked) ? touched(asked) : 'theirs'),
  // A stranger is never shown what is not ready: whoever puts it in the shop is told so, here as on the page.
  row: (asked) => {
    if (asked.was?.erased || asked.now?.erased) return 'fixed'
    if (!validJoin(asked.here,asked.me,asked.was,asked.now)) return 'fixed'
    if (!validFactEdit(asked.here.one('table', asked.now?.table), asked.was, asked.now)) return 'fixed'
    if ((asked.was && asked.now && asked.was.table !== asked.now.table) || (asked.now?.notBefore !== undefined && !isDay(asked.now.notBefore))) return 'fixed'
    if (!same(asked.was?.came, asked.now ? asked.now.came : asked.was?.came)) return 'server'
    // It decides what a product costs, so only whoever may part a product says where its colour came from.
    if (asked.now && asked.was?.colourOf !== asked.now.colourOf) {
      const from = asked.now.colourOf
      if (from !== undefined && (typeof from !== 'string' || from === asked.now.id || asked.here.one('row', from)?.table !== asked.now.table)) return 'fixed'
      if (!isDeputyOrOwner(asked.here, asked.me)) return 'role'
    }
    const target = asked.now
    if (target?.milestones !== undefined && !same(target.milestones, asked.was?.milestones)) {
      const points = target.milestones
      if (!Array.isArray(points) || points.some(point => !point || typeof point.id !== 'string' || !point.id ||
        typeof point.name !== 'string' || !point.name.trim() || point.name.length > 120 || !isDay(point.day))) return 'fixed'
      if (new Set(points.map(point => point.id)).size !== points.length) return 'fixed'
    }
    if (target?.waitsFor !== undefined && !same(target.waitsFor, asked.was?.waitsFor)) {
      const ids = target.waitsFor
      if (!Array.isArray(ids) || new Set(ids).size !== ids.length) return 'fixed'
      for (const id of ids) {
        if (typeof id !== 'string') return 'fixed'
        if (id === target.id) return 'circle'
        if (asked.was?.waitsFor?.includes(id)) continue
        const before = asked.here.one('row', id)
        if (!before || before.bin || before.table !== target.table || !sees(asked.here, asked.me.id, 'row', before)) return 'fixed'
        if (wouldLoop(target.id, id, key => asked.here.one('row', key))) return 'circle'
      }
    }
    if (asked.now?.make !== undefined && !same(asked.was?.make, asked.now.make)) {
      const stop = validateMake(asked.here, asked.now.id, asked.now.make)
      if (stop) return stop === 'circle' || stop === 'deep' ? 'circle' : 'fixed'
    }
    return putsOut(asked) ? 'unready' : touched(asked)
  },
  remark: ({ me, was, now }) => (!was ? now!.by === me.id || 'name' : !now ? was.by === me.id || isOwner(me) || 'theirs' : was.by !== now.by || !same(was.on, now.on) ? 'fixed' : was.by === me.id || only(was, now, ['done']) || 'theirs'),
  room: ({ me, was, now, here }) => {
    if (!now) return !here.all('message').some((one) => one.room === was!.id && one.by !== me.id) || 'theirs'
    if (!ownKey(me, was?.read, now.read) || !ownKey(me, was?.hush, now.hush)) return 'name'
    if (!was) return now.kind === 'direct' || !isGuest(me) || 'guest'
    if (was.kind !== now.kind) return 'fixed'
    return only(was, now, ['read', 'hush']) || (isGuest(me) ? 'guest' : now.kind === 'room' || same(was.people, now.people) || 'fixed')
  },
  message: ({ me, was, now }) => {
    if (!now) return was!.by === me.id || 'theirs'
    if (now.by !== (was ? was.by : me.id) || !ownMarks(me, was?.marks, now.marks)) return 'name'
    if (now.via !== was?.via || (now.talked && !was)) return 'server'
    if (!was) return true
    return only(was, now, ['marks', 'pinned', 'carries', 'as']) || (was.by !== me.id ? 'theirs' : only(was, now, ['words', 'edited', 'files', 'marks', 'pinned', 'carries', 'as', 'vote']) || 'fixed')
  },
  // Anybody says that something is wrong, in their own name; what comes of it an owner says.
  snag: ({ me, was, now, here }) => {
    if (now && !isOwner(me) && !validReport(here, now)) return 'fixed'
    if (!was) return now!.by === me.id && now!.how !== 'outside' && now!.state === 'new' && !now!.answer && !now!.job && !now!.decision ? true : 'name'
    if (isOwner(me)) {
      if (!now) return true
      if (was.decision && !same(was.decision, now.decision)) return 'fixed'
      if (now.decision && !was.decision) {
        if (now.decision.by !== me.id) return 'name'
        if (now.decision.choice === 'decline' && !now.decision.reason?.trim()) return 'unpicked'
      }
      return true
    }
    return !!now && was.by === me.id && only(was, now, ['words', 'shot', 'many', 'last', 'page']) ? true : 'owner'
  },
  notice: ({ me, was, now, here }) => {
    if (!was && now?.followUp) {
      if (now.by !== me.id || now.to !== me.id || now.on?.of !== 'thread' || now.via || now.alarm || now.backup || now.wrong) return 'server'
      const thread = here.one('thread', now.on.id)
      return (!!thread && sees(here, me.id, 'thread', thread) && now.read === true && Number.isSafeInteger(now.remindAt) &&
        now.remindAt! > 0 && now.remindAt! <= 8.64e15) || 'server'
    }
    if (!was) return now!.by !== me.id ? 'name' : (!now!.via && now!.remindAt === undefined) || 'server'
    if (!now) return was.to === me.id || was.by === me.id || 'reader'
    if (was.to !== me.id) return 'reader'
    if (now.remindAt !== undefined && (was.alarm || was.backup || was.wrong?.length || !now.read || !Number.isSafeInteger(now.remindAt) || now.remindAt <= 0 || now.remindAt > 8.64e15)) return 'fixed'
    return only(was, now, ['read', 'remindAt']) || 'fixed'
  },
  stay: ({ me, was, now, here }) => { const wrong = me.agent ? 'agent' : wrongStay(here, was, now, me.id, paysFor(here, me)); return !wrong || (wrong === 'held' || wrong === 'done' || wrong === 'gone' ? 'stepped' : wrong === 'why' ? 'unpicked' : wrong) },
  job: ({ me, was, now, here }) => {
    const part = !me.agent || me.id === (was ?? now)!.agent || me.id === (was ?? now)!.by
    if (!now) return was!.by === me.id || isOwner(me) || 'theirs'
    if (!was) return now.by !== me.id || now.lines.some((one) => one.by !== me.id) ? 'name' : now.pass || now.looked ? 'fixed' : here.one('person', now.agent)?.agent ? true : 'gone'
    if (was.by !== now.by) return 'fixed'
    if (!part) return 'theirs'
    // Whoever may pay as much lets it go over, in their own name and by no more than was asked for.
    if (now.pass && !same(was.pass, now.pass) && !(was.ask?.money && now.pass.by === me.id && now.pass.cents <= was.ask.money.needs && now.pass.from === was.cost && mayAnswerJob(here, me.id, was))) return 'owner'
    // How much it may cost and what shows that it is done is for people to say, and so is that they looked.
    if (now.looked && !same(was.looked, now.looked) && (me.agent || now.looked.by !== me.id || now.state !== 'done')) return me.agent ? 'agent' : 'name'
    if (me.agent && me.id !== was.by && (was.most !== now.most || was.needs !== now.needs)) return 'agent'
    const had = new Map(was.lines.map((one) => [one.id, one])), has = new Set(now.lines.map((one) => one.id))
    if (was.lines.some((one) => one.by !== me.id && !has.has(one.id)) || now.lines.some((one) => !same(had.get(one.id), one) && (had.get(one.id)?.by ?? me.id) !== me.id)) return 'theirs'
    if (now.lines.some((one) => !same(had.get(one.id), one) && one.by !== me.id)) return 'name'
    if (me.agent && was.state === 'asks' && ((now.state !== 'asks' && now.state !== 'stopped') || (now.state === 'asks' && !same(was.ask, now.ask)))) return 'agent'
    return was.cost === now.cost || me.id === was.agent || 'fixed'
  },
  // It is kept as it went out. It can be shut and opened again until it is signed; who opened it and who signed it, the server writes.
  letter: ({ me, was, now, here }) => {
    if (!now) return was!.opened || was!.signed ? 'fixed' : was!.by === me.id || isOwner(me) || 'theirs'
    if (me.agent && opensUp({ of: 'letter', was, now })) return 'open'
    if (!was) { const on = here.one(now.on.of, now.on.id); return now.by !== me.id ? 'name' : !on || !SEES.letter(me, now, here) ? 'gone' : now.opened || now.signed || now.off ? 'server' : (KEY.test(now.key) && now.sheet.blocks.length > 0 && canonical(now.sheet).length <= MOST && now.hash === sealOf(now.sheet)) || 'fixed' }
    return !same(was.opened, now.opened) || !same(was.signed, now.signed) ? 'server' : (!was.signed && only(was, now, ['off'])) || 'fixed'
  },
  later: ({ me, was, now, here }) => ((was ?? now)!.by !== me.id || (now && now.by !== me.id) ? 'name' : !now || inRoom(me, here.one('room', now.room)) || 'gone'),
  // What needs a yes is for an owner to say. A sentence they wrote is met by changing it, so two who have to agree cannot be got round.
  gate: ({ me, was, now }) => (!isOwner(me) ? 'owner' : !now || now.by === me.id || now.by === was?.by || 'name'),
  // While somebody has it a role stays: without one they would see everything.
  role: ({ me, was, now, here }) => (!isOwner(me) ? 'owner' : !now ? !here.all('person').some((one) => !one.left && one.roles?.includes(was!.id)) || 'held' : !sound(now) ? 'fixed' : now.by === me.id || now.by === was?.by || 'name'),
  department: ({ me, was, now }) => (!isOwner(me) ? 'owner' : !now || now.by === me.id || now.by === was?.by || 'name'),
  // Only whoever sends knows by which wire. What the world gets to read needs a yes from a person, and what somebody agreed to stays as it was.
  outlet: ({ me, was, now }) => (!same(was?.wire, now ? now.wire : was?.wire) ? 'server' : !now || (was ? was.by === now.by || 'fixed' : now.by === me.id || 'name')),
  pitch: ({ me, was, now, here }) => wrongPitch(here, me, was, now) ?? true,
  // What a link leads to is one of our own pages, and only the server counts who pressed it. One that was pressed is shut, never thrown away.
  route: ({ me, was, now, here }) => (!now ? !Object.keys(was!.taps ?? {}).length || 'fixed' : !same(was?.taps, now.taps) ? 'server' : was?.partner !== now.partner && !isOwner(me) ? 'owner' : wrongRoute(now, here.all('route'), now.id) ? 'fixed' : was ? (was.by === now.by && was.at === now.at && was.code === now.code) || 'fixed' : now.by === me.id || 'name'),
  advert: ({ me, was, now }) => !now || (was ? was.by === now.by || 'fixed' : now.by === me.id || 'name'),
  copy: ({ me, was, now, here }) => wrongCopy(me, was, now, here) ?? true,
  ...gatheredWrites(),
  // Who may use it is for whoever keeps it to say; an owner hands it to somebody else to keep. That its password was set or looked at, the server writes.
  login: ({ me, was, now, here }) => {
    if (me.agent) return 'agent'
    if (!same(was?.set, now ? now.set : was?.set) || !same(was?.trail, now ? now.trail : was?.trail)) return 'server'
    if (was && !keeps(was, me)) return 'theirs'
    if (now && now.allowReveal !== was?.allowReveal && !isOwner(me)) return 'owner'
    if (now?.allowReveal !== undefined && typeof now.allowReveal !== 'boolean') return 'fixed'
    if ((!now || was && now.by !== was.by || now.allowReveal || now.who.length > 0) && here.one('accounts', (was ?? now)!.id)?.seat) return 'fixed'
    if (!now) return true
    if (was ? was.by !== now.by && !isOwner(me) : now.by !== me.id) return was ? 'fixed' : 'name'
    return wrongWho(here, now.who.filter((who) => !was?.who.includes(who))) ? 'gone' : !now.url || !!siteOf(now.url) || 'fixed'
  },
  hatch: ({ me, was, now, here }) => wrongHatch(me, was, now) ?? true,
  deed: ({ me, was, now, here, app }) => {
    if (!now) return was!.gates && was!.state === 'asks' ? 'fixed' : was!.by === me.id || isOwner(me) || 'owner'
    // Which app asked stays with it, and an app writes under no other name.
    if (was ? !same(was.app, now.app) : now.app?.id !== app) return 'server'
    // What waits for its person's yes, no app of theirs says yes to.
    if (app && was && (was.app?.id !== app || (now.state === 'done' && was.state !== 'done') || now.state === 'no')) return 'agent'
    // What a person said yes to, or has money or stock in it, is taken back by a person (except a deputy's own AI 7-day undo of deputy catalogue/match/price actions).
    const deputyUndoTools = was?.tool === 'price.change' || was?.tool === 'product.create_proposal' || was?.tool === 'product.edit' || was?.tool === 'supplier_match.propose' || was?.tool === 'supplier_match.approve' || was?.tool === 'supplier_match.refuse'
    const ownAiUndo = !!app && was?.state === 'done' && now.state === 'back' && was.app?.id === app && was.by === me.id && !was.said && Date.now() - was.at <= 7 * 86_400_000 && deputyUndoTools && isOwnAiDeputy(here.one('person', me.id), here.one('house', 'house')?.ownAi)
    const deputyAssistantUndo = !!me.agent && was?.state === 'done' && now.state === 'back' && was.by === me.id && Date.now() - was.at <= 7 * 86_400_000 && (was.tool === 'deputy_product_edit' || was.tool === 'deputy_supply') && isOwnAiDeputy(here.one('person', (was.job ? here.one('job', was.job)?.by : undefined) ?? me.boss), here.one('house', 'house')?.ownAi)
    if ((app || me.agent) && was?.state === 'done' && now.state === 'back' && forPeople(here, was) && !ownAiUndo && !deputyAssistantUndo) return 'agent'
    if (now.said && !same(was?.said, now.said) && now.said.app !== app) return 'server'
    // What holds it, who may answer it, who has said yes, and background progress stay with the server.
    if (!same(was?.gates, now.gates) || !same(was?.approveBy, now.approveBy) || was?.needs !== now.needs || !same(was?.progress, now.progress)) return 'server'
    if (was?.gates && was.state === 'asks') {
      if (now.state === 'back') return (was.by === me.id && now.said?.by === me.id && only(was, now, ['state', 'said'])) || 'fixed'
      if (now.state === 'asks') return was.by === me.id ? only(was, now, ['why']) || 'fixed' : (only(was, now, ['yes']) && left(was) > 1 && maySayTo(here, me.id, was) && same(now.yes, [...(was.yes ?? []), now.yes?.at(-1)]) && now.yes?.at(-1)?.by === me.id) || 'own'
      if (now.state === 'done' && left(was) > 1) return 'own'
    } else if (!same(was?.yes, now.yes)) return 'server'
    if (!was) return !me.agent && !app ? 'server' : now.by !== me.id ? 'name' : (now.state === 'asks' || now.state === 'done') && !now.said ? true : 'agent'
    // What it set up and nobody has answered, an agent goes on building. Whoever says yes says it to what is in it then.
    if ((me.agent || app) && was.by === me.id && was.tool === 'set_up' && was.state === 'asks' && now.state === 'asks') return (only(was, now, ['changes', 'told']) && now.changes.length > 0) || 'fixed'
    if (!only(was, now, ['state', 'said', 'changes', ...(now.state === 'back' ? ['left'] : [])]) || now.changes.some((one) => !was.changes.some((had) => had.of === one.of && had.item === one.item))) return 'fixed'
    if (was.state === 'done' && now.state === 'done') return (isOwner(me) && only(was, now, ['changes']) && looked(was.changes, now.changes)) || 'fixed'
    if (now.said?.by !== me.id) return 'name'
    if (was.state === 'done' && now.state === 'back') return was.by === me.id || mayAnswer(here, me.id, was) || 'owner'
    if (now.state === 'done' && isGone(here, was)) return 'nothing'
    return was.state !== 'asks' || (now.state !== 'done' && now.state !== 'no') ? 'fixed' : me.agent ? 'agent' : (mayAnswer(here, me.id, was) && !ownersPrice(here, me.id, was)) || 'owner'
  },
})
let writesCache: { [K in Kind]: (asked: Asked<K>) => true | Why } | undefined
/** What a guest may touch at all. Which of it is theirs, the list above says. */
const GUEST = new Set<Kind>(['room', 'message', 'remark', 'notice', 'person'])

/** What a guest never does, whatever the rule of the kind would let somebody who works here do. Nothing: that rule says the rest. */
function guestNever(here: Here, me: Person, of: Kind, was: Kinds[Kind] | null, now: Kinds[Kind] | null): Why | undefined {
  const knows = (id: string) => id === me.id || metBy(here, me).has(id)
  if (of === 'person') return was?.id === me.id && now?.id === me.id ? undefined : 'guest'
  if (of === 'room') {
    if (!now) return 'guest'
    // Whoever they talk with they are shown: a talk they begin is for two, and with somebody they know already.
    const { kind, people } = now as Room
    return was || kind !== 'direct' || (people.length <= 2 && people.every(knows)) ? undefined : 'gone'
  }
  if (of === 'remark') return was && (was as Kinds['remark']).by !== me.id ? 'theirs' : undefined
  if (of === 'message') {
    const a = was as Kinds['message'] | null, z = now as Kinds['message'] | null
    if (a && z && a.by !== me.id && !only(a, z, ['marks'])) return 'theirs'
    const on = z && !same(a?.carries, z.carries) ? z.carries : undefined, there = on && here.one(on.of, on.id.split('~')[0]!)
    return on && !(there && sees(here, me.id, on.of, there as never)) ? 'gone' : undefined
  }
  if (of === 'notice' && !was && now) { const { to, alarm, wrong } = now as Kinds['notice']; return !knows(to) ? 'gone' : alarm || wrong ? 'server' : undefined }
  return undefined
}
/** May they come near it at all: what they see, and a notice they sent, which undo takes back. */
export const reaches = (here: Here, who: string, of: Kind, item: Kinds[Kind]) =>
  tenantDecision(here, here.one('person', who), 'READ', item) === 'ALLOW'
  && (sees(here, who, of, item as never) || (of === 'notice' && (item as Kinds['notice']).by === who))
/** `was` and `now` are the whole item, as it stands and as it would stand. Gives `true`, or why not. */
export function judge(here: Here, who: string, { of, was, now, back, app }: Edit): true | Why {
  const me = here.one('person', who)
  if (!me || tenantDecision(here, me, 'WRITE', was, now) !== 'ALLOW' || (was && !reaches(here, who, of, was))) return 'gone'
  if (!was && !now) return true
  if (isTalent(me)) return of === 'file' && !was && heldFile(here, now!.id) ? 'fixed' : app ? 'agent' : talentWrites(here, me, of, was, now)
  if (isGuest(me) && !GUEST.has(of)) return 'guest'
  // An app is no more than an agent wherever a person has to be there themselves.
  const said = back && !was ? true : (isGuest(me) ? guestNever(here, me, of, was, now) : undefined) ?? ((writesCache ??= writes())[of] as (asked: Asked<Kind>) => true | Why)({ me: app ? { ...me, agent: true } : me, was, now, here, app, isOwner, books, paysFor, same, sees, only, moved, ownKey, touched, inRoom, saysMore: (item: unknown) => saysMore(item, eyesOf(here, app ? { ...me, agent: true } : me), tableOf(here)) } as Asked<Kind>)
  // Asked before the count is: "there are not that many" would tell it to somebody it is not for.
  if ((said === true || said === 'goods') && !(back && !was) && stopped(here, me, limitsOf(here, me), of, was, now, seenBy_(here, who))) return 'role'
  // A notice is for somebody else, a room can be left and a row handed on; anything else you make you can see.
  return said !== true || !now || of === 'notice' || of === 'person' || ((of === 'room' || of === 'row') && !!was) || sees(here, who, of, now as never) ? said : 'gone'
}
function visiblePick(here: Here, who: string, pick: Picked) {
  const item = here.one(pick.of, pick.item)
  if (!item || !sees(here, who, pick.of, item)) return false
  if (pick.of !== 'row') return true
  const table = here.one('table', (item as Row).table)
  return !!table && sees(here, who, 'table', table)
}
function validPlan(here: Here, who: string, before: Person['dayPlan'] = [], after: Person['dayPlan']) {
  if (!Array.isArray(after) || new Set(after.map(one => one?.id)).size !== after.length) return false
  const had = new Map(before.map(one => [one.id, one])), today = dayIn(Date.now(), here.one('house', 'house')?.zone ?? '')
  return after.every(one => one && ['row', 'doc', 'round', 'make'].includes(one.of) &&
    Object.keys(one).length === 4 && [one.id, one.item, one.token].every(value => typeof value === 'string' && value.length && value.length <= 512) &&
    (same(had.get(one.id), one) || (visiblePick(here, who, one) && available(here, who, one, today))))
}
/** `true`, or one plain sentence in the house's language. */
export function mayWrite(here: Here, who: string, edit: Edit): true | string {
  if (tenantDecision(here, here.one('person', who), 'WRITE', edit.was, edit.now) !== 'ALLOW') return whyWords(here, 'gone')
  if (edit.of === 'person') {
    const before = (edit.was as Person | null)?.desk, next = (edit.now as Person | null)?.desk
    if (edit.now && !same(before, next)) {
      if (edit.now.id !== who) return whyWords(here, 'owner')
      if (!validLayout(next)) return whyWords(here, 'fixed')
    }
    const reason = exceptionStop(here, here.one('person', who), edit.was as Person | null, edit.now as Person | null)
    if (reason) return reason
  }
  if (edit.now && (edit.of === 'person' || edit.of === 'house' || edit.of === 'role')) {
    const old = (edit.was as Person | null)?.dayPlan, plan = (edit.now as Person).dayPlan
    if (!same(old, plan) && (edit.of !== 'person' || edit.now.id !== who || !edit.was || edit.app || !validPlan(here, who, old, plan))) return whyWords(here, 'fixed')
    const before = (edit.was as Person | null)?.personal, next = (edit.now as Person).personal
    if (!same(before, next)) {
      if (edit.of === 'person' ? edit.now.id !== who : !isOwner(here.one('person', who))) return whyWords(here, 'owner')
      if (!validChoices(next, before, !!here.one('house', 'house')?.keeps)) return whyWords(here, 'fixed')
    }
  }
  if (edit.of === 'house' && edit.was && edit.now) {
    const held = heldLook(edit.was as House, edit.now as House)
    if (held) return held
    if (!same((edit.was as House).shopJobs, (edit.now as House).shopJobs) && !isOwner(here.one('person', who))) return whyWords(here, 'owner')
    // How the prices of other shops are read is for whoever keeps them.
    if ((!same((edit.was as House).rivalFetch, (edit.now as House).rivalFetch) || !same((edit.was as House).rivalSearch, (edit.now as House).rivalSearch)) && !mayRival(here, here.one('person', who), 'keep')) return whyWords(here, 'owner')
  }
  const said = judge(here, who, edit), me = here.one('person', who)
  if (!edit.was && edit.of === 'row' && edit.now && !edit.back) {
    const row = edit.now as Row, table = here.one('table', row.table), rule = table?.assignment
    if (rule && !rule.unassigned && assignee(here, row.values[rule.field]) === undefined && table && sees(here, who, 'table', table)) {
      return here.one('house','house')?.lang === 'vi' ? 'Hãy chọn người bán trước khi lưu.' : 'Choose a seller before saving.'
    }
  }
  if (said === true) return missingApprover(here, who, [{ ...edit, item: (edit.now ?? edit.was)?.id ?? '' }], !edit.app) ?? true
  const house = here.one('house', 'house'), lang = house?.lang ?? 'en', currency = house?.currency ?? 'USD'
  if (said === 'circle' && edit.of === 'row' && !same((edit.was as Row | null)?.waitsFor, (edit.now as Row | null)?.waitsFor)) {
    return lang === 'vi' ? 'Không thể liên kết vì công việc sẽ phải chờ chính nó.' : 'This would make the work wait for itself.'
  }
  if (edit.of === 'week' && edit.was && edit.now && me && !me.agent) {
    const wrong = wrongWeek(here, edit.was as Week, edit.now as Week, me)
    if (wrong === 'over' || wrong === 'raced') return overLeftSays(weekBalance(here, edit.was as Week).left, currency, lang, wrong === 'raced')
  }
  if (edit.of === 'payrun' && edit.was && edit.now && me && !me.agent) {
    const was = edit.was as Kinds['payrun'], now = edit.now as Kinds['payrun'], wrong = wrongRun(here, was, now, me.id)
    if (wrong === 'over' || wrong === 'raced') {
      const bal = runBalance(was), target = now.payments?.at(-1)?.who
      const left = target ? (bal.byPerson.get(target)?.left ?? bal.left) : bal.left
      return overLeftSays(left, currency, lang, wrong === 'raced')
    }
  }
  if (edit.of === 'tstatement' && said === 'recount' && edit.was && edit.now) {
    const a = edit.was as Kinds['tstatement'], z = edit.now as Kinds['tstatement']
    if (z.steps.slice(a.steps.length).some((one) => one.to === 'settled')) return seenChangedSays(openNetOf(here, a), a.currency, lang)
  }
  // The rules of the shop's own cars and of the photos of a place say what to do next, not only that something is missing.
  const plain = said === 'role' || said === 'gone' || said === 'guest' ? undefined : deliverRefuses(here, who, edit, lang) ?? siteCheckRefuses(here, who, edit, lang)
  if (plain) return plain
  return said === 'role' && me ? no(here, me, stopped(here, me, limitsOf(here, me), edit.of, edit.was, edit.now, seenBy_(here, who))) : whyWords(here, said)
}
/** An edit that names what they do not see, said before it is compared with what is there: whether it changes anything would be an answer. */
export function unseen(here: Here, who: string, change: Change): string | undefined {
  const me = here.one('person', who), there = here.one(change.of, change.item)
  if (!me) return
  if (mentioned(here, limitsOf(here, me), change)) return no(here, me, { why: 'unseen' })
  if (!there || !change.was || !change.now || WHOLE.has(change.of)) return
  const has = there as unknown as Record<string, unknown>, shown = asSeen(here, who, change.of, there) as unknown as Record<string, unknown>
  return moved(change.was, change.now).some((key) => !(MIXED[change.of] ?? []).includes(key) && !same(has[key], shown[key])) ? whyWords(here, 'gone') : undefined
}
/** What is looked into field by field already, or is the same for everybody but for who looks. */
const WHOLE = new Set<Kind>(['house', 'row', 'table'])
/** Parts somebody goes on writing in although not all of it is for them; and of a shift, what is theirs to answer. */
// The case validator compares every existing entry with the full trail and judges new entries individually.
// Each reader receives only their own cursor. The room rule checks the merged map with ownKey.
const MIXED: Partial<Record<Kind, string[]>> = { person: ['dayPlan'], room: ['read'], buy: ['lines'], case: ['trail'], supply: ['heldPrices', 'stopped', 'lines', 'changes'], doc: ['body', 'title'], amend: ['body', 'title'], job: ['lines'], duty: ['who', 'told', 'for', 'give'], stay: ['answers', 'leaves'], evening: ['said'] }

/** A yes to an agent (`back`: what it did, taken back) by somebody who may give it. */
export interface Answered { deed: Deed; back: boolean }
export function answered(here: Here, who: string, { of, item, now }: Change): Answered | null {
  const deed = of === 'deed' ? here.one('deed', item) : undefined, state = (now as Deed | null)?.state
  if (!deed) return null
  return deed.state === 'asks' && state === 'done' && mayAnswer(here, who, deed) && !ownersPrice(here, who, deed) ? { deed, back: false } : deed.state === 'done' && state === 'back' && (deed.by === who || mayAnswer(here, who, deed)) ? { deed, back: true } : null
}
/** Is this edit one of those the agent asked for, and nothing more? */
export function carries(said: Answered, who: string, of: Kind, item: string, was: Kinds[Kind] | null, next: Kinds[Kind] | null, here?: Here): boolean {
  // A step may do several things to one, like a purchase that is written down and comes in at once: it is any of those, word for word.
  return said.deed.changes.some((one) => one.of === of && one.item === item && carriesOne(said, one, who, of, item, was, next, here))
}
function carriesOne({ deed, back }: Answered, one: Answered['deed']['changes'][number], who: string, of: Kind, item: string, was: Kinds[Kind] | null, next: Kinds[Kind] | null, here?: Here): boolean {
  const then = (back ? onto(one.now, one.was, was) : onto(one.was, one.now, was)) as Kinds[Kind] | null
  if (of === 'letter' && !was && !back && then && next) { const { at, made, ...sent } = next as Letter, { at: drawn, made: _, ...asked } = then as Letter; return same(sent, asked) && made === drawn && Math.abs(at - Date.now()) < 3_600_000 }
  // Its number was taken while it waited: it has the one that is free, and no other (`proof/numbers.ts`).
  if ((of === 'order' || of === 'bill' || of === 'make') && !was && !back && then && next && here && (next as Bill).number !== (then as Bill).number && takenIn(here, deed.changes).some((free) => free.item === item && free.of === of && free.number === (next as Bill).number)) return carriesOne({ deed, back }, { ...one, now: { ...(one.now as Bill), number: (next as Bill).number } }, who, of, item, was, next)
  // With the yes to the deed goes the yes to the bill in it, and words to a customer leave at that moment.
  return same(next, then) || (of === 'turn' && !back && !!then && !!next && same({ ...next, at: 0 }, { ...then, at: 0 }) && Math.abs((next as Turn).at - Date.now()) < 3_600_000) || (of === 'bill' && !back && !!then && (next as Bill | null)?.yes?.by === who && same({ ...next, yes: undefined }, { ...then, yes: undefined }))
}
/** An edit of the agent's with somebody's yes: right when the agent may do it, or when whoever said yes may do it themselves. */
export function mayCarry(here: Here, who: string, agent: string, edit: Edit): true | string {
  if (judge(here, agent, edit) === true) return true
  const now = edit.now as Kinds['doc'] | null
  return mayWrite(here, who, now?.by === agent ? { ...edit, now: { ...now, by: who } } : edit)
}
