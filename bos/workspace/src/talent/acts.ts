// origin: siso build. What is done to talent, their days and their money. Every act is one step: it goes through whole or not at all, and undo takes all of
// it back.
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Booking, type Kept, type Notice, type Shortlist, type Talent, type TalentPaper, type TStatement, type TStatementStep } from '../base/model.ts'
import { newBill, open } from '../money/sums.ts'
import { inDays } from '../money/sums.ts'
import { dayAfter, dayIn, wallOf, zoneOf } from '../base/clock.ts'
import { newKey } from '../doors/keys.ts'
import { HOLDS, clashOf, freedBy, holds, isClear, type Span } from './dates.ts'
import { checkSeen } from '../pay/seen.ts'
import { bpsOf, dueFor, isMade, isSent, linesFor, openNetOf, partsOf, splitFrom, statementId } from './shares.ts'
import { loginOf, seesMoney } from './who.ts'
import { isOwner } from '../base/line.ts'
import { limitsOf, raises } from '../roles/rights.ts'

type Say = (en: string, vi: string) => string
const say = (box: Box): Say => (box.one('house', 'house')!.lang === 'vi' ? (_en, vi) => vi : (en) => en)
export const todayIn = (box: Pick<Box, 'one'>, now = Date.now()) => dayIn(now, zoneOf(box) || 'UTC')
export const billIn = (box: Pick<Box, 'one'>) => (id: string | undefined) => box.one('bill', id)
/** Does whoever looks see what this one earns? */
export function money(box: Box, talent: Pick<Talent, 'keeper'> | undefined): boolean { const me = box.one('person', box.me); return seesMoney(me, talent, !!me && raises(limitsOf(box, me), me, 'payrun')) }
const tell = (box: Box, to: string | undefined, words: string, on: NonNullable<Notice['on']>) => { const one = box.one('person', to); if (one && !one.left && !one.agent && one.id !== box.me) box.put('notice', { id: newId(), to: one.id, by: box.me, at: Date.now(), words, on }) }

export function newTalent(box: Box, stage: string, part: Partial<Talent> = {}): Talent {
  const me = box.one('person', box.me)!, house = box.one('house', 'house')!
  return box.put('talent', { id: newId(), stage: stage.trim(), craft: [], languages: [], skills: [], zone: house.zone, keeper: me.agent ? me.boss : me.id, papers: [], splits: [], state: 'asked', by: box.me, at: Date.now(), ...part })
}
export type Wanted = Span & Partial<Pick<Booking, 'client' | 'row' | 'title' | 'place' | 'fee' | 'extra' | 'costs' | 'bps' | 'pays' | 'note'>>
/** Keeps the days, and says until when. */
export const hold = (box: Box, talent: string, wanted: Wanted, now = Date.now()): Booking => box.put('booking', { id: newId(), talent, client: '', title: '', state: 'hold', lapses: Math.min(now + HOLDS, Math.max(now + 3_600_000, wallOf(wanted.from))), fee: 0, costs: 0, currency: box.one('house', 'house')!.currency, by: box.me, at: now, ...wanted })
export const longer = (box: Box, one: Booking, days = 3, now = Date.now()) => box.patch('booking', one.id, { lapses: Math.max(now, one.lapses ?? now) + days * 86_400_000 })
/** Sure: the other holds on those days go, and whoever made them hears it, and so does the talent. */
export function makeSure(box: Box, one: Booking, now = Date.now()): Booking[] {
  const t = say(box), all = box.all('booking'), stage = box.one('talent', one.talent)?.stage ?? '', gone = freedBy(one, all, now)
  box.together(() => {
    box.patch('booking', one.id, { state: 'sure', lapses: undefined })
    for (const each of gone) { box.patch('booking', each.id, { state: 'off', why: 'freed' }); tell(box, each.by, t(`${stage} is taken on those days. The hold for ${each.client || each.title} is off.`, `${stage} đã kín những ngày đó. Lịch giữ cho ${each.client || each.title} đã bỏ.`), { of: 'booking', id: each.id }) }
    tell(box, loginOf(box, one.talent)?.id, t(`You are booked: ${one.title || one.client}.`, `Bạn có lịch làm: ${one.title || one.client}.`), { of: 'booking', id: one.id })
  })
  return gone
}
export function callOff(box: Box, one: Booking) {
  const t = say(box), was = one.state
  box.together(() => { box.patch('booking', one.id, { state: 'off', why: 'off' }); if (was === 'sure') tell(box, loginOf(box, one.talent)?.id, t(`Called off: ${one.title || one.client}.`, `Đã huỷ: ${one.title || one.client}.`), { of: 'booking', id: one.id }) })
}
/** May it go there without treading on anybody? Its own turn stays what it was. */
export const fits = (box: Box, one: Booking, span: Span, now = Date.now()) => { const talent = box.one('talent', one.talent); return !talent || isClear(clashOf(talent, { ...span, id: one.id, at: one.at }, box.all('booking'), now)) }

