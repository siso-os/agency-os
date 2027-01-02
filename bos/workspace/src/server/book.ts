// origin: siso build. The book of every yes. Whoever wants something, who said yes to exactly that, and that it happened once: four
// kinds of fact in the business's own database, written with the edit they belong to or not at all. The rules are Bedrock's approvals
// (in `packages/foundation.js`), and the database holds them: nobody says yes to their own, no agent says
// yes, and what changed since it was read does not go through. This file only says which edit is which question.
import { ApprovalError, createApprovals, digestOf, runSync, type Actor, type Ask, type Json, type Row as Line, type Steps } from './foundation.ts'
import type { Box } from '../base/box.ts'
import { slim } from '../base/merge.ts'
import type { Bill, Change, Deed, Kind, Kinds, Payment, Leave, Week } from '../base/model.ts'
import { billSum } from '../base/bill-sum.ts'
import { RefundConflict, reserveRefund } from './effect.ts'
import type { World } from '../base/line.ts'
import { maySayAll, sameRefund } from '../yes/gate.ts'
import type { Run } from './sql.ts'

/** A question waits this long, answered or not; then it has to be asked again. */
export const WAITS_FOR = 30 * 86_400_000
const SCOPE = 'house'
interface Whole { id: string; of: Kind; item: string; had: Kinds[Kind] | null; whole: Kinds[Kind] | null }
interface Body { needs: number; by: string; gates?: string[]; what: unknown[] }

const plain = (value: unknown): Json => JSON.parse(JSON.stringify(value ?? null)) as Json
const TOLD = ['at', 'by', 'edited', 'yes', 'draft']
/** What an edit does, without who wrote it down and when. */
function edit(id: string, of: Kind, item: string, was: unknown, now: unknown): unknown {
  const cut = (one: unknown) => { if (!one || typeof one !== 'object') return one; const out = { ...(one as Record<string, unknown>) }; for (const key of TOLD) delete out[key]; return out }, less = slim(cut(was), cut(now))
  return { id, of, item, was: less.was, now: less.now }
}
const sumOf = (changes: Pick<Change, 'of' | 'now'>[]) => { const bill = changes.find((one) => one.of === 'bill' && one.now)?.now as Bill | undefined, all = bill && billSum(bill).all; return all !== undefined && Number.isSafeInteger(all) && all >= 0 && /^[A-Z]{3}$/.test(bill!.currency) ? { amountMinor: all, currency: bill!.currency } : {} }
const bodyOf = (ask: Ask) => ask.body as unknown as Body

