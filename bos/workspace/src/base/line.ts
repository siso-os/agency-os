// origin: siso build. Who answers to whom, and what follows from it. There is no list of levels: whoever has people under them is
// their manager, and an owner is above everybody. No page here, so a server asks the same questions before it writes (`refused.ts`).
import type { Bill, House, Kind, Kinds, Person } from './model.ts'
import { billSum } from './bill-sum.ts'
import { digits, samePhone } from './phones.ts'
import { inHeap } from './teams.ts'

/** What is asked here: a box is one, and so is what a server has at hand (`person`, `leave`, `house`). */
export interface World { all<K extends Kind>(of: K): Kinds[K][]; one<K extends Kind>(of: K, id: string | null | undefined): Kinds[K] | undefined }

export const isOwner = (one: Person | null | undefined) => one?.access === 'owner' && !one.left && !one.agent
/** Active staff member holding a role flagged `deputy: true`. Never an owner, agent, guest, or departed user. */
export const isDeputy = (here: Pick<World, 'one'>, one: Person | null | undefined): boolean =>
  !!one && works(one) && !isOwner(one) && !!one.roles?.some((id) => here.one('role', id)?.deputy === true)
export const isDeputyOrOwner = (here: Pick<World, 'one'>, one: Person | null | undefined): boolean =>
  isOwner(one) || isDeputy(here, one)
/** Whether this shop names anybody who acts without a second person (`sellingPolicy.alone`). */
export const namesAlone = (here: Pick<World, 'one'>): boolean => !!here.one('house', 'house')?.sellingPolicy?.alone?.length
/** One of those: an owner where it says `owner`, or whoever holds a role it names. Never an agent, nor somebody who left. */
export const isAlone = (here: Pick<World, 'one'>, one: Person | null | undefined): boolean =>
  !!one && works(one) && !!here.one('house', 'house')?.sellingPolicy?.alone?.some((id) => (id === 'owner' ? isOwner(one) : !!one.roles?.includes(id) && !!here.one('role', id)))
/** Who puts the stock right from a count, and says yes to one that was handed in: an owner, and whoever the shop lets act alone. */
export const putsStockRight = (here: Pick<World, 'one'>, one: Person | null | undefined): boolean => isOwner(one) || isAlone(here, one)
/** "0944 000 201" is "+84 944 000 201" as it is dialled at home. */
const atHome = (a: string, z: string) => { const [short, long] = [a, z].map((one) => digits(one).replace(/^0+/, '')).sort((x, y) => x.length - y.length) as [string, string]; return short.length >= 8 && long.endsWith(short) }
/** One person with two logins: the same email or the same phone. Who gives their second login another address and another number is not found out here. */
export function samePerson(a: Person | null | undefined, z: Person | null | undefined): boolean {
  if (!a || !z) return false
  if (a.id === z.id) return true
  const mail = (one: Person) => one.email?.trim().toLowerCase().replace(/\+[^@]*(?=@)/, '')
  return !a.agent && !z.agent && ((!!mail(a) && mail(a) === mail(z)) || (!!a.phone && !!z.phone && (samePhone(a.phone, z.phone) || atHome(a.phone, z.phone))))
}
/** Whether this business asks this person for a second step when signing in. Agents keep their own keys. */
export function needsStep(house: Pick<House, 'twoStep'> | undefined, person: Pick<Person, 'agent' | 'left' | 'access' | 'roles'> | undefined): boolean {
  const rule = house?.twoStep
  if (!rule || !person || person.agent || person.left) return false
  if (rule === 'all') return true
  return rule.roles.includes(person.access) || (person.roles ?? []).some((id) => rule.roles.includes(id))
}
/** Somebody people can answer to: here still, and neither an agent nor a guest. */
const leads = (one: Person | undefined): one is Person => !!one && !one.left && !one.agent && one.access !== 'guest'
export const works = (one: Person) => !one.left && !one.agent && one.access !== 'guest'