/** One press, both sides: the bill to the client, and what is owed between the talent and us. The split of that day is written down with it. */
export function bothSides(box: Box, one: Booking): { toClient?: Bill; toTalent: Bill } | null {
  const talent = box.one('talent', one.talent), bps = bpsOf(one, talent), t = say(box); if (!talent || bps === undefined || isMade(one, billIn(box))) return null
  const parts = partsOf(one, bps), house = box.one('house', 'house')!, line = (words: string, price: number) => ({ id: newId(), words, count: 1, price }), what = `${talent.stage}: ${one.title || one.client}, ${one.from}`, direct = one.pays === 'talent', late = one.currency === house.currency ? {} : { tax: '0' }
  return box.together(() => {
    const lines = [...(direct ? [] : [line(what, parts.fee)]), ...(parts.extra ? [line(t('Agency fee', 'Phí dịch vụ'), parts.extra)] : [])]
    const toClient = lines.length && parts.client ? box.put('bill', newBill(box.all('bill'), 'in', one.currency, box.me, { who: one.client, ...(one.row ? { row: one.row } : {}), lines, ...late })) : undefined
    const toTalent = box.put('bill', direct ? newBill(box.all('bill'), 'in', one.currency, box.me, { who: talent.stage, lines: [line(t(`Our part: ${what}`, `Phần của công ty: ${what}`), parts.fee - parts.theirs)], tax: '0', state: 'sent' }) : newBill(box.all('bill'), 'out', one.currency, box.me, { who: talent.stage, lines: [line(what, parts.theirs)], tax: '0', state: 'sent' }))
    box.patch('booking', one.id, { bps, toTalent: toTalent.id, ...(toClient ? { toClient: toClient.id } : {}) })
    return { ...(toClient ? { toClient } : {}), toTalent }
  })
}
/** Taken back while nothing was paid: both bills are void, and the money can be written anew. A statement that went out is put right by the next one. */
export const apart = (box: Box, one: Booking) => box.together(() => { for (const id of [one.toClient, one.toTalent]) { const bill = box.one('bill', id); if (bill && bill.state !== 'paid') box.patch('bill', bill.id, { state: 'void' }) } })
export const isPaid = (box: Box, one: Booking) => [one.toClient, one.toTalent].some((id) => box.one('bill', id)?.state === 'paid')

