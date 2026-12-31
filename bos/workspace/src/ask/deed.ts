// origin: siso build. A yes said in the conversation. What it would change is worked out by really doing it on a copy, so what is shown before is what happens;
// it goes only while the thing is still what was read; and what became of it is read from the book afterwards. Nothing here says "done" of itself.
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Bill, Change, Kind, Turn as Said } from '../base/model.ts'
import { sum } from '../base/money-say.ts'
import { dayWords } from './from.ts'
import { takeBack } from '../hands/answer.ts'
import { about, howOf } from '../hands/told.ts'
import { trial } from '../hands/trial.ts'
import type { Module } from '../modules.tsx'
import { billSum } from '../money/sums.ts'
import { askAll, type Need } from '../needs.ts'
import { left } from '../yes/gate.ts'
import { pick } from './answer.ts'

/** One thing it changes, in words: where the app's own picture of a change (`agents/deed.tsx`) has none for its kind. */
export interface Line { id: string; title: string; value?: string; was?: string; now: string }
export interface Plan { id: string; title: string; line?: string; href: string; label: string; /** Read as rows with their fields, before beside after. */ rows: Change[]; lines: Line[]
  /** Money, words to somebody outside or something gone: only for a yes that is held. */ heavy: boolean; /** It leaves the house, and nothing brings it back. */ leaves: boolean
  /** Why the house would not take their yes as it is now, so that nobody holds a button for nothing. */ bars?: string; /** What it stood on when it was read. */ seal: string }
/** `in`: theirs is in, and so many more have to say yes. `asks`: a rule of the house wants somebody's yes first. `before`: it was answered already. `moved`: it is not what
 *  was read. `stuck`: nothing came of it. `kept`: on this device until there is a connection. */
export type End = { is: 'done' | 'asks' | 'before' | 'moved' | 'stuck' | 'kept' } | { is: 'in'; more: number } | { is: 'refused'; why: string }

/** Written down beside it, and no part of what somebody agrees to. */
const BESIDE: readonly Kind[] = ['notice', 'deed'], HEAVY: readonly Kind[] = ['bill', 'payment', 'order', 'accord', 'offset', 'buy', 'cost', 'thread'], DRAWN: readonly Kind[] = ['row', 'doc', 'letter', 'message', 'later', 'turn', 'table', 'day']
const out = (one: Change) => (one.of === 'turn' && (one.now as Said | null)?.way === 'out') || (one.of === 'accord' && !!one.now)
const waits = (box: Box, modules: readonly Module[], id: string): Need | undefined => askAll(box, modules).yours.find((one) => one.id === id && one.yes && !one.yes.opens)
/** The records a change points at by name: the bill a payment is for, the order a parcel belongs to. */
const pointsAt = (box: Box, change: Change): unknown[] => Object.entries((change.now ?? change.was ?? {}) as Record<string, unknown>).flatMap(([of, id]) => { if (typeof id !== 'string' || !POINTS.includes(of as Kind)) return []; const one = box.one(of as Kind, id); return one ? [[of, id, one]] : [] })
const POINTS: Kind[] = ['bill', 'order', 'row', 'buy', 'thread', 'doc', 'person', 'leave', 'duty', 'account']
/** Every record it would touch, whole, and not only the part it changes, and those it points at: a word somebody wrote on the bill since then may be the very
 *  reason not to pay it, and a payment is a new record that says nothing of that by itself. */
const sealOf = (box: Box, need: Need, changes: readonly Change[]) => JSON.stringify([need.title, need.line, need.worth, changes.filter((one) => !BESIDE.includes(one.of)).map((one) => [one.of, ...(one.was ? [one.item, box.one(one.of, one.item)] : []), ...pointsAt(box, one)])])

type Any = Record<string, unknown> | null
function lineOf(box: Box, change: Change, lang: 'en' | 'vi'): Line {
  const w = <T,>(en: T, vi: T) => pick(lang, en, vi), was = change.was as Any, now = change.now as Any, how = howOf(change), name = about(box, change).name, turned = (key: string) => JSON.stringify(was?.[key]) !== JSON.stringify(now?.[key])
  const whose = box.one('person', String((now ?? was)?.who ?? ''))?.name, base = { id: change.id ?? `${change.of}/${change.item}`, title: name === '…' && whose ? whose : name }, yes: Pick<Line, 'was' | 'now'> = { was: w('Waits for a yes', 'Chờ đồng ý'), now: w('Agreed', 'Đã đồng ý') }
  if (how === 'gone') return { ...base, was: w('Here', 'Đang có'), now: w('Deleted', 'Bị xoá') }
  if (change.of === 'bill') {
    const bill = change.now as unknown as Bill, said: Record<string, string> = { draft: w('Draft', 'Nháp'), sent: w('Sent', 'Đã gửi'), paid: w('Paid', 'Đã trả'), void: w('Void', 'Đã huỷ') }
    return { ...base, title: [bill.who, bill.number].filter(Boolean).join(' · '), value: sum(billSum(bill).all, bill.currency), ...(how === 'new' ? { now: w('New', 'Mới') } : turned('state') ? { was: said[(was as { state: string }).state] ?? '', now: said[bill.state] ?? bill.state } : turned('yes') ? { was: yes.was, now: bill.way === 'out' ? w('Agreed to pay', 'Đã đồng ý trả') : yes.now } : { now: w('Changed', 'Thay đổi') }) }
  }
  if (change.of === 'payment') { const { amount, currency } = change.now as unknown as { amount: number; currency: string }; return { ...base, title: w('Payment', 'Thanh toán'), value: sum(amount, currency), now: w('Written down', 'Ghi vào sổ') } }
  if (change.of === 'leave') { const { from, until } = change.now as unknown as { from?: string; until?: string }; return { ...base, ...(from ? { value: from === until || !until ? dayWords(from) : `${dayWords(from)} – ${dayWords(until)}` } : {}), was: w('Asked for', 'Đang xin'), now: w('Agreed', 'Đồng ý') } }
  if (change.of === 'week') return { ...base, was: w('Handed in', 'Đã nộp'), now: w('Agreed', 'Đồng ý') }
  if (change.of === 'accord') return { ...base, was: w('Waits for a yes', 'Chờ đồng ý'), now: w('Sent to them', 'Gửi cho khách') }
  if (change.of === 'buy') return { ...base, was: w('Not ordered', 'Chưa đặt'), now: w('Ordered', 'Đã đặt') }
  if (how === 'new') return { ...base, now: w('New', 'Mới') }
  return { ...base, ...(turned('state') || turned('trail') || turned('said') ? yes : { now: w('Changed', 'Thay đổi') }) }
}