export function openBook(box: Box) {
  const book = createApprovals({ needs: (ask) => bodyOf(ask).needs, mayApprove: (who, ask) => { const { gates, by } = bodyOf(ask); return !gates || maySayAll(box, gates, who, by) }, ttlMs: WAITS_FOR })
  const actor = (id: string): Actor => ({ id, human: !box.one('person', id)?.agent })
  /** Who wants it. What somebody's own app wants in their name, the app proposes, so its person can say yes; where a rule asks for somebody else's, it is the person's own wish. */
  const wants = (deed: Deed): Actor => (deed.app && !deed.gates ? { id: `app/${deed.app.id}`, human: false } : actor(deed.by))
  const asked = (kind: string, subject: string, body: Body, more: Partial<Ask> = {}): Ask => ({ scope: SCOPE, kind, subject, ...more, body: plain(body) })
  function* say(ask: Ask, by: Actor, who: string, yes: boolean, why?: string): Steps<void> {
    const it = yield* book.propose(ask, by)
    if (it.needs > 0 || !yes) yield* book.decide({ scope: SCOPE, id: it.id, digest: it.digest, by: actor(who), verdict: yes ? 'approve' : 'reject', reason: why?.trim() || (yes ? undefined : 'No') })
  }
  /** What was asked before is answered as it stands there: closed is closed, and it is not asked anew behind anybody's back. */
  function* answer(ask: Ask, who: string, verdict: 'approve' | 'reject' | 'withdraw', why?: string): Steps<void> {
    const [it] = yield { sql: 'select id from approval_proposal where scope = $1 and kind = $2 and subject = $3 order by version desc limit 1', params: [ask.scope, ask.kind, ask.subject] }
    if (!it) throw new ApprovalError('APPROVAL_CHANGED', `nobody asked ${ask.subject}`)
    yield* book.decide({ scope: SCOPE, id: String(it.id), digest: digestOf(ask), by: actor(who), verdict, reason: why?.trim() || (verdict === 'reject' ? 'No' : undefined) })
  }
  function* goes(ask: Ask, who: string): Steps<void> { const { proposal } = yield* book.start(ask, actor(who)); yield* book.finish(SCOPE, proposal.id, true, null) }

  const deedAsk = (deed: Deed, what: unknown[]): Ask => asked(deed.gates ? 'rule' : 'agent', deed.id, { needs: deed.needs ?? 1, by: deed.by, ...(deed.gates ? { gates: deed.gates } : {}), what }, sumOf(deed.changes))
  const wanted = (deed: Deed) => deed.changes.map((one) => edit(one.id, one.of, one.item, one.was, one.now))
  /** The same, worked out from what is about to be written. What was done to one thing more than once is laid beside it in that order. */
  const comes = (deed: Deed, step: Whole[]) => { const seen = new Map<string, number>(); return deed.changes.map((one) => { const key = `${one.of}/${one.item}`, n = seen.get(key) ?? 0, real = step.filter((each) => each.of === one.of && each.item === one.item)[n]; seen.set(key, n + 1); return real ? edit(one.id, one.of, one.item, real.had, real.whole) : null }) }

  function* aboutDeed(was: Deed | null, now: Deed, who: string, step: Whole[]): Steps<void> {
    const had = was?.yes?.length ?? 0, held = !!now.gates, first = deedAsk(now, wanted(was?.gates ? was : now))
    if (now.state === 'asks' && held) {
      if (!was?.gates) yield* book.propose(first, actor(now.by))
      for (const one of now.yes?.slice(had) ?? []) yield* answer(first, one.by, 'approve')
    } else if (was?.state !== 'asks') return
    else if (now.state === 'done') {
      for (const change of was.changes) {
        if (change.of !== 'payment' || (change.now as Payment | null)?.dir !== 'back') continue
        const payment = step.find(one => one.of === 'payment' && one.item === change.item)
        if (Date.now() >= was.at + WAITS_FOR || !sameRefund(change.now as Payment, payment?.whole as Payment | null))
          throw new ApprovalError('APPROVAL_CHANGED', 'Refund changed')
      }
      // An agent's own question lives as long as it stands there. What was read is what is written down as asked.
      if (held) yield* answer(first, who, 'approve', now.said?.words); else yield* say(deedAsk(now, comes(now, step)), wants(now), who, true, now.said?.words)
      yield* goes(deedAsk(held ? was : now, comes(held ? was : now, step)), who)
    } else if (held) yield* answer(first, now.state === 'back' ? now.by : who, now.state === 'back' ? 'withdraw' : 'reject', now.said?.words)
    else yield* say(first, wants(now), who, false, now.said?.words)
  }
  /** Days off, a week, a bill to pay: the yes stands on the thing itself. */
  function* aboutThing({ id, of, item, had, whole }: Whole, who: string): Steps<void> {
    const [by, yes, why] = of === 'bill' ? [(whole as Bill).by, true, undefined] : [(whole as Leave | Week).who, (whole as Leave | Week).state === 'yes', (whole as Leave | Week).why]
    const ask = asked(of, `${item}/${id}`, { needs: by === who ? 0 : 1, by, what: [edit(id, of, item, null, had ?? whole)] }, of === 'bill' ? sumOf([{ of, now: whole }]) : by === who ? {} : { forPerson: by })
    yield* say(ask, actor(by), who, yes, why); if (yes) yield* goes(ask, who)
  }
  const saysYes = ({ of, had, whole }: Whole) => !!whole && (of === 'bill' ? !!(whole as Bill).yes && (whole as Bill).yes!.by !== (had as Bill | null)?.yes?.by : of === 'leave' ? (whole as Leave).state !== 'asked' && (whole as Leave).state !== (had as Leave | null)?.state : of === 'week' && (whole as Week).state !== 'sent' && (whole as Week).state !== (had as Week | null)?.state)

  /** What has to be written down with this step, or nothing. Throws `ApprovalError`, and then none of the step is written. */
  return (who: string, step: Whole[], next: World = box): ((run: Run) => void) | undefined => {
    const deeds = step.filter((one) => one.of === 'deed' && one.whole && (one.had as Deed | null)?.state !== undefined || (one.of === 'deed' && !!(one.whole as Deed | null)?.gates)), inDeed = new Set(deeds.flatMap((one) => (one.whole as Deed).changes.map((each) => `${each.of}/${each.item}`)))
    const things = step.filter((one) => saysYes(one) && !inDeed.has(`${one.of}/${one.item}`)), moved = deeds.filter(({ had, whole }) => (had as Deed | null)?.state !== (whole as Deed).state || (had as Deed | null)?.yes?.length !== (whole as Deed).yes?.length || !(had as Deed | null)?.gates !== !(whole as Deed).gates)
    const refunds = step.flatMap(one => one.of === 'payment' && !one.had && one.whole && (one.whole as Payment).dir === 'back' ? [one.whole as Payment] : [])
    if (!moved.length && !things.length && !refunds.length) return
    return (run) => {
      const query = (sql: string, params: readonly (string | number | null)[]) => [...run(sql.replaceAll(/\$(\d+)/g, '?$1'), ...params)] as Line[]
      for (const { had, whole } of moved) runSync(aboutDeed(had as Deed | null, whole as Deed, who, step), query)
      for (const one of things) runSync(aboutThing(one, who), query)
      for (const refund of refunds) {
        const asked = moved.find(one => (one.whole as Deed).state === 'done' && (one.had as Deed | null)?.state === 'asks'
          && (one.had as Deed).changes.some(c => c.of === 'payment' && c.item === refund.id))?.had as Deed | undefined
        if (next.one('person', refund.by)?.agent && asked?.by !== refund.by) throw new RefundConflict()
        reserveRefund(run, next, refund, who, Math.min(refund.at + 7 * 86_400_000, asked ? asked.at + WAITS_FOR : Infinity))
      }
    }
  }
}

/** The database's no, in the words of the page. */
export function refusal(error: unknown): { status: number; words: [en: string, vi: string] } | null {
  if (!(error instanceof ApprovalError)) return null
  const why = error.code.slice('APPROVAL_'.length)
  if (why === 'CHANGED') return { status: 409, words: ['Somebody has changed it since it was asked, so it is not what you read. It has to be asked again.', 'Có người đã sửa từ lúc hỏi, nên không còn đúng với điều bạn đã đọc. Cần hỏi lại.'] }
  if (why === 'NOT_ALLOWED' || why === 'SELF') return { status: 403, words: ['Somebody else has to say yes to that.', 'Việc này phải do người khác đồng ý.'] }
  if (why === 'HUMAN') return { status: 403, words: ['Only a person can say yes.', 'Chỉ con người mới được đồng ý.'] }
  if (why === 'CLOSED' || why === 'NOT_READY' || why === 'RACE' || why === 'UNFINISHED') return { status: 410, words: ['That is settled already, or it has waited too long. Ask again if it is still wanted.', 'Việc này đã xong, hoặc đã chờ quá lâu. Hãy hỏi lại nếu vẫn cần.'] }
  return null
}
