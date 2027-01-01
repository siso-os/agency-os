// origin: siso build. What holds for a talk with a customer, whichever wire it came by: whose turn it is, how long they wait, what may
// be sent now, and what sending does. No page in here: agents, automations and the server use the same lines.
import { called, calledBy } from '../base/called.ts'
export { calledBy, firstName } from '../base/called.ts'
import type { Box } from '../base/box.ts'
import { newId, type Brief, type Lang, type Person, type Row, type Saying, type Thread, type Turn } from '../base/model.ts'
import { awayNow } from '../base/line.ts'
import { hoursOf, openFor, type Doors } from './opening.ts'
import { hasPhone } from '../base/phones.ts'
import { heapOf, type Heap } from './heap.ts'

export { hoursOf, isOpen, USUAL_HOURS } from './opening.ts'
export { HEAPS, heapOf, isFresh, isMine, type Heap } from './heap.ts'
export const HOUR = 3_600_000, WINDOW = 24 * HOUR
/** Those we owe an answer first, whoever has waited longest on top; the others by the last word; what was put off by when it comes back. */
export function inHeap(all: Thread[], heap: Heap, now = Date.now()): Thread[] {
  const some = all.filter((one) => heapOf(one, now) === heap)
  return some.sort(heap === 'open' ? (a, z) => Number(!a.since) - Number(!z.since) || (a.since ?? a.until ?? a.at) - (z.since ?? z.until ?? z.at) : heap === 'later' ? (a, z) => (a.until ?? 0) - (z.until ?? 0) : (a, z) => z.at - a.at)
}
export const turnsOf = (all: Turn[], thread: string) => all.filter((one) => one.thread === thread).sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1))
/** Where a talk opens: at the first thing they said that you have not read and nobody here has answered since (a rule's own reply is no answer). Nothing like that: at its end. */
export function startOf(turns: readonly Turn[], read: number): Turn | undefined {
  const answered = turns.findLastIndex((one) => one.way === 'out' && !one.via && one.state !== 'failed')
  return turns.find((one, n) => n > answered && one.way === 'in' && one.at > read)
}

/** How far their patience is used up, in the hours we are open: 1 is as long as somebody should wait at most. */
export const waited = (one: Pick<Thread, 'since'>, house: Partial<Doors> | undefined, now = Date.now()) => (one.since ? openFor(house, one.since, now) / (Math.max(1, hoursOf(house).soon) * 60_000) : 0)
export const tooLong = (one: Thread, house: Partial<Doors> | undefined, now = Date.now()) => heapOf(one, now) === 'open' && waited(one, house, now) >= 1

/** Until when we may write in our own words. `Infinity` on our own website and email, 0 where they never wrote. */
export const freeUntil = (one: Thread) => (one.wire === 'web' || one.wire === 'email' ? Infinity : one.heard ? one.heard + WINDOW : 0)
export const isFree = (one: Thread, now = Date.now()) => now < freeUntil(one)

const BLANK = /\{\{\s*(\w+)\s*\}\}/g
/** The blanks of a ready message, once each, in the order WhatsApp counts them. */
export function blanksOf(words: string): string[] {
  const all = [...new Set([...words.matchAll(BLANK)].map((one) => one[1]!))]
  return all.every((one) => /^\d+$/.test(one)) ? all.sort((a, z) => Number(a) - Number(z)) : all
}
export const fillBlanks = (words: string, blanks: string[]) => { const names = blanksOf(words); return words.replace(BLANK, (whole, name: string) => blanks[names.indexOf(name)]?.trim() || whole) }
/** "{Name}" and "{Me}" in words that were kept, for this customer and from this person. */
export const meant = (words: string, thread: Thread, me: Person | undefined, lang?: Lang) => words.replace(/\{(name|tên|me|tôi)\}/gi, (_, said: string) => (/^(name|tên)$/i.test(said) ? calledBy(thread.who.name, lang) : called(me, lang)))

