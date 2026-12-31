// origin: siso build. Who sees what of talent, and who may write it. A login of a talent opens their own things and nothing else: what is not named here
// is not theirs. Pure; the server's judge (`server/sight.ts`) asks it, and the pages ask the same.
import type { Bill, Booking, House, Kind, Kinds, Person, Row, Shortlist, Table, Talent, TalentPaper, TStatement } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { dayIn } from '../base/clock.ts'
import { leashOf } from '../hands/may.ts'
import { isOwner, type World } from '../base/line.ts'
import { doneOf, list } from '../fields/values.ts'
import { clashOf, goodSpan, isClear } from './dates.ts'
import { checkSeen } from '../pay/seen.ts'
import { goodMoney, isBps, isMade, isOf, isSent, linesFor, mayStep, openNetOf, splitFrom, statementId } from './shares.ts'

export const isTalent = (me: Person | undefined): me is Person & { talent: string } => !!me?.talent
export const loginOf = (here: World, talent: string) => here.all('person').find((one) => one.talent === talent && !one.left)
const works = (me: Person) => me.access !== 'guest' && !me.left && !me.talent
/** The money of a talent: the owners, whoever looks after them, whoever keeps the books (`raised`), and an agent that may at least ask about money. */
export const seesMoney = (me: Person | undefined, talent: Pick<Talent, 'keeper'> | undefined, raised = false) => !!me && works(me) && (me.agent ? leashOf(me, 'money') !== 'never' : isOwner(me) || raised || (!!talent?.keeper && talent.keeper === me.id))
/** Their own name: the owners and whoever looks after them. An agent works with the name they work under. */
const seesReal = (me: Person, talent: Talent) => isOwner(me) || (!me.agent && talent.keeper === me.id)
const mayPast = (me: Person, talent: Talent | undefined) => !me.agent && (isOwner(me) || (!!talent?.keeper && talent.keeper === me.id))

const nameField = (table: Table) => table.fields.find((one) => one.type === 'text') ?? table.fields[0]
/** What of a task somebody outside sees: what it is, by when, and whether it is done. */
function taskFields(table: Table): Set<string> {
  const done = doneOf(table)?.field, due = table.fields.find((one) => one.type === 'date' && one.due) ?? table.fields.filter((one) => one.type === 'date').at(-1)
  return new Set([nameField(table), table.fields.find((one) => one.type === 'person'), due, done].flatMap((one) => (one ? [one.id] : [])))
}
const isTasks = (table: Table | undefined): table is Table => !!table && !!doneOf(table) && table.fields.some((one) => one.type === 'person')
const isTheirTask = (here: World, me: Person, row: Row) => { const table = here.one('table', row.table), who = isTasks(table) ? table.fields.find((one) => one.type === 'person') : undefined; return !!who && !row.bin && list(row.values[who.id]).includes(me.id) }

