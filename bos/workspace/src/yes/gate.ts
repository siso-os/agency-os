// origin: siso build. What needs somebody's yes before it happens: a sentence an owner writes down (`Gate`). An edit that meets one is
// not made; it is kept as a deed that asks, and made when enough people have said yes. Pure: the server and a browser ask the same here.
import { onto, same, stands } from '../base/merge.ts'
import { newId, type Bill, type Change, type Deed, type Gate, type Kind, type Kinds, type Odd, type Order, type Payment, type Person, type Row } from '../base/model.ts'
import { billSum } from '../money/sums.ts'
import { maySecond, overCounter, reversalsIn } from '../order-rules/acts.ts'
import { wasPromised } from '../order-rules/api.ts'
import { needsJoinApproval } from '../customers/financial.ts'
import { answers, isAbove, isAlone, isDeputyOrOwner, isOwner, namesAlone, samePerson, works, type World } from '../base/line.ts'
import { inHeap, named } from '../base/teams.ts'
import { fits } from '../fields/values.ts'
import type { Box } from '../base/box.ts'
import { overLimit } from '../debts/limit.ts'
import { mustLook } from '../care/last.ts'
import { leadsOf } from '../care/who.ts'
import { mayAgree, swingsIn } from '../prices/door.ts'
import { carriesAll } from '../roles/api.ts'

/** One edit with the whole thing before and after it. */
export type Whole = Pick<Change, 'id' | 'of' | 'item' | 'was' | 'now' | 'by' | 'at'>