export interface Line {
  /** Whom each really answers to: past those who left, and nobody when it goes round in a circle. */
  boss: Map<string, string>
  under: Map<string, Person[]>
  /** They answer to each other in a circle. */
  loops: Set<string>
  /** Whoever they answered to is not there. */
  gaps: Set<string>
}
const kept = new WeakMap<Person[], Line>()
/** Worked out once for each list of people: the box hands out the same list until somebody changes. */
export function lineOf(people: Person[]): Line {
  const had = kept.get(people)
  if (had) return had
  const by = new Map(people.map((one) => [one.id, one])), line: Line = { boss: new Map(), under: new Map(), loops: new Set(), gaps: new Set() }, seen = new Map<string, number>()
  people.forEach((first, n) => {
    const way: string[] = []
    let at: Person | undefined = first
    while (at && !seen.has(at.id)) { seen.set(at.id, n); way.push(at.id); at = at.boss ? by.get(at.boss) : undefined }
    if (at && seen.get(at.id) === n) for (const id of way.slice(way.indexOf(at.id))) line.loops.add(id)
  })
  for (const one of people) {
    if (!one.boss || line.loops.has(one.id)) continue
    if (!leads(by.get(one.boss))) line.gaps.add(one.id)
    let at = by.get(one.boss)
    for (let n = 0; at && !works(at) && n < people.length; n++) at = line.loops.has(at.id) || !at.boss ? undefined : by.get(at.boss)
    if (!at) continue
    line.boss.set(one.id, at.id)
    if (!one.left) { const heap = line.under.get(at.id); if (heap) heap.push(one); else line.under.set(at.id, [one]) }
  }
  kept.set(people, line)
  return line
}
/** Whom a question of somebody's is put to. Never themselves; two owners answer each other what was asked before they could say so on their own. */
export const waitsWith = (box: World, me: string, who: string, what: What) => me !== who && (answers(box, who, what).includes(me) || (isOwner(box.one('person', who)) && isOwner(box.one('person', me))))
/** Everybody above, the nearest first. */
export function above(box: World, who: string): Person[] {
  const { boss } = lineOf(box.all('person')), out: Person[] = []
  for (let at = boss.get(who); at; at = boss.get(at)) out.push(box.one('person', at)!)
  return out
}
export const under = (box: World, who: string): Person[] => lineOf(box.all('person')).under.get(who) ?? []
/** Everybody below, level by level. */
export function below(box: World, who: string): Person[] { const out = [...under(box, who)]; for (let n = 0; n < out.length; n++) out.push(...under(box, out[n]!.id)); return out }
export const isAbove = (box: World, who: string, other: string) => above(box, other).some((one) => one.id === who)
export const manages = (box: World, who: string) => under(box, who).some((one) => !one.agent)