/** All a talent sees of the business. */
export function talentSees(here: World, me: Person & { talent: string }, of: Kind, item: Kinds[Kind]): boolean {
  const own = here.one('talent', me.talent)
  switch (of) {
    case 'house': return true
    case 'person': return (item as Person).id === me.id || (!!own?.keeper && (item as Person).id === own.keeper)
    case 'talent': return (item as Talent).id === me.talent
    case 'booking': return (item as Booking).talent === me.talent
    case 'tstatement': return (item as TStatement).talent === me.talent && isSent(item as TStatement)
    case 'bill': return here.all('booking').some((one) => one.talent === me.talent && one.toTalent === (item as Bill).id)
    case 'file': { const { id, by } = item as Kinds['file'], ref = `kept:${id}`; return by === me.id || !!own && (own.photo === ref || !!own.photos?.includes(ref) || own.papers.some((one) => one.file === id) || !!own.works?.some((one) => one.file === id)) }
    case 'notice': return (item as Kinds['notice']).to === me.id
    case 'table': return isTasks(item as Table) && here.all('row').some((row) => row.table === (item as Table).id && isTheirTask(here, me, row))
    case 'row': return isTheirTask(here, me, item as Row)
    default: return false
  }
}
const pick = <T extends object>(some: Partial<T>, keys: (keyof T)[]): Partial<T> => Object.fromEntries(Object.entries(some).filter(([key]) => (keys as string[]).includes(key))) as Partial<T>
const drop = <T extends object>(some: Partial<T>, keys: (keyof T)[]): Partial<T> => Object.fromEntries(Object.entries(some).filter(([key]) => !(keys as string[]).includes(key))) as Partial<T>
const HOUSE: (keyof House)[] = ['id', 'name', 'mark', 'logo', 'line', 'look', 'mode', 'currency', 'zone', 'lang', 'ground', 'frame', 'places', 'me']
/** What stands on it for them: no note, no name of who wrote it, and nothing the house earns beside the split. */
export function forTalent(here: World, me: Person & { talent: string }, of: Kind, item: Kinds[Kind], some: Partial<Kinds[Kind]>): Partial<Kinds[Kind]> {
  if (of === 'house') return pick(some as Partial<House>, HOUSE)
  if (of === 'person') return (item as Person).id === me.id ? some : pick(some as Partial<Person>, ['id', 'name', 'role', 'photo', 'phone', 'email', 'access', 'team', 'presence'])
  if (of === 'talent') return drop(some as Partial<Talent>, ['notes'])
  if (of === 'booking') return drop(some as Partial<Booking>, ['note', 'extra', 'toClient', 'row'])
  if (of === 'bill') return pick(some as Partial<Bill>, ['id', 'way', 'who', 'lines', 'tax', 'currency', 'sent', 'due', 'state', 'paid', 'by', 'at', 'number'])
  if (of === 'table') { const keep = taskFields(item as Table), { fields } = some as Partial<Table>; return { ...pick(some as Partial<Table>, ['id', 'name', 'icon', 'order', 'by', 'at', 'use']), ...(fields ? { fields: fields.filter((one) => keep.has(one.id)) } : {}), views: [] } as Partial<Table> }
  if (of === 'row') { const table = here.one('table', (item as Row).table), keep = table ? taskFields(table) : new Set<string>(), { values } = some as Partial<Row>; return { ...pick(some as Partial<Row>, ['id', 'table', 'order', 'by', 'at', 'made']), ...(values ? { values: Object.fromEntries(Object.entries(values).filter(([field]) => keep.has(field))) } : {}) } }
  return some
}
/** What somebody who works here sees of it: the names and the days are for everybody, the money and their own name are not. */
export function forStaff<T>(here: World, me: Person | undefined, of: Kind, item: Kinds[Kind], some: T, raised: boolean): T {
  if (of === 'talent') { const one = item as Talent, away: (keyof Talent)[] = [...(seesMoney(me, one, raised) ? [] : ['splits' as const]), ...(me && seesReal(me, one) ? [] : ['real' as const])]; return (away.length ? { ...drop(some as Partial<Talent>, away), ...('splits' in (some as object) && away.includes('splits') ? { splits: [] } : {}) } : some) as T }
  if (of === 'booking' && !seesMoney(me, here.one('talent', (item as Booking).talent), raised)) { const left = drop(some as Partial<Booking>, ['extra', 'bps', 'toClient', 'toTalent', 'pays']); return { ...left, ...('fee' in left ? { fee: 0 } : {}), ...('costs' in left ? { costs: 0 } : {}) } as T }
  return some
}