/** Large enough to ask. In other money nobody can say, so it is. */
const isOver = (world: World, gate: Gate, sum: number, currency: string) => gate.over === undefined || currency !== world.one('house', 'house')?.currency || sum > gate.over
type Edit = Pick<Whole, 'of' | 'item' | 'was' | 'now'>
// Count a refund once, including while a pending request is being approved.
// Invoices from the same order share its allowance.
function refundOver(world: World, gate: Gate, one: Payment, step: Edit[]) {
  const orderOf = (p: Payment) => p.order ?? world.one('bill', p.bill)?.order
  const order = orderOf(one)
  if (isOver(world, gate, one.amount, one.currency)) return true
  if (!order && !one.bill) return false
  const seen = new Set([one.id])
  let total = one.amount
  const add = (p: Payment) => {
    if (p.dir !== 'back' || seen.has(p.id) || (order ? orderOf(p) !== order : p.bill !== one.bill)) return false
    seen.add(p.id)
    total += p.amount
    return isOver(world, gate, total, p.currency)
  }
  const more = (c: Edit) => c.of === 'payment' && !c.was && !!c.now && add(c.now as Payment)
  return step.some(more) || world.all('payment').some(add) || world.all('deed').some(d => d.state === 'asks' && d.changes.some(more))
}
/** Does this edit do what the sentence is about? */
export function meets(world: World, gate: Gate, { of, item, was, now }: Edit, step: Edit[] = []): boolean {
  // Whoever takes a rule away, or makes it weaker, does what the rule was for.
  if (of === 'gate') return item === gate.id && !!was
  if (gate.on === 'rights') { const a = was as Person | null, z = now as Person | null; return of === 'role' || (of === 'person' && !!z && !z.agent && ((a ? a.access !== z.access : z.access !== 'guest') || !same(a?.roles, z.roles)) && z.access !== 'guest') }
  if (gate.on === 'refund') { const one = now as Payment | null; return of === 'payment' && !was && one?.dir === 'back' && refundOver(world, gate, one, step) }
  // Made a draft again, it is still an order somebody was promised.
  if (gate.on === 'off') { const a = was as Order | null, z = now as Order | null; return of === 'order' && !!a && a.state !== 'cancelled' && wasPromised(a) && (!z || z.state === 'cancelled') }
  if (gate.on === 'send' || gate.on === 'cancel') {
    const a = was as Bill | null, z = now as Bill | null
    // What a bank wrote by itself, like interest, has no number and went to nobody.
    if (of !== 'bill' || (z ?? a)!.way !== 'in' || (!!(z ?? a)!.heap && !(z ?? a)!.number && [a, z].every((one) => !one || one.state === 'paid' || one.state === 'void'))) return false
    if (gate.on === 'cancel') return !!a && a.state !== 'draft' && (!z || (z.state === 'void' && a.state !== 'void'))
    return !!z && z.state !== 'draft' && (!a || a.state === 'draft') && isOver(world, gate, billSum(z).all, z.currency)
  }
  const a = was as Row | null, z = now as Row | null, table = of === 'row' ? world.one('table', (z ?? a)!.table) : undefined
  if (!table || table.id !== gate.table) return false
  const gone = !!a && !a.bin && (!z || !!z.bin), fresh = !!z && !z.bin && (!a || !!a.bin)
  if (gate.does === 'gone') return gone && (!gate.tests?.length || fits(world as Box, table, a, gate.tests))
  if (gate.does === 'new') return fresh && (!gate.tests?.length || fits(world as Box, table, z, gate.tests))
  return !!a && !!z && !gone && !fresh && table.fields.some((field) => (!gate.fields?.length || gate.fields.includes(field.id)) && !same(a.values[field.id], z.values[field.id])) && (!gate.tests?.length || fits(world as Box, table, z, gate.tests))
}
/** Two customers put together with what was bought or is owed: the debt of one becomes the debt of the other. No owner has to write a sentence for it. */
export const JOINS = 'joins'
const isJoined = (one: Pick<Whole, 'of' | 'was' | 'now'>) => one.of === 'row' && !!(one.now as Row | null)?.joined && !(one.was as Row | null)?.joined
export const isJoin = (step: Pick<Whole, 'of' | 'was' | 'now'>[]) => step.some(isJoined)
export const joinsMoney = (step: Pick<Whole, 'of' | 'was' | 'now'>[]) => isJoin(step) && step.some((one) => (one.of === 'order' || one.of === 'bill') && !!one.was && !!one.now && (one.was as Order | Bill).row !== (one.now as Order | Bill).row)
/** More on credit than somebody may owe, or a higher limit for them. That holds in every business that wrote a limit down. */
export const CREDIT = 'credit'
/** Words on their way out that may hold something private: somebody who leads that looks first (`care/last.ts`). */
export const CARE = 'care'
/** Money or goods that go back to a customer, a second person looks, in every business and whoever asks (`order-rules/acts.ts`). Over the counter only what is a bank transfer or more cash than the shop lets one person give back. */
export const REVERSAL = 'reversal'
/** What a thing costs moves by more than one person may move it, wherever it is typed (`prices/swing.ts`). */
export const COST = 'cost'
/** A yes to it is only said where what the thing cost and what it would cost both stand: on its own page under Approvals. */
export const toBeRead = (deed: Pick<Deed, 'gates'>): boolean => !!deed.gates?.includes(COST)
/** Nobody says yes to their own there, an owner neither. */
const isStrict = (world: World, id: string) => id === REVERSAL || id === COST || !!world.one('gate', id)?.noSelf
/** Whose act it is: whoever wrote it, and for an agent also whoever it works for and whoever gave it this work. */
function actsAs(world: World, by: string, job?: string): Set<string> {
  const all = new Set([by])
  for (let one = world.one('person', by); one?.agent && one.boss && !all.has(one.boss); one = world.one('person', one.boss)) all.add(one.boss)
  const gave = world.one('person', by)?.agent ? world.one('job', job)?.by : undefined
  if (gave) all.add(gave)
  // Their other login is the same person (`samePerson`).
  const mine = [...all].flatMap((id) => world.one('person', id) ?? [])
  for (const one of world.all('person')) if (!all.has(one.id) && mine.some((each) => samePerson(each, one))) all.add(one.id)
  return all
}
/** May this one say yes under this sentence, to something `by` wants? An owner always may, except to their own where the sentence says so (`noSelf`). */
export const maySay = (world: World, gate: Gate, who: string, by: string, job?: string): boolean => {
  const me = world.one('person', who)
  if (gate.noSelf && actsAs(world, by, job).has(who)) return false
  if (gate.approveBy) {
    const requester = world.one('person', by)
    if (isOwner(me)) return !(requester?.agent && requester.boss === who)
    return !!me && works(me) && !me.agent && who !== by && !(requester?.agent && requester.boss === who)
      && gate.approveBy.some(role => role === 'owner' ? isOwner(me) : !!me.roles?.includes(role) && !!world.one('role', role))
  }
  return !!me && works(me) && (isOwner(me) || (gate.who === 'above' ? isAbove(world, who, by) : gate.who !== 'owner' && named(world, gate.who, who))) }
