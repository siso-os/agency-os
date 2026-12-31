// origin: a partner's rules, taken over as code and set on the box.
// Who wants to hear when a thing is back. They stand in line for it: whoever asked first is told first, never more people than there are pieces, and
// each of them once. What goes out goes the one way out (`server/due.ts`), and only if it is still there when its turn comes.
import type { Box } from '../base/box.ts'
import { newId, type Lang, type Table, type Row, type Thread, type Wait } from '../base/model.ts'
import { hasPhone, samePhone, sureOf } from '../base/phones.ts'
import { answer, isFree, rowFor } from '../inbox/threads.ts'
import { addressOk, EMAIL } from '../booking/book.ts'
import { nameFor } from '../booking/tell.ts'
import { standOf, stockOf } from '../stock/stock.ts'

type Here = Pick<Box, 'all' | 'one'>
/** So long a piece is left to whoever was told of it, before the next one hears. */
export const TURN = 48 * 3_600_000
/** The most one person waits for. */
export const MOST = 20
const LONG = { name: 80, phone: 24, email: 120 }

/** How many are free to be sold: neither gone nor kept for somebody. Nothing: nobody counts them. */
export function freeOf(box: Here, id: string | undefined): number | undefined {
  const row = box.one('row', id), table = box.one('table', row?.table); if (!row || row.bin || !table || !stockOf(table)) return undefined
  const { level, held } = standOf(box as Box, table, row); return level === undefined ? undefined : Math.max(0, Math.floor(level - held))
}
/** Only for what is not there can somebody wait. */
export const isAway = (box: Here, id: string): boolean => freeOf(box, id) === 0
const isOpen = (one: Wait) => !one.told && !one.off
const inLine = (a: Wait, z: Wait) => a.at - z.at || (a.id < z.id ? -1 : 1)
/** Everybody in line for it, whoever asked first on top. */
export const lineFor = (box: Pick<Box, 'all'>, thing: string): Wait[] => box.all('wait').filter((one) => one.thing === thing && isOpen(one)).sort(inLine)
/** One person, however they wrote their number. */
export const isSame = (a: Pick<Wait, 'who' | 'row'>, z: Pick<Wait, 'who' | 'row'>): boolean => (!!a.row && a.row === z.row) || (!!a.who.phone && !!z.who.phone && samePhone(a.who.phone, z.who.phone)) || (!!a.who.email && a.who.email.toLowerCase() === z.who.email?.toLowerCase())

export interface Asked { thing: string; n?: number; name?: string; phone?: string; email?: string; row?: string; thread?: string; from: Wait['from']; lang?: Lang; /** They said they want to be told. */ yes: boolean; by?: string }
export type Not = 'yes' | 'reach' | 'here' | 'gone'
const cut = (value: string | undefined, most: number) => (value ?? '').replace(/\s+/g, ' ').trim().slice(0, most)
/** Why nobody is put down for it. */
export function whyNot(box: Here, one: Asked): Not | undefined {
  const row = box.one('row', one.thing), thread = box.one('thread', one.thread), email = cut(one.email, LONG.email), phone = cut(one.phone, LONG.phone)
  if (!row || row.bin) return 'gone'
  if (!one.yes) return 'yes'
  if ((email && !EMAIL.test(email)) || (phone && !addressOk(phone)) || !(email || phone || thread)) return 'reach'
  return isAway(box, one.thing) ? undefined : 'here'
}
/** Puts them in line. Whoever stands there already keeps their place, and what they want now is what counts. */
export function putDown(box: Box, one: Asked, now = Date.now()): { ok: true; id: string; again: boolean } | { ok: false; why: Not } {
  const why = whyNot(box, one); if (why) return { ok: false, why }
  const thread = box.one('thread', one.thread), typed = cut(one.phone, LONG.phone), phone = (typed && sureOf(box, typed)) || typed || thread?.who.phone, email = cut(one.email, LONG.email) || (thread?.who.handle?.includes('@') ? thread.who.handle : ''), name = cut(one.name, LONG.name) || thread?.who.name || ''
  const row = one.row ?? thread?.row ?? rowFor(box, { ...(phone ? { phone } : {}), ...(email ? { email } : {}) })?.id, n = Math.min(MOST, Math.max(1, Math.floor(one.n ?? 1) || 1)), who: Wait['who'] = { name, ...(phone ? { phone } : {}), ...(email ? { email } : {}) }
  const had = lineFor(box, one.thing).find((each) => isSame(each, { who, row }) || (!!one.thread && each.thread === one.thread))
  if (had) { if (had.n !== n) box.patch('wait', had.id, { n }); return { ok: true, id: had.id, again: true } }
  const id = newId(); box.put('wait', { id, thing: one.thing, n, who, ...(row ? { row } : {}), ...(one.thread ? { thread: one.thread } : {}), from: one.from, lang: one.lang ?? box.one('house', 'house')!.lang, yes: now, by: one.by ?? box.me, at: now })
  return { ok: true, id, again: false }
}
/** They bought it since they were told: what is free says so already. */
const bought = (box: Here, one: Wait): boolean => box.all('order').some((each) => each.at >= one.told!.at && each.state !== 'cancelled' && each.lines.some((line) => line.stock === one.thing) && ((!!one.row && each.row === one.row) || (!!one.who.phone && !!each.placed?.phone && hasPhone(box, one.who.phone)(each.placed.phone))))
/** Whose turn it is, of everybody in line for this: one piece for each, and those told a moment ago still have theirs. */
export function turnFor(box: Here, thing: string, now = Date.now()): Wait[] {
  let left = freeOf(box, thing) ?? 0; if (left < 1) return []
  for (const one of box.all('wait')) if (one.thing === thing && one.told && one.told.at > now - TURN && !bought(box, one)) left -= Math.max(1, one.n)
  const out: Wait[] = []
  for (const one of lineFor(box, thing)) { if (left < 1) break; if (out.some((each) => isSame(each, one))) continue; out.push(one); left -= one.n }
  return out
}
/** Marks whose turn it is, and takes the mark off where it is gone again. Gives how many were marked. */
export function markTurns(box: Box, now = Date.now()): number {
  const open = box.all('wait').filter(isOpen), turn = new Set([...new Set(open.map((one) => one.thing))].flatMap((id) => turnFor(box, id, now).map((one) => one.id))); let n = 0
  box.together(() => { for (const one of open) { if (turn.has(one.id) && !one.due) { box.patch('wait', one.id, { due: now }); n += 1 } else if (one.due && !turn.has(one.id)) box.patch('wait', one.id, { due: undefined }) } })
  return n
}
export type How = NonNullable<Wait['told']>['how']
/** They know. Whoever stands in line twice for it is out of it with this. */
export function toldThem(box: Box, id: string, how: How, by = box.me, now = Date.now()): void {
  const one = box.one('wait', id); if (!one || !isOpen(one)) return
  box.together(() => { for (const each of lineFor(box, one.thing)) if (each.id === id || isSame(each, one)) box.patch('wait', each.id, { told: { at: now, how, by } }) })
}
/** They do not want to hear any more, or somebody here took them off. */
export function takeOff(box: Box, id: string, by = box.me, now = Date.now()): void { const one = box.one('wait', id); if (one && isOpen(one)) box.patch('wait', id, { off: { at: now, by }, due: undefined }) }