export type NoTalent = 'gone' | 'guest' | 'theirs' | 'owner' | 'fixed' | 'agent' | 'name' | 'server' | 'unfilled' | 'recount' | 'first' | 'agreed'
type Said = true | NoTalent
const changed = (was: object, now: object) => [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((key) => !same((was as Record<string, unknown>)[key], (now as Record<string, unknown>)[key]))
const only = (was: object, now: object, keys: string[]) => changed(was, now).every((key) => keys.includes(key))
const sameBut = (was: readonly { id: string }[], now: readonly { id: string }[], may: (was: never, now: never) => boolean) => was.length === now.length && was.every((one, n) => same(one, now[n]) || (one.id === now[n]!.id && may(one as never, now[n] as never)))
const signs = (me: Person) => (was: TalentPaper, now: TalentPaper) => only(was, now, ['signed']) && !!was.signs && !was.signed && now.signed?.by === me.id && now.signed.name.trim().length > 1

/** What a talent may do by themselves: say when they are not free, sign, send files, read, ask, say "I paid", tick their own tasks. */
export function talentWrites(here: World, me: Person & { talent: string }, of: Kind, was: Kinds[Kind] | null, now: Kinds[Kind] | null): Said {
  if (of === 'talent') { const a = was as Talent | null, z = now as Talent | null; return !!a && !!z && a.id === me.talent && only(a, z, ['off', 'zone', 'papers']) && (z.off ?? []).every((day) => goodSpan({ from: day, until: day })) && (z.off?.length ?? 0) <= 730 && sameBut(a.papers, z.papers, signs(me)) || 'theirs' }
  if (of === 'person') return !!was && !!now && now.id === me.id && only(was, now, ['phone', 'photo', 'zone', 'presence', 'toured']) || 'theirs'
  if (of === 'file') { const a = was as Kinds['file'] | null, z = now as Kinds['file'] | null; return !z ? 'fixed' : z.by !== me.id ? 'name' : (a ? only(a, z, ['name', 'bin']) : !z.of && z.folder === null) || 'fixed' }
  if (of === 'notice') { const a = was as Kinds['notice'] | null, z = now as Kinds['notice'] | null; return a ? (a.to === me.id && (!z || only(a, z, ['read']))) || 'theirs' : (!!z && z.by === me.id && !z.via && !z.alarm && (z.to === here.one('talent', me.talent)?.keeper || isOwner(here.one('person', z.to)))) || 'theirs' }
  if (of === 'tstatement') { const a = was as TStatement | null, z = now as TStatement | null; return !!a && !!z && only(a, z, ['steps']) ? steps(me, a, z, 'them') : 'theirs' }
  if (of === 'row') { const table = here.one('table', (was as Row | null)?.table), done = table && doneOf(table)?.field; return !!was && !!now && !!done && only(was, now, ['values', 'by', 'at', 'done', 'way']) && changed((was as Row).values, (now as Row).values).every((field) => field === done.id) || 'guest' }
  return 'guest'
}
/** They were never shown the rest of a task, so all of it stays as it is but for whether it is done. */
export function ticked(here: World, was: Row, now: Row): Row { const table = here.one('table', was.table), done = table && doneOf(table)?.field; return done ? { ...was, by: now.by, at: now.at, values: { ...was.values, [done.id]: now.values[done.id] } } : was }

function steps(me: Person, was: TStatement | null, now: TStatement, side: 'house' | 'them'): Said {
  const had = was?.steps ?? [], more = now.steps.slice(had.length)
  if (!same(had, now.steps.slice(0, had.length))) return 'fixed'
  let at = { ...now, steps: had }
  for (const one of more) { if (one.by !== me.id) return 'name'; if (!mayStep(at, one.to, side)) return 'fixed'; if ((one.to === 'asked' || one.to === 'answered') && !one.words?.trim()) return 'unfilled'; at = { ...at, steps: [...at.steps, one] } }
  return true
}
/** Whoever works here. `raised`: they keep the books. */
export function staffWrites(here: World, me: Person, of: 'talent' | 'booking' | 'shortlist' | 'tstatement', before: Kinds[Kind] | null, after: Kinds[Kind] | null, raised: boolean, now = Date.now()): Said {
  if (!works(me)) return 'guest'
  const today = dayIn(now, here.one('house', 'house')?.zone ?? 'UTC')
  if (before && after && ((before as Talent).by !== (after as Talent).by || (before as Talent).at !== (after as Talent).at)) return 'fixed'
  if (!before && (after as Talent).by !== me.id) return 'name'
  if (of === 'talent') {
    const a = before as Talent | null, z = after as Talent | null
    // Whoever worked once stays in the books; whoever leaves is `left`.
    if (!z) return here.all('booking').some((one) => one.talent === a!.id) ? 'fixed' : isOwner(me) || a!.by === me.id || 'owner'
    if (!z.stage.trim()) return 'unfilled'
    if (!same(a?.splits ?? [], z.splits)) {
      if (me.agent) return 'agent'
      if (a && !seesMoney(me, a, raised)) return 'owner'
      const had = a?.splits ?? [], from = a && splitFrom(a.id, here.all('tstatement')), gone = had.filter((one) => !z.splits.some((each) => same(each, one))), fresh = z.splits.filter((one) => !had.some((each) => same(each, one)))
      if (gone.some((one) => one.from <= today || (from && one.from < from))) return 'fixed'
      if (fresh.some((one) => !isBps(one.bps) || !goodSpan({ from: one.from, until: one.from }))) return 'unfilled'
      if (fresh.some((one) => one.by !== me.id)) return 'name'
      if (from && fresh.some((one) => one.from < from)) return 'agreed'
    }
    if (a && !same(a.real, z.real) && !seesReal(me, a)) return 'owner'
    if (a && a.keeper !== z.keeper && !isOwner(me) && a.keeper !== me.id) return 'owner'
    if (a && me.agent && a.state !== z.state && z.state === 'left') return 'agent'
    for (const paper of a?.papers ?? []) { const next = z.papers.find((one) => one.id === paper.id); if (paper.signed && !same(paper, next)) return 'fixed' }
    // On paper somebody else can sign for nobody: it is written down with the paper itself.
    for (const paper of z.papers) if (paper.signed && !a?.papers.find((one) => one.id === paper.id)?.signed && (me.agent || paper.signed.by !== me.id || !paper.file)) return me.agent ? 'agent' : 'unfilled'
    return true
  }
  if (of === 'booking') {
    const a = before as Booking | null, z = after as Booking | null, bill = (id: string | undefined) => here.one('bill', id), talent = here.one('talent', (z ?? a)!.talent)
    if (!z) return a!.toClient || a!.toTalent ? 'fixed' : a!.by === me.id || isOwner(me) || 'owner'
    if (!talent) return 'gone'
    if (!goodSpan(z) || !goodMoney(z) || !(z.title.trim() || z.client.trim())) return 'unfilled'
    if (a && a.talent !== z.talent) return 'fixed'
    const money = a ? changed(a, z).some((key) => ['fee', 'extra', 'costs', 'currency', 'bps', 'pays', 'toClient', 'toTalent'].includes(key)) : !!(z.fee || z.extra || z.costs || z.bps !== undefined || z.toClient || z.toTalent)
    if (money && me.agent) return 'agent'
    if (a && money && !seesMoney(me, talent, raised)) return 'owner'
    if (a && isMade(a, bill) && changed(a, z).some((key) => ['fee', 'extra', 'costs', 'currency', 'bps', 'pays', 'from', 'until'].includes(key))) return 'fixed'
    // Sure over somebody's earlier hold, or over days that are taken, is for whoever looks after them.
    if (z.state === 'sure' && (a?.state !== 'sure' || a.from !== z.from || a.until !== z.until)) { if (me.agent) return 'agent'; if (!mayPast(me, talent) && !isClear(clashOf(talent, z, here.all('booking'), now))) return 'first' }
    return true
  }
  if (of === 'shortlist') {
    const a = before as Shortlist | null, z = after as Shortlist | null
    if (!z) return 'fixed'
    if (!a ? z.liked || z.said || z.answered : changed(a, z).some((key) => ['liked', 'said', 'answered'].includes(key))) return 'server'
    return (a && a.key !== z.key ? 'fixed' : (z.talents.length > 0 && z.talents.length <= 40 && goodSpan({ from: z.until, until: z.until })) || 'unfilled')
  }
  const a = before as TStatement | null, z = after as TStatement | null, talent = here.one('talent', (z ?? a)!.talent)
  if (!z) return isSent(a!) ? 'fixed' : a!.by === me.id || isOwner(me) || 'owner'
  if (!talent || z.id !== statementId(z.talent, z.month, z.currency) || (a && a.id !== z.id)) return 'fixed'
  if (!seesMoney(me, talent, raised)) return 'owner'
  if (a && isSent(a) && !same(a.lines, z.lines)) return 'fixed'
  if (me.agent && z.steps.length > (a?.steps.length ?? 0)) return 'agent'
  if (isSent(z) && !(a && isSent(a)) && !same(z.lines, linesFor(talent, z.month, z.currency, here.all('booking'), here.all('tstatement'), (id) => here.one('bill', id), today))) return 'recount'
  if (a) {
    const added = z.steps.slice(a.steps.length)
    for (const step of added) if (step.to === 'settled' && step.seen !== undefined && !checkSeen(step.seen, openNetOf(here, a)).ok) return 'recount'
  }
  return steps(me, a, z, 'house')
}
/** Whose turn it is with a statement. */
export const waitsForHouse = (one: TStatement) => ['asked', 'claimed'].includes(isOf(one))