/** The same one, or their other login. */
const alike = (world: World, a: string, z: string) => a === z || samePerson(world.one('person', a), world.one('person', z))
type Step = readonly Pick<Whole, 'of' | 'item' | 'was' | 'now'>[]
/** To two customers put together with what one of them owes: an owner or a deputy, never whoever asked for it. The yes writes all of it, so their role has to let them (one of the two pages is put away). */
const maySayJoin = (world: World, who: string, by: string, step: Step, job?: string) => { const me = world.one('person', who); return !actsAs(world, by, job).has(who) && !!me && isDeputyOrOwner(world, me) && carriesAll(world, me, step) }
/** To what goes back: somebody who works here, did not ask for it, did not write the sale and took no money for it (`maySecond`). */
function maySayBack(world: World, who: string, by: string, step: Step, job?: string): boolean {
  const me = world.one('person', who)
  // Nobody is asked whose yes the book would refuse: no sight of the sale, or a role that may not write it.
  if (!me || !carriesAll(world, me, step)) return false
  // Where the shop names who acts alone, only an owner and those say yes for others.
  return works(me) && (!namesAlone(world) || isOwner(me) || isAlone(world, me)) && !actsAs(world, by, job).has(who) && reversalsIn(world, step).every((one) => Number.isSafeInteger(one.amount) && maySecond(world, one, who, by))
}
/** To a cost: somebody else who may let one through. */
const maySayCost = (world: World, who: string, by: string, job?: string) => !actsAs(world, by, job).has(who) && mayAgree(world, who)
/** It waits only where there is somebody to ask. Who works alone is not stopped, nor whom the shop lets do it alone. */
const costMoves = (world: World, by: string, step: Step, job?: string, pressed = false) => !(pressed && isAlone(world, world.one('person', by))) && swingsIn(world, step, by).length > 0 && world.all('person').some((one) => maySayCost(world, one.id, by, job))
/** Under all of them. A sentence that is gone by now leaves it to an owner. `step`: what they would say yes to. */
export const maySayAll = (world: World, gates: string[], who: string, by: string, step: Step = [], job?: string): boolean => gates.every((id) => { const gate = world.one('gate', id); return gate ? maySay(world, gate, who, by, job) : id === REVERSAL ? maySayBack(world, who, by, step, job) : id === COST ? maySayCost(world, who, by, job) : id === JOINS ? maySayJoin(world, who, by, step, job) : id === CARE ? leadsOf(world).some((one) => one.id === who) : isOwner(world.one('person', who)) })
/** Doing it says yes to it, for whoever is asked by name. One of a team that is asked has not said so for the team while somebody else of it could. */
const saysByDoing = (world: World, gates: string[], by: string): boolean => maySayAll(world, gates, by, by) && gates.every((id) => {
  const gate = world.one('gate', id), me = world.one('person', by)
  return !gate || isOwner(me) || !Array.isArray(gate.who) || gate.who.includes(by) || !inHeap(world, gate.who).some((one) => one !== by)
})
/** Which of the owners' sentences it meets. Where only they say who may do what and there is nobody else yet, the first other one can be let in: nobody could ever say yes to it. */
const metBy = (world: World, by: string, step: Pick<Whole, 'of' | 'item' | 'was' | 'now'>[]) => world.all('gate').filter((gate) => !gate.off && step.some((one) => meets(world, gate, one, step))
  && !(gate.noSelf && gate.on === 'rights' && isOwner(world.one('person', by)) && !step.some((one) => one.of === 'gate') && !world.all('person').some((one) => maySay(world, gate, one.id, by))))