/** What a yes to it would do now. Nothing when it is no longer theirs to answer here. */
export async function planOf(box: Box, modules: readonly Module[], id: string): Promise<Plan | undefined> {
  const need = waits(box, modules, id); if (!need) return undefined
  const lang = box.one('house', 'house')!.lang, { on, step } = trial(box, box.me), same = waits(on, modules, id); if (!same) return undefined
  if ((await same.yes!.run()) === 'moved') return undefined
  const changes = step(), told = changes.filter((one) => !BESIDE.includes(one.of) && !(one.of === 'copy' && changes.some((each) => each.of === 'row')))
  // Whoever sees all of the book is told before. Anybody else may miss a record that decides it, and hears it from the house itself.
  const bars = isOwner(box.one('person', box.me)) ? (await import('../people/refused.ts')).refused(box, changes) : undefined
  return { id, title: need.title, ...(bars ? { bars } : {}), ...(need.line ? { line: need.line } : {}), href: need.href, label: need.yes!.label, rows: told.filter((one) => DRAWN.includes(one.of)), lines: told.filter((one) => !DRAWN.includes(one.of)).map((one) => lineOf(on, one, lang)),
    heavy: told.some((one) => HEAVY.includes(one.of) || howOf(one) === 'gone' || out(one)), leaves: told.some(out), seal: sealOf(box, need, changes) }
}
/** Lays it down, once, and only if it is still what was read. `laid` is what really changed, for the way back. */
export async function carry(box: Box, modules: readonly Module[], plan: Plan): Promise<{ end: End; laid: Change[] }> {
  const laid: Change[] = [], fresh = await planOf(box, modules, plan.id), need = waits(box, modules, plan.id); if (!fresh || !need) return { end: { is: 'before' }, laid }
  if (fresh.seal !== plan.seal) return { end: { is: 'moved' }, laid }
  const before = box.saving, off = box.heed((step) => { laid.push(...step) })
  try {
    if ((await need.yes!.run()) === 'moved') return { end: { is: 'moved' }, laid }
    const saving = await box.settled()
    // What stood there before is not about this.
    if (saving !== before && saving.state === 'refused') return { end: saving.deed ? { is: 'asks' } : { is: 'refused', why: saving.why }, laid: [] }
    const deed = box.one('deed', plan.id); if (deed?.state === 'asks' && deed.yes?.some((one) => one.by === box.me)) return { end: { is: 'in', more: Math.max(1, left(deed)) }, laid: [] }
    if (saving.state === 'waiting') return { end: { is: 'kept' }, laid }
    // The very same question still stands there, or nothing was written: whatever a page may think, nothing came of it.
    const again = await planOf(box, modules, plan.id); return !laid.length || again?.seal === plan.seal ? { end: { is: 'stuck' }, laid: [] } : { end: { is: 'done' }, laid }
  } finally { off() }
}
/** What is in the books or has gone out stays there: it is turned back with an entry of its own, on its own page. */
export const turnsBack = (laid: readonly Change[]) => !laid.some((one) => out(one) || (one.of === 'payment' && !one.was))
/** Takes back what was laid down, except what somebody has changed since. */
export type Back = { is: 'back' | 'some' | 'moved' } | { is: 'refused'; why: string } | { is: 'asks'; deed: string }
export async function undo(box: Box, laid: readonly Change[]): Promise<Back> {
  const deed = laid.find((one) => one.of === 'deed' && (one.now as { state?: string } | null)?.state === 'done'), live = deed && box.one('deed', deed.item), before = box.saving
  const how = live ? takeBack(box, live) : ((got) => (!got ? 'moved' as const : got === laid.length ? 'back' as const : 'some' as const))(box.takeBack([...laid]).length)
  const saving = await box.settled(); return saving !== before && saving.state === 'refused' ? saving.deed ? { is: 'asks', deed: saving.deed } : { is: 'refused', why: saving.why } : { is: how }
}