const dayOf = (now: number) => { const at = new Date(now); return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}` }
/** Until when somebody is away, and who covers for them: said on their page, or days off that were agreed. */
export function awayNow(box: World, one: Person, now = Date.now()): { until: string; cover?: string } | undefined {
  const day = dayOf(now), all = [...(one.away && one.away.until >= day ? [one.away] : []), ...box.all('leave').filter((off) => off.who === one.id && off.state === 'yes' && off.from <= day && off.until >= day)]
  return all.length ? { until: all.map((off) => off.until).sort().at(-1)!, cover: all.find((off) => off.cover)?.cover } : undefined
}

/** `pay`: an amount in cents, in that money. */
export type What = 'off' | 'week' | 'deed' | { pay: number; in: string }
/** `among`: those of a payment run are weighed together, so a large sum is not made small by asking for it in parts. */
export const payOf = (bill: Bill, among?: Pick<World, 'all'>): What => ({ pay: bill.run && among ? inRun(among, bill).reduce((n, one) => n + billSum(one).all, 0) : billSum(bill).all, in: bill.currency })
/** All of the run a bill is in, itself among them: asked for by one person in one go, and not taken back. */
export const inRun = (world: Pick<World, 'all'>, bill: Bill): Bill[] => (bill.run ? world.all('bill').filter((one) => one.id === bill.id || (one.run === bill.run && one.by === bill.by && one.currency === bill.currency && one.state !== 'void')) : [bill])
const over = (box: World, what: What) => { if (typeof what === 'string') return false; const house = box.one('house', 'house'); return house?.upTo === undefined || what.in !== house.currency || what.pay > house.upTo }
/** The one to ask in somebody's place: themselves while they are here, else who covers for them. `not` never stands in for their own boss. */
export function standsFor(box: World, one: Person, now = Date.now(), not?: string): string | undefined {
  const away = awayNow(box, one, now), cover = away ? box.one('person', away.cover) : undefined
  return !away ? one.id : leads(cover) && cover.id !== not && !awayNow(box, cover, now) ? cover.id : undefined
}
/** Whom the house sends this to, themselves left out: nobody when it says nothing, or when nobody of them is here. */
function sentTo(box: World, who: string, what: What, now: number): string[] {
  const { goes, currency } = box.one('house', 'house') ?? {}, to = what === 'off' || what === 'week' ? goes?.[what] : typeof what === 'object' && goes?.pay && (goes.pay.over === undefined || what.in !== currency || what.pay > goes.pay.over) ? goes.pay.who : undefined
  return to?.length ? [...new Set(inHeap(box, to).flatMap((id) => { const one = box.one('person', id); return one && works(one) && id !== who ? standsFor(box, one, now, who) ?? [] : [] }))] : []
}
/** Whose yes it takes: the nearest boss who is here, or who covers for them; then further up; an owner in the end. Never your own,
 *  except an owner's. Several only where any owner will do. */
export function answers(box: World, who: string, what: What, now = Date.now()): string[] {
  if (isOwner(box.one('person', who))) return [who]
  const sent = sentTo(box, who, what, now)
  if (sent.length) return sent
  const large = over(box, what), here = (one: Person) => { const id = standsFor(box, one, now, who); return id === one.id || !large || isOwner(box.one('person', id)) ? id : undefined }
  for (const one of above(box, who)) { const found = large && !isOwner(one) ? undefined : here(one); if (found) return [found] }
  const owners = box.all('person').filter((one) => isOwner(one)), there = owners.filter((one) => !awayNow(box, one, now)).map((one) => one.id)
  const deputies = typeof what === 'object' && 'pay' in what
    ? box.all('person').filter((one) => isDeputy(box, one) && one.id !== who && !samePerson(one, box.one('person', who)) && !awayNow(box, one, now)).map((one) => one.id)
    : []
  if (there.length || deputies.length) return [...new Set([...there, ...deputies])]
  const covers = owners.map(here).filter((one) => one !== undefined)
  return covers.length ? [...new Set(covers)] : owners.map((one) => one.id)
}
/** May this one say yes? Whoever it waits for, and anybody above them. */
export function mayAnswerFor(box: World, me: string, who: string, what: What, now = Date.now()): boolean {
  if (isOwner(box.one('person', me))) return true
  if (typeof what === 'object' && 'pay' in what && isDeputy(box, box.one('person', me)) && me !== who && !samePerson(box.one('person', me), box.one('person', who))) return true
  const sent = sentTo(box, who, what, now)
  if (sent.length) return sent.includes(me)
  return me !== who && ((!over(box, what) && isAbove(box, me, who)) || answers(box, who, what, now).includes(me))
}

/** What else the line decides. `access` and an agent's limits: an owner. `leave`, `away`, `switch` (an agent on and off): also whoever is above them. */
export function may(box: World, me: string, what: 'access' | 'limits' | 'leave' | 'away' | 'switch', who: string): boolean {
  if (what === 'leave' && isLast(box, who)) return false
  if (isOwner(box.one('person', me))) return true
  return what === 'away' && me === who ? true : what !== 'access' && what !== 'limits' && isAbove(box, me, who)
}
/** The only owner there is. Somebody has to be left who can put things right. */
export const isLast = (box: World, who: string) => isOwner(box.one('person', who)) && !box.all('person').some((one) => one.id !== who && isOwner(one))
export type Stop = 'self' | 'loop' | 'gone' | 'rights'
/** Why somebody cannot be put under this boss by this person; nothing when they can. */
export function stops(box: World, me: string, who: string, boss: string | undefined): Stop | undefined {
  const one = box.one('person', who), to = boss ? box.one('person', boss) : undefined
  if (boss === who) return 'self'
  if (!one || (boss && !leads(to))) return 'gone'
  // Along what is written down, not along the line: a circle that would close through somebody who left is one too.
  const been = new Set<string>()
  for (let at = to; at && !been.has(at.id); at = box.one('person', at.boss)) { if (at.id === who) return 'loop'; been.add(at.id) }
  if (isOwner(box.one('person', me))) return
  const mine = isAbove(box, me, who) || (manages(box, me) && !isOwner(one) && !lineOf(box.all('person')).boss.has(who))
  return mine && me !== who && (!boss || boss === me || isAbove(box, me, boss)) ? undefined : 'rights'
}