/** Somebody else works here who could be asked. */
const hasOther = (world: World, by: string, job?: string) => { const mine = actsAs(world, by, job); return world.all('person').some((one) => !one.agent && works(one) && !mine.has(one.id)) }
/** What somebody who works here alone gives back over the counter: it goes ahead, and is written down for whoever looks at the book later. */
export const aloneBack = (world: World, by: string, step: Step, job?: string): Payment[] => (hasOther(world, by, job) ? [] : overCounter(world, step))
/** Something goes back to a customer. The book of payments is only read for a step that could do that. */
const heldBack = (world: World, step: Step, by: string, job?: string) => step.some(({ of, was, now }) => (of === 'payment' ? !was && (now as Payment | null)?.dir === 'back' : of === 'order' && !!was && !!now && (((now as Order).back?.length ?? 0) > ((was as Order).back?.length ?? 0) || ((now as Order).state === 'cancelled' && (was as Order).state !== 'cancelled'))))
  && (reversalsIn(world, step).some((one) => !one.till) || (overCounter(world, step).length > 0 && hasOther(world, by, job)))
/** Whom the shop names gives back on their own word. What undoes a set-off is no money given back, and keeps its second person. */
const onOwnWord = (world: World, step: Step, by: string) => isAlone(world, world.one('person', by))
  && !step.some(({ of, was, now }) => of === 'offset' || of === 'triOffset' || (of === 'payment' && !was && (now as Payment | null)?.dir === 'back' && (now as Payment).way === 'other'))