/** Is it still their turn, right before the word goes? */
export const stillTurn = (box: Here, id: string, due: number, now = Date.now()): boolean => { const one = box.one('wait', id); return !!one && isOpen(one) && one.due === due && turnFor(box, one.thing, now).some((each) => each.id === id) }
export interface Word { wait: Wait; head: string; words: string; /** Where it goes. `hand`: nothing of ours reaches them, so somebody rings. */ ways: ({ way: 'email' | 'sms'; to: string } | { way: 'talk'; thread: Thread })[] }
/** What the thing is called, as a customer knows it. */
export const calledIn = (box: Here, id: string): string => { const row = box.one('row', id) as Row | undefined, table = box.one('table', row?.table) as Table | undefined; return row && table ? String(row.values[table.fields[0]!.id] ?? '') : '' }
/** The words for whoever's turn it is, and how each can be reached. `link` makes the address of its page in the shop. */
export function wordsDue(box: Box, now = Date.now(), link?: (thing: string, lang: Lang) => string | undefined): Word[] {
  const house = box.one('house', 'house')!
  return box.all('wait').filter((one) => isOpen(one) && !!one.due).sort(inLine).flatMap((wait): Word[] => {
    const thing = calledIn(box, wait.thing), vi = wait.lang === 'vi', name = nameFor(wait.who.name), page = link?.(wait.thing, wait.lang), thread = box.one('thread', wait.thread), number = wait.who.phone && sureOf(box, wait.who.phone); if (!thing || thread?.stop) return []
    const words = vi ? `Chào ${name || 'bạn'}, ${house.name} đây. ${thing} đã có hàng trở lại.` : `Hello${name ? ` ${name}` : ''}, this is ${house.name}. ${thing} is back.`
    return [{ wait, head: `${house.name}: ${vi ? `${thing} đã có lại` : `${thing} is back`}`, words: page ? `${words} ${page}` : words, ways: [...(thread?.wire === 'whatsapp' && isFree(thread, now) ? [{ way: 'talk' as const, thread }] : []), ...(wait.who.email ? [{ way: 'email' as const, to: wait.who.email }] : []), ...(number ? [{ way: 'sms' as const, to: `+${number}` }] : [])] }]
  })
}
/** Whoever wrote with us a moment ago is told there, once. */
export function sayBack(box: Box, now = Date.now(), link?: (thing: string, lang: Lang) => string | undefined): number {
  let n = 0
  for (const { wait, words, ways } of wordsDue(box, now, link)) { const talk = ways[0]; if (talk?.way !== 'talk' || !stillTurn(box, wait.id, wait.due!, now)) continue; box.together(() => { answer(box, talk.thread, { id: `back.${wait.id}`, words }, wait.by); toldThem(box, wait.id, 'talk', wait.by, now) }); n += 1 }
  return n
}
