// origin: siso build. A person's side of what an agent did: yes, no, and taking it back. It knows nothing of the tools, so a page that
// shows a button for it does not carry them.
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Change, type Deed, type Job, type Letter, type Payment, type Turn } from '../base/model.ts'
import { nameOf } from '../base/links.ts'
import { line } from '../agents/jobs.ts'
import { isFree, moveOn } from '../inbox/threads.ts'
import { isFresh, left, maySayTo, putTo, REVERSAL, toBeRead } from '../yes/gate.ts'
import { deedSays } from './told.ts'
import { parted, partOf } from './goods.ts'
import { deputyPrice } from './price-yes.ts'
export { ownersPrice } from './price-yes.ts'
import type { MoneyAsk } from '../agents/purse.ts'
import { answers, awayNow, isAbove, isOwner, mayAnswerFor, payOf, standsFor, works, type What, type World } from '../base/line.ts'

const leaves = (one: Change) => one.of === 'turn' && (one.now as Turn | null)?.way === 'out'
/** Words to a customer in it: once out they cannot be taken back. */
export const isSent = (deed: Deed) => deed.state === 'done' && deed.changes.some(leaves)
/** The customer it would write to. */
export const writesTo = (deed: Deed) => (deed.changes.find(leaves)?.now as Turn | undefined)?.thread
const sent = (box: Box, laid: Change[]) => { for (const one of laid) { const turn = one.now as Turn, thread = leaves(one) && box.one('thread', turn.thread); if (thread) moveOn(box, thread, turn.at, turn.by) } }
/** It pays out of a drawer that was counted and closed since it was asked. The book refuses that, so a yes would leave it waiting: it is asked again at the drawer that is open. */
export const isShut = (box: Pick<World, 'one'>, deed: Deed) => deed.state === 'asks' && deed.changes.some(({ of, was, now }) => { const drawer = of === 'payment' && !was ? (now as Payment | null)?.drawer : undefined; return !!drawer && !!box.one('drawer', drawer)?.closed })
/** Somebody says yes: it is done now, over things as they stand. `moved`: too much has changed since, or it was already answered, so nothing was. A person's yes counts once. */
/** `read`: nothing was done, it has to be read first. Only the page that shows both costs says that it was `seen`; every other button leads there. */
export function agree(box: Box, deed: Deed, words?: string, seen?: true): 'done' | 'some' | 'moved' | 'read' {
  const live = box.one('deed', deed.id)
  if (!live || live.state !== 'asks' || box.one('person', box.me)?.agent || !mayAnswer(box, box.me, live)) return 'moved'
  if (isShut(box, live)) return 'moved'
  if (toBeRead(live) && !seen) return 'read'
  if (live.gates) {
    // It is said to exactly what was read, so a part of it is not enough.
    if (!isFresh(box, live)) return 'moved'
    if (live.yes?.some((one) => one.by === box.me)) return 'moved'
    if (left(live) > 1) { box.quietly(() => { box.patch('deed', live.id, { yes: [...(live.yes ?? []), { by: box.me, at: Date.now() }] }) }); return 'done' }
  }
  if (live.undoes) return undone(box, live, words)
  // A yes to the deed is a yes to the bill in it: nobody is asked twice.
  const now = Date.now(), write = !!writesTo(live), some = write ? live.changes.filter((one) => one.of !== 'thread' || (one.now as { whose?: string } | null)?.whose !== (one.was as { whose?: string } | null)?.whose) : live.changes
  // Longer than a day since they wrote: WhatsApp takes only a ready message now.
  if (write && !(live.changes.find(leaves)!.now as Turn).ready) { const thread = box.one('thread', writesTo(live)); if (!thread || !isFree(thread)) return 'moved' }
  // Words to a customer are said now, not when they were thought of, and a paper goes out now.
  const asked = some.map((one) => (leaves(one) ? { ...one, now: { ...(one.now as Turn), at: now } } : one.of === 'letter' && !one.was && one.now ? { ...one, now: { ...(one.now as Letter), made: (one.now as Letter).at, at: now } } : one.of === 'bill' && one.now && (one.now as Bill).way === 'out' && (one.now as Bill).state === 'sent' ? { ...one, now: { ...(one.now as Bill), yes: { by: box.me, at: now } } } : one))
  const laid = box.take(asked, (laid) => { const ok = laid.length > 0 || (Boolean(live.labelProposal) && asked.length === 0); sent(box, laid); box.patch('deed', live.id, { state: ok ? 'done' : 'no', changes: laid.length ? laid : live.changes, said: { by: box.me, at: Date.now(), ...(words ? { words } : {}) } }); goOn(box, live, ok, words); hears(box, live, ok, words) })
  return laid.length === asked.length ? 'done' : laid.length ? 'some' : 'moved'
}
export const ASYNC_DEED_THRESHOLD = 10
/** Fast approval for cards with many lines: posts to `/api/deeds/approve` so the server returns 202 immediately and records `done/total` progress. */
export async function agreeFast(box: Box, deed: Deed, words?: string, seen?: true): Promise<'running' | 'done' | 'some' | 'moved' | 'read'> {
  const live = box.one('deed', deed.id)
  if (!live || live.state !== 'asks' || box.one('person', box.me)?.agent || !mayAnswer(box, box.me, live)) return 'moved'
  if (toBeRead(live) && !seen) return 'read'
  if (live.progress?.state === 'running') return 'running'
  // Goods and money that go back are one step, all of it or none: part by part is for lists of things that stand alone.
  if (live.changes.length <= ASYNC_DEED_THRESHOLD || live.gates?.includes(REVERSAL) || live.undoes || writesTo(live) || (live.gates && left(live) > 1) || typeof fetch !== 'function') {
    return agree(box, live, words, seen)
  }
  try {
    const res = await fetch('/api/deeds/approve', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deed: live.id, ...(words ? { words } : {}), ...(seen ? { seen: true } : {}) }),
    })
    if (res.status === 202) {
      const data = await res.json().catch(() => ({})) as { progress?: Deed['progress'] }
      if (data.progress) box.hear([{ id: `${live.id}.${Date.now()}.prog`, of: 'deed', item: live.id, by: box.me, at: Date.now(), was: null, now: { ...live, progress: data.progress } }], true)
      return 'running'
    }
    if (res.ok) return 'done'
    if (res.status === 404 || res.status === 405) return agree(box, live, words, seen)
    const data = await res.json().catch(() => ({})) as { read?: boolean }
    return data.read ? 'read' : 'moved'
  } catch {
    return agree(box, live, words, seen)
  }
}
/** A yes to taking things back: each is taken back as if whoever said yes had done it themselves, so what was added since stays now too. */
function undone(box: Box, deed: Deed, words?: string): 'done' | 'some' | 'moved' {
  const those = deed.undoes!.map((id) => box.one('deed', id)).filter((one) => one?.state === 'done') as Deed[], how = those.map((one) => takeBack(box, one)), some = how.some((one) => one !== 'moved')
  box.quietly(() => { box.patch('deed', deed.id, { state: some ? 'done' : 'no', said: { by: box.me, at: Date.now(), ...(words ? { words } : {}) } }); goOn(box, deed, some, words) })
  return !some ? 'moved' : how.length === deed.undoes!.length && how.every((one) => one === 'back') ? 'done' : 'some'
}
/** Sent in other words: they are yours then, and the agent hears which. */
export function agreeAs(box: Box, deed: Deed, words: string): 'done' | 'moved' {
  const live = box.one('deed', deed.id)
  if (!live || live.state !== 'asks' || box.one('person', box.me)?.agent || !mayAnswer(box, box.me, live)) return 'moved'
  const draft = live.changes.find(leaves), turn = draft?.now as Turn | undefined, thread = box.one('thread', turn?.thread), now = Date.now()
  if (!draft || !turn || !thread || box.one('turn', turn.id)) return 'moved'
  box.quietly(() => {
    const { ready: _ready, ...plain } = turn, change = { ...draft, now: box.put('turn', { ...plain, by: box.me, draft: live.by, words, at: now }), by: box.me, at: now }
    moveOn(box, thread, now, box.me)
    box.patch('deed', live.id, { state: 'done', changes: [change], said: { by: box.me, at: now } }); goOn(box, live, true, words)
  })
  return 'done'
}
export function refuse(box: Box, deed: Deed, words?: string) { const live = box.one('deed', deed.id); if (!live || live.state !== 'asks') return; box.quietly(() => { box.patch('deed', live.id, { state: 'no', said: { by: box.me, at: Date.now(), ...(words ? { words } : {}) } }); goOn(box, live, false, words); hears(box, live, false, words) }) }
/** Whoever asked is told what was said. An agent hears it in its job. */
function hears(box: Box, deed: Deed, yes: boolean, words?: string) {
  const to = box.one('person', deed.by), vi = box.one('house', 'house')?.lang === 'vi'
  if (deed.gates && to && !to.agent && to.id !== box.me) box.put('notice', { id: newId(), to: to.id, by: box.me, at: Date.now(), words: `${yes ? (vi ? 'đồng ý' : 'said yes') : vi ? 'không đồng ý' : 'said no'}: ${deedSays(box, deed, vi ? 'vi' : 'en')}${words ? `. “${words}”` : ''}`, on: { of: 'deed', id: deed.id } })
}
/** The job it belongs to hears the answer, and starts again if it had stopped for it. */
function goOn(box: Box, deed: Deed, yes: boolean, words?: string) {
  const job = box.one('job', deed.job)
  if (job && job.state !== 'done' && job.state !== 'stopped') box.patch('job', job.id, { state: job.state === 'running' ? 'running' : 'waiting', at: Date.now(), lines: [...job.lines, { ...line(box.me, words ?? ''), did: [{ words: deed.told.split('\n')[0]!, ok: yes }] }] })
}
/** Whoever asked does not want it any more. */
export const letGo = (box: Box, deed: Deed) => { box.quietly(() => { box.patch('deed', deed.id, { state: 'back', said: { by: box.me, at: Date.now() } }) }) }
export function takeBack(box: Box, deed: Deed, by = box.me, /** An app of theirs does it, by itself. */ app?: string): 'back' | 'some' | 'moved' {
  if (isSent(deed) || deed.undoes) return 'moved'
  const { free, left } = parted(box, deed)
  const laid = box.takeBack(free, (laid) => { if (laid.length) box.patch('deed', deed.id, { state: 'back', said: { by, at: Date.now(), ...(app ? { app } : {}) }, ...(left.length ? { left: left.map(partOf) } : {}) }) })
  return !laid.length ? 'moved' : laid.length === free.length && !left.length ? 'back' : 'some'
}
/** Everything one agent did since a moment, newest first. How many were taken back, and how many had been changed since. */
export function takeBackAll(box: Box, agent: string, since: number, /** Only through this app of theirs. */ app?: string, till = Infinity): { back: number; left: number } {
  const how = box.all('deed').filter((one) => one.by === agent && one.app?.id === app && one.state === 'done' && one.at >= since && one.at < till).reverse().sort((a, z) => z.at - a.at).map((one) => takeBack(box, one))
  return { back: how.filter((one) => one !== 'moved').length, left: how.filter((one) => one === 'moved').length }
}
/** What saying yes to it comes to: the most it would pay out, or no more than any other deed. */
const weightOf = (deed: Deed): What => deed.changes.flatMap(({ of, now }) => (of === 'bill' && now && (now as Bill).way === 'out' && (now as Bill).state !== 'draft' ? [payOf(now as Bill) as Exclude<What, string>] : [])).sort((a, z) => z.pay - a.pay)[0] ?? 'deed'
/** Whoever gave a job, or covers for them. */
const giver = (box: World, id: string | undefined) => { const by = box.one('person', id); return by && works(by) ? standsFor(box, by) : undefined }
/** Owners who are here now; all of them when none is. */
const owners = (box: World) => { const all = box.all('person').filter((one) => isOwner(one)), here = all.filter((one) => !awayNow(box, one)); return (here.length ? here : all).map((one) => one.id) }
/** Active human holders of any role listed in `deed.approveBy` (ignoring removed roles, agents, guests, and departed staff). */
const approversOf = (box: World, deed: Deed): string[] => {
  if (!deed.approveBy?.length) return []
  return box.all('person')
    .filter((one) => !one.agent && !one.left && one.access !== 'guest' && deed.approveBy!.some((role) => (role === 'owner' ? isOwner(one) : !!one.roles?.includes(role) && !!box.one('role', role))))
    .map((one) => one.id)
}
/** Whoever gave the job it is part of; without one, whoever the agent works for, and up from there. */
export function deedWaits(box: World, deed: Deed): string[] {
  if (deed.gates) return putTo(box, deed)
  // A question that is the owner's goes to the owner, also when somebody's own app asked it. A price somebody else asked for may be a deputy's to answer.
  if (deed.to === 'owner' && deed.state === 'asks') return [...owners(box), ...(deed.tool === 'price.change' ? box.all('person').filter((one) => deputyPrice(box, one.id, deed) !== 'no').map((one) => one.id) : [])]
  // What somebody's own app wants to do in their name is theirs to answer.
  if (deed.app) return box.one('person', deed.by) ? [deed.by] : []
  if (deed.to === 'owner') return owners(box)
  const approved = approversOf(box, deed)
  if (approved.length) return [...new Set([...approved, ...owners(box)])]
  const what = weightOf(deed), by = giver(box, box.one('job', deed.job)?.by)
  return by && (what === 'deed' || isOwner(box.one('person', by))) ? [by] : answers(box, deed.by, what)
}
export const mayAnswer = (box: World, who: string, deed: Deed) => (deed.gates && deed.state === 'asks' ? maySayTo(box, who, deed) : deed.to === 'owner' && deed.state === 'asks' ? isOwner(box.one('person', who)) || deputyPrice(box, who, deed) !== 'no' : deedWaits(box, deed).includes(who) || (!(deed.app && deed.state === 'asks') && mayAnswerFor(box, who, deed.by, weightOf(deed))))
/** A question in a job: whoever gave it, or the agent's own line when they are gone. */
/** More money than there is room for is said by whoever may pay as much, and never by whoever only gave the job. */
const moneyOf = (box: World, { needs }: MoneyAsk): What => ({ pay: needs, in: box.one('house', 'house')?.currency ?? '' })
export function jobWaits(box: World, job: Job): string[] { if (job.ask?.money) return answers(box, job.agent, moneyOf(box, job.ask.money)); const by = giver(box, job.by); return by ? [by] : answers(box, job.agent, 'deed') }
export const mayAnswerJob = (box: World, who: string, job: Job) => (job.ask?.money ? mayAnswerFor(box, who, job.agent, moneyOf(box, job.ask.money)) : jobWaits(box, job).includes(who) || isOwner(box.one('person', who)) || isAbove(box, who, job.agent))
export const whoDid = (box: Box, deed: Deed) => nameOf(box)('person', deed.by)