/** `pressed`: a person did it on their own screen. Whoever does not know that leaves it out, and it waits: an app that works with an owner's sign-in comes in under the owner's name. */
const goesBack = (world: World, step: Step, by: string, job?: string, pressed = false) => heldBack(world, step, by, job) && !(pressed && onOwnWord(world, step, by))
/** Their own yes on a bill they pay. */
export const ownPays = (step: Step, by: string): Bill[] => step.flatMap(({ of, was, now }) => { const bill = of === 'bill' ? (now as Bill | null) : null; return bill?.way === 'out' && bill.by === by && bill.yes?.by === by && !same((was as Bill | null)?.yes, bill.yes) ? [bill] : [] })
/** What somebody the shop names did alone that anybody else would have waited for, each with its sum. Money back counts once for each sale, where the money went. */
export function doneAlone(world: World, by: string, step: Step): { kind: 'back' | 'void' | 'pay' | 'cost'; on: Odd['on']; cents: number; currency: string; was?: number }[] {
  if (!isAlone(world, world.one('person', by))) return []
  const all = onOwnWord(world, step, by) && heldBack(world, step, by) ? reversalsIn(world, step) : [], home = world.one('house', 'house')?.currency ?? ''
  return [
    ...all.filter((one) => one.kind === 'refund' || !all.some((each) => each.kind === 'refund' && each.sale === one.sale)).map((one) => ({ kind: one.kind === 'void' ? 'void' as const : 'back' as const, on: one.kind === 'refund' ? { of: 'payment' as const, id: one.key } : { of: 'order' as const, id: one.sale }, cents: one.amount, currency: one.currency })),
    ...ownPays(step, by).map((bill) => ({ kind: 'pay' as const, on: { of: 'bill' as const, id: bill.id }, cents: billSum(bill).all, currency: bill.currency })),
    ...(costMoves(world, by, step) ? swingsIn(world, step, by).map((one) => ({ kind: 'cost' as const, on: { of: 'row' as const, id: one.row }, cents: one.now, currency: home, was: one.was })) : []),
  ]
}
// A request with nobody able to answer it would wait forever. Check before
// either a server edit or an agent's proposal enters the approval queue.
export function missingApprover(world: World, by: string, step: Pick<Whole, 'of' | 'item' | 'was' | 'now'>[], pressed = false): string | undefined {
  if (!step.some(c => ['row','gate','person','role','order','bill','payment'].includes(c.of))) return
  // The edits of one step come here one at a time. A payment turned back with its set-off between three is asked of whoever may undo that set-off.
  const only = step.length === 1 && step[0]?.of === 'payment' && !step[0].was ? step[0].now as Payment | null : null
  const three = only?.instead === 'three' && only.turns ? world.all('triOffset').find((one) => one.state === 'done' && one.settled?.payments.includes(only.turns!)) : undefined
  if (three) step = [...step, { of: 'triOffset', item: three.id, was: three, now: { ...three, state: 'undone' } }]
  const owner = isOwner(world.one('person', by)), vi = world.one('house', 'house')?.lang === 'vi', back = goesBack(world, step, by, undefined, pressed), joins = joinsMoney(step) || needsJoinApproval(world, step)
  if (owner && !back && !joins && !world.all('gate').some(g => !g.off && g.noSelf)) return
  const met = metBy(world, by, step), gates = met.filter(g => g.approveBy)
  if (!owner && gates.length && !world.all('person').some(p => gates.every(g => (!isOwner(p) || g.approveBy?.includes('owner') || p.roles?.some(id => g.approveBy?.includes(id))) && maySay(world, g, p.id, by)))) return vi ? 'Cần một người khác có vai trò duyệt.' : 'Assign a different person to the approving role before requesting approval.'
  if (!back && !joins && !met.some(g => g.noSelf)) return
  // Whoever carries out what somebody else asked for is the second person, and needs no third.
  if (world.all('deed').some(d => d.state === 'asks' && d.by !== by && step.every(c => d.changes.some(one => one.of === c.of && one.item === c.item)))) return
  const need = needsYes(world, by, step, [], undefined, pressed)
  if (!need || world.all('person').filter(p => !alike(world, p.id, by) && maySayAll(world, need.gates, p.id, by, step)).length >= need.needs) return
  // A shop that wrote one number down for everybody has somebody to ask: say who counts as them, and what to change.
  const twins = world.all('person').filter((one) => one.id !== by && !one.left && samePerson(one, world.one('person', by)) && one.name)
  if (twins.length) { const who = twins.slice(0, 3).map((one) => one.name).join(', ') + (twins.length > 3 ? '…' : ''); return vi ? `Việc này cần một người khác duyệt. ${who} đang dùng chung số điện thoại hoặc email với bạn nên được tính là cùng một người. Nếu là người khác, hãy ghi số điện thoại và email riêng của từng người trong mục Mọi người rồi làm lại.` : `This needs a yes from somebody else. ${who} has the same phone or email as you, so counts as the same person. If they are somebody else, write down each person’s own phone and email under People, then ask again.` }
  if (back) return vi ? 'Tiền hoặc hàng trả lại cần một người khác duyệt, không phải người lập đơn hay người thu tiền. Hiện chưa có ai. Hãy thêm người đó trong mục Mọi người rồi làm lại. Hai tài khoản có cùng email hoặc số điện thoại được tính là một người.' : 'Money or goods that go back need a yes from somebody who neither wrote this sale nor took money for it, and there is nobody else yet. Add that person under People, then ask again. Two logins with the same email or phone count as one person.'
  if (joins) return vi ? 'Gộp khách có đơn hàng hoặc công nợ cần một chủ hoặc phó khác duyệt, không phải bạn, và hiện chưa có ai. Hãy thêm người đó trong mục Mọi người rồi làm lại. Hai tài khoản có cùng email hoặc số điện thoại được tính là một người.' : 'Joining customers with orders or debts needs a yes from another owner or a deputy, and there is nobody else yet. Add that person under People, then ask again. Two logins with the same email or phone count as one person.'
  return vi ? 'Quy tắc này cần người khác duyệt, không phải bạn, và hiện chưa có ai khác duyệt được. Hãy thêm người đó trong mục Mọi người và giao vai trò duyệt, rồi làm lại. Hai tài khoản có cùng email hoặc số điện thoại được tính là một người.' : 'This rule asks for a yes from somebody other than you, and nobody else here can give it. Add that person under People with the approving role, then ask again. Two logins with the same email or phone count as one person.'
}