/** From a day on. What was, stays: it is only added to. */
export function splitAs(box: Box, talent: Talent, bps: number, from: string): string | null {
  const first = splitFrom(talent.id, box.all('tstatement'))
  if (first && from < first) return first
  box.patch('talent', talent.id, { splits: [...talent.splits, { id: newId(), from, bps, by: box.me, at: Date.now() }] }); return null
}
/** The month's statement goes out, reckoned at that moment. */
export function send(box: Box, talent: Talent, month: string, currency: string, now = Date.now()): TStatement | null {
  const id = statementId(talent.id, month, currency), had = box.one('tstatement', id), t = say(box); if (had && isSent(had)) return had
  const lines = linesFor(talent, month, currency, box.all('booking'), box.all('tstatement'), billIn(box), todayIn(box, now)); if (!lines.length) return null
  return box.together(() => {
    const step: TStatementStep = { to: 'sent', by: box.me, at: now }
    if (had) box.patch('tstatement', id, { lines, steps: [...had.steps, step] }); else box.put('tstatement', { id, talent: talent.id, month, currency, lines, steps: [step], by: box.me, at: now })
    tell(box, loginOf(box, talent.id)?.id, t('Your statement is here.', 'Đã có bảng kê của bạn.'), { of: 'tstatement', id })
    return box.one('tstatement', id)!
  })
}
export const due = (box: Box, month: string, now = Date.now()) => dueFor(month, box.all('talent'), box.all('booking'), box.all('tstatement'), billIn(box), todayIn(box, now)).filter((one) => money(box, one.talent))
/** A word on it from either side. `settled` marks what it is made of as paid, too — refusing if the live open sum changed since it was seen. */
export function stepOn(box: Box, one: TStatement, to: TStatementStep['to'], words?: string, seen?: number): { changed: number } | 'agent' | undefined {
  const t = say(box), talent = box.one('talent', one.talent), me = box.one('person', box.me), mine = me?.talent === one.talent
  if (me?.agent) return 'agent'
  const live = to === 'settled' ? openNetOf(box, one) : undefined
  if (to === 'settled' && seen !== undefined && live !== undefined && !checkSeen(seen, live).ok) return { changed: live }
  box.together(() => {
    box.patch('tstatement', one.id, { steps: [...one.steps, { to, by: box.me, at: Date.now(), ...(words?.trim() ? { words: words.trim() } : {}), ...(to === 'settled' ? { seen: seen ?? live } : {}) }] })
    if (to === 'settled') for (const line of one.lines) { const bill = box.one('bill', box.one('booking', line.booking)?.toTalent); if (bill && open(bill)) box.patch('bill', bill.id, { state: 'paid', paid: inDays(0) }) }
    const on = { of: 'tstatement' as const, id: one.id }
    if (mine) { if (to === 'asked') tell(box, talent?.keeper, t(`${talent!.stage} asks about a statement: ${words}`, `${talent!.stage} hỏi về bảng kê: ${words}`), on); if (to === 'claimed') tell(box, talent?.keeper, t(`${talent!.stage} says it is paid.`, `${talent!.stage} báo đã trả tiền.`), on) }
    else tell(box, loginOf(box, one.talent)?.id, to === 'settled' ? t('Your statement is settled.', 'Bảng kê của bạn đã xong.') : words ?? '', on)
  })
}
/** Not free that day, or free again. The keeper hears of it. */
export function notFree(box: Box, talent: Talent, day: string, off: boolean) {
  const t = say(box), had = talent.off ?? [], next = off ? [...new Set([...had, day])].sort() : had.filter((one) => one !== day)
  box.together(() => { box.patch('talent', talent.id, { off: next }); if (box.one('person', box.me)?.talent) tell(box, talent.keeper, off ? t(`${talent.stage} is not free on ${day}.`, `${talent.stage} không rảnh ngày ${day}.`) : t(`${talent.stage} is free on ${day} after all.`, `${talent.stage} đã rảnh lại ngày ${day}.`), { of: 'talent', id: talent.id }) })
}
export const sign = (box: Box, talent: Talent, paper: TalentPaper, name: string) => box.together(() => {
  const t = say(box); box.patch('talent', talent.id, { papers: talent.papers.map((one) => (one.id === paper.id ? { ...one, signed: { name: name.trim(), by: box.me, at: Date.now() } } : one)) })
  tell(box, talent.keeper, t(`${talent.stage} signed: ${paper.title}.`, `${talent.stage} đã ký: ${paper.title}.`), { of: 'talent', id: talent.id })
})
/** A page for a client: these people, until that day. */
export const shortlist = (box: Box, part: Pick<Shortlist, 'title' | 'client' | 'talents' | 'until'> & Partial<Pick<Shortlist, 'words' | 'days' | 'row'>>) => box.put('shortlist', { id: newId(), key: newKey(), by: box.me, at: Date.now(), ...part })
/** Holds for everybody the client ticked who is free, in one press. */
export function holdLiked(box: Box, one: Shortlist, now = Date.now()): Booking[] {
  if (!one.days) return []
  const span = one.days, all = box.all('booking')
  return box.together(() => (one.liked ?? []).filter((id) => !all.some((each) => each.talent === id && holds(each, now) && each.title === one.title && each.from === span.from)).flatMap((id) => { const talent = box.one('talent', id); return talent && !(talent.off ?? []).some((day) => span.from <= day && day <= span.until) ? [hold(box, id, { ...span, client: one.client, title: one.title, ...(one.row ? { row: one.row } : {}) }, now)] : [] }))
}
/** A login of their own: it opens their space and nothing else. Only an owner gives one. */
export function giveLogin(box: Box, talent: Talent, email: string) {
  const had = loginOf(box, talent.id); if (had) return had
  return box.put('person', { id: newId(), name: talent.stage, role: talent.craft[0] ?? '', team: '', email: email.trim(), access: 'guest', talent: talent.id, zone: talent.zone, ...(talent.photo ? { photo: talent.photo } : {}) })
}
export const mayGiveLogin = (box: Box) => isOwner(box.one('person', box.me))
/** Kept by the server first, then named: a name with no file behind it is never seen. One after another, so a big film does not starve the next. */
export async function putUp(box: Box, files: File[], onOne: (n: number, wrong?: string) => void): Promise<Kept[]> {
  const out: Kept[] = []
  for (const [n, file] of files.entries()) { const id = newId(); try { if (!box.source.keepFile) throw new Error(''); await box.source.keepFile(id, file); out.push(box.put('file', { id, name: file.name, folder: null, type: file.type, size: file.size, by: box.me, at: Date.now() })); onOne(n) } catch (error) { onOne(n, error instanceof Error ? error.message : String(error)) } }
  return out
}
export const soonest = (day: string) => dayAfter(day, 14)