export interface Say { /** A rule names what it writes, so two pages that both run it send one. */ id?: string; words: string; files?: string[]; ready?: Turn['ready']; to?: string; via?: string; took?: Turn['took']; /** The kept line it was made from. */ saying?: string }
/** An answer on its way. Every file goes by itself, the words with the first: that is how the other side gets them. */
export function answer(box: Box, thread: Thread, { id, words, files = [], ready, to, via, took, saying }: Say, by = box.me): Turn[] {
  const now = Date.now(), base = { thread: thread.id, way: 'out' as const, by, state: 'sending' as const, ...(via ? { via } : {}), ...(took ? { took } : {}) }
  const all: Turn[] = thread.wire === 'email'
    ? [{ ...base, id: id ?? newId(), at: now, words, ...(files.length ? { files } : {}), ...(ready ? { ready } : {}), ...(saying ? { saying } : {}), ...(to ? { to } : {}) }]
    : (files.length ? files : [undefined]).map((file, n) => ({ ...base, id: !n && id ? id : newId(), at: now + n, words: n ? '' : words, ...(file ? { files: [file] } : {}), ...(ready && !n ? { ready } : {}), ...(saying && !n ? { saying } : {}), ...(to && !n ? { to } : {}) }))
  box.together(() => { for (const one of all) box.put('turn', one); if (via) box.patch('thread', thread.id, { at: now }); else moveOn(box, thread, now, by) })
  return all
}
/** It is their turn now. Whoever answers first keeps the customer, unless it is an agent; what a rule wrote leaves them waiting for us. */
export function moveOn(box: Box, thread: Thread, now: number, by: string) {
  const { since: _since, until: _until, typing, ...rest } = thread, still = Object.fromEntries(Object.entries(typing ?? {}).filter(([id]) => id !== by)), agent = box.one('person', by)?.agent
  box.put('thread', { ...rest, state: 'waiting', at: now, ...(Object.keys(still).length ? { typing: still } : {}), ...(!thread.whose && !agent ? { whose: by } : {}) })
}
export function note(box: Box, thread: Thread, words: string, by = box.me): Turn {
  const now = Date.now(), one: Turn = { id: newId(), thread: thread.id, way: 'note', by, at: now, words }
  box.together(() => {
    box.put('turn', one)
    for (const [, id] of words.matchAll(/@\[person:([^\]]+)\]/g)) if (id !== by && box.one('person', id)) box.put('notice', { id: newId(), to: id!, by, at: now, words: words.replace(/@\[person:([^\]]+)\]/g, (_, who: string) => `@${box.one('person', who)?.name ?? ''}`).slice(0, 80), on: { of: 'thread', id: thread.id } })
  })
  return one
}
/** Theirs from now on; they hear of it, unless they took it themselves. */
export function give(box: Box, thread: Thread, to: string | undefined, by = box.me, words = '', brief?: Omit<Brief, 'to'>) {
  if (thread.whose === to) return
  box.together(() => {
    if (to && to !== by && brief && Object.values(brief).some(Boolean)) box.put('turn', { id: newId(), thread: thread.id, way: 'note', by, at: Date.now(), words: Object.values(brief).filter(Boolean).join('\n'), brief: { to, ...brief } })
    box.patch('thread', thread.id, { whose: to })
    if (to && to !== by) box.put('notice', { id: newId(), to, by, at: Date.now(), words, on: { of: 'thread', id: thread.id } })
  })
}
export const setState = (box: Box, thread: Thread, state: Heap, until?: number) => box.patch('thread', thread.id, { state, until: state === 'later' ? until : undefined, ...(state === 'done' ? { since: undefined } : {}) })

/** Who takes the next one: works here, is here, and has the fewest who wait. Nobody away, busy, or gone. */
export function nextFor(box: Box, among: string[] = [], now = Date.now()): string | undefined {
  const here = box.all('person').filter((one) => !one.agent && !one.left && one.access !== 'guest' && one.presence === 'here' && !awayNow(box, one, now) && (!among.length || among.includes(one.id)))
  const load = new Map(here.map((one) => [one.id, { open: 0, last: 0 }]))
  for (const one of box.all('thread')) { const own = load.get(one.whose ?? ''); if (own) { own.last = Math.max(own.last, one.made); if (heapOf(one, now) === 'open') own.open += 1 } }
  return here.sort((a, z) => load.get(a.id)!.open - load.get(z.id)!.open || load.get(a.id)!.last - load.get(z.id)!.last)[0]?.id
}

/** An answer somebody else sent since I began to write: shown before mine goes after it. */
export const crossed = (turns: Turn[], me: string, begun: number | undefined) => (begun ? turns.findLast((one) => one.way === 'out' && one.by !== me && one.at > begun && one.state !== 'failed') : undefined)
/** Whoever wrote within this long is writing still. */
export const TYPING = 12_000
export const writing = (one: Thread, me: string, now = Date.now()) => Object.entries(one.typing ?? {}).filter(([id, at]) => id !== me && now - at < TYPING).map(([id]) => id)

/** The row somebody is, by number or address, in any table that has a field for one. */
export function rowFor(box: Pick<Box, 'all' | 'one'>, who: { phone?: string; email?: string }): Row | undefined {
  const theirs = hasPhone(box, who.phone ?? '')
  for (const table of box.all('table')) {
    const on = table.fields.filter((one) => (one.type === 'phone' && who.phone) || (one.type === 'email' && who.email))
    if (on.length) { const row = box.all('row').find((one) => one.table === table.id && !one.bin && on.some((field) => { const value = String(one.values[field.id] ?? ''); return field.type === 'phone' ? theirs(value) : value.toLowerCase() === who.email!.toLowerCase() })); if (row) return row }
  }
}
/** What points at them, whichever table it is in. */
export function linked(box: Pick<Box, 'all'>, row: string | undefined): { table: string; row: Row }[] {
  if (!row) return []
  const on = box.all('table').flatMap((table) => table.fields.filter((one) => one.type === 'link').map((field) => [table.id, field.id] as const))
  return box.all('row').flatMap((one) => (!one.bin && on.some(([table, field]) => one.table === table && Array.isArray(one.values[field]) && (one.values[field] as string[]).includes(row)) ? [{ table: one.table, row: one }] : []))
}
export const isReady = (one: Saying) => !!one.ready
export const goesOut = (one: Saying) => one.ready?.state === 'yes'