/** Which sentences a step meets, and how many others have to say yes. Nothing when it can go ahead: whoever may say yes has said it by doing it. */
export function needsYes(world: World, by: string, step: Pick<Whole, 'of' | 'item' | 'was' | 'now'>[], said: string[] = [], job?: string, pressed = false): { gates: string[]; needs: number } | null {
  const met = metBy(world, by, step), back = goesBack(world, step, by, job, pressed)
  const joins = joinsMoney(step) || needsJoinApproval(world, step), over = !joins && overLimit(world, step)
  const warning = over && !over.raised && world.one('house', 'house')?.creditLimitMode === 'warn' && step.some(({ of, was, now }) => of === 'order' && (was as Order | null)?.from === 'trade' && (was as Order).state === 'draft' && (was as Order).row === over.row && (now as Order | null)?.state === 'confirmed' && !(now as Order).quote)
  const owe = !!over && !warning, look = !!mustLook(world, step), cost = costMoves(world, by, step, job, pressed)
  if (!met.length && !joins && !owe && !look && !back && !cost) return null
  const gates = [...met.map((one) => one.id), ...(joins ? [JOINS] : []), ...(owe ? [CREDIT] : []), ...(look ? [CARE] : []), ...(back ? [REVERSAL] : []), ...(cost ? [COST] : [])]
  // A financial join always needs somebody else, an owner or a deputy, including when the requester owns the business.
  // So does what goes back, a cost that moves far, and a sentence that lets nobody say yes to their own (`noSelf`). Whoever wants it still counts under the other sentences it meets.
  const strict = gates.filter((id) => isStrict(world, id)), loose = gates.filter((id) => !strict.includes(id)), asks = (some: string[]) => Math.max(0, ...some.map((id) => (world.one('gate', id)?.two ? 2 : 1)))
  const own = !joins && (saysByDoing(world, loose, by) || (said.includes(by) && maySayAll(world, loose, by, by, step))) ? 1 : 0, others = said.filter((who) => !alike(world, who, by) && maySayAll(world, gates, who, by, step, job)).filter((who, n, all) => all.findIndex((each) => alike(world, each, who)) === n).length
  const needs = Math.max(asks(strict), asks(loose) - own) - others
  return needs > 0 ? { gates, needs } : null
}

/** Who may answer a deed that a sentence held. Never whoever wants it, and nobody twice (except carried-over metadata-only `labelProposal` deeds, which owners may review). */
export const maySayTo = (world: World, who: string, deed: Deed): boolean => (!(deed.labelProposal && !deed.changes.length) && alike(world, deed.by, who)) ? false : !deed.yes?.some((one) => alike(world, one.by, who)) && maySayAll(world, deed.gates ?? [], who, deed.by, deed.changes, deed.job)
/** And whom it is put to: those the sentence names, or the nearest boss, before the owners who could say it too. Money back and a cost that jumped are put to
 *  the owners as well: a second owner has the button, not only whoever stands at the counter. */
export function putTo(world: World, deed: Deed): string[] {
  const all = world.all('person').filter((one) => maySayTo(world, one.id, deed)), gates = (deed.gates ?? []).flatMap((id) => world.one('gate', id) ?? []), near = gates.some((one) => one.who === 'above') ? answers(world, deed.by, 'deed') : []
  if (deed.gates?.some((id) => id === REVERSAL || id === COST)) return all.map((one) => one.id)
  const own = all.filter((one) => near.includes(one.id) || (!near.length && !isOwner(one)))
  return (own.length ? own : all).map((one) => one.id)
}
/** So many more have to say yes. */
export const left = (deed: Deed) => Math.max(0, (deed.needs ?? 1) - (deed.yes?.length ?? 0))
/** Nobody has changed the same thing since it was asked, so what was read is what would happen. A step that does several things to one, like a
 *  sale that is written down and handed over, goes on from what it did before. */
export function isFresh(world: World, deed: Deed): boolean {
  const laid = new Map<string, Change['now']>()
  return deed.changes.every((one) => { const key = `${one.of}/${one.item}`, here = laid.has(key) ? laid.get(key)! : world.one(one.of, one.item) ?? null; if (!stands(one.now, one.was, here)) return false; laid.set(key, onto(one.was, one.now, here)); return true })
}

/** What it would change is not there any more: there is nothing left to say yes to. */
export const isGone = (world: World, deed: Pick<Deed, 'changes' | 'gates' | 'state'>): boolean => deed.state === 'asks' && !!deed.gates && deed.changes.some((one) => !!one.was && !!one.now && !world.one(one.of, one.item))

/** The parts of a thing that this edit is about. */
const partsOf = ({ was, now }: Pick<Whole, 'was' | 'now'>): string[] => { const flat = (one: object | null): Record<string, unknown> => Object.fromEntries(Object.entries(one ?? {}).flatMap(([key, value]) => (key === 'values' && value ? Object.entries(value as object).map(([id, each]) => [`values/${id}`, each]) : [[key, value]]))), a = flat(was), z = flat(now); return [...new Set([...Object.keys(a), ...Object.keys(z)])].filter((key) => !['at', 'by', 'edited'].includes(key) && !same(a[key], z[key])) }
const same1 = (a: Whole, z: Whole) => { if (a.of !== z.of || a.item !== z.item) return false; const parts = partsOf(a); return partsOf(z).some((key) => parts.includes(key)) }

/** A step that waits, as the deed it is kept as. `made`: the deed an agent already wrote down for it. An older one about the same part
 *  is `old`, whoever asked it: there is one open question about a thing, and it is the last one. */
export function heldAs(world: World, by: string, step: Whole[], now: number, made?: Deed, said: string[] = [], pressed = false): { deed: Deed; old: Deed[] } | null {
  const need = needsYes(world, by, step, said, made?.job, pressed)
  if (!need) return null
  const fit = said.filter((who) => maySayAll(world, need.gates, who, by, step, made?.job)), deed: Deed = { ...(made ?? { by, at: now, tool: 'step', told: '' }), id: made?.id ?? `yes-${step[0]!.id}`, state: 'asks', changes: step.map(({ id, of, item, was, now, by, at }) => ({ id, of, item, was, now, by, at })), gates: need.gates, needs: need.needs + fit.length, ...(fit.length ? { yes: fit.map((who) => ({ by: who, at: now })) } : {}) }
  delete deed.said
  return { deed, old: world.all('deed').filter((one) => one.id !== deed.id && one.state === 'asks' && !!one.gates && one.changes.every((had) => step.some((each) => same1(had, each)))) }
}
export const change = (of: Kind, was: Kinds[Kind] | null, now: Kinds[Kind] | null, by: string, at: number): Whole => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by, at })

/** Approval of a refund never permits a different amount or destination. */
export function sameRefund(asked: Payment, actual: Payment | null) {
  if (!actual) return false
  const terms = ({ id, dir, way, amount, currency, bill, order, drawer, turns, key }: Payment) =>
    [id, dir, way, amount, currency, bill, order, drawer, turns, key]
  return same(terms(asked), terms(actual))
}
