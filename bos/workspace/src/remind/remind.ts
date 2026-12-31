// origin: siso build. A word to a customer before they come. Who that is stands at the end of a chain (a visit, its pet, its owner), what it
// says is one message for all of them, and it leaves by itself only where that is allowed. Whatever cannot, a person sends with one press.
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { newId, type Field, type Lang, type Row, type Rule, type Saying, type Table, type Thread, type Took } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import { threadOf } from '../inbox/mail.ts'
import { shown, sureOf } from '../base/phones.ts'
import { answer, blanksOf, calledBy, fillBlanks, goesOut, isFree } from '../inbox/threads.ts'
import { dayAt, dayKey, isDone, list, momentAt, timeIn } from '../fields/values.ts'
import { dateOf, isOff } from './left.ts'

const DAY = 86_400_000
/** Whoever works here or brings something is no customer, even when their number is the first one found. */
const OURS = /\b(team|staff|crew|employees?|trainers?|coach(es)?|teachers?|instructors?|stylists?|barbers?|therapists?|doctors?|nurses?|drivers?|cleaners?|pairs?|technicians?|mechanics?|suppliers?|firms?|venues?|contractors?|couriers?|nhan vien|doi ngu|tho|tai xe|giao vien|huan luyen vien|bac si|nha cung cap|nha thau)\b/
const THEIRS = /\b(customers?|clients?|guests?|members?|patients?|tenants?|owners?|students?|pupils?|parents?|buyers?|khach|khach hang|thanh vien|hoc vien|benh nhan|phu huynh|nguoi thue|chu nuoi)\b/

export interface Way { /** The links that lead there, one after the other. */ path: string[]; table: Table; phone?: string; email?: string }
/** Whom a row of this table is for, the likeliest first: the table that says it holds customers, and the shorter way to it. */
export function waysTo(box: Pick<Box, 'one'>, table: Table): Way[] {
  const out: (Way & { rank: number })[] = [], seen = new Set([table.id])
  let heap: { table: Table; path: string[] }[] = [{ table, path: [] }]
  for (let far = 0; far < 3; far++) {
    const next: typeof heap = []
    for (const { table: one, path } of heap) {
      const name = fold(one.name), ours = path.length > 0 && OURS.test(name), phone = one.fields.find((field) => field.type === 'phone')?.id, email = one.fields.find((field) => field.type === 'email')?.id
      if (ours) continue
      if (phone || email) out.push({ path, table: one, ...(phone ? { phone } : {}), ...(email ? { email } : {}), rank: far * 2 + (THEIRS.test(name) ? 0 : 1) })
      for (const field of one.fields) { const to = field.type === 'link' && field.to && !seen.has(field.to) ? box.one('table', field.to) : undefined; if (to) { seen.add(to.id); next.push({ table: to, path: [...path, field.id] }) } }
    }
    heap = next
  }
  return out.sort((a, z) => a.rank - z.rank)
}

export interface Reach { /** The row they are. */ id: string; name: string; /** How they are spoken to. */ called: string; /** As it is written down. */ phone?: string; /** As the world dials it: only when that is certain. */ number?: string; email?: string; thread?: Thread }
/** Everybody a row is for: a class has many members. The first way that leads to somebody with a number or an address, else whoever is there. */
export function reachOf(box: Box, row: Row, ways: Way[]): Reach[] {
  let bare: Reach[] = []
  for (const way of ways) {
    let rows = [row]
    for (const field of way.path) rows = rows.flatMap((one) => list(one.values[field]).flatMap((id) => box.one('row', id) ?? [])).filter((one) => !one.bin)
    const all = [...new Map(rows.map((one) => [one.id, one])).values()].map((one): Reach => {
      const phone = way.phone && String(one.values[way.phone] ?? '').trim() || undefined, email = way.email && String(one.values[way.email] ?? '').trim() || undefined, name = rowName(box, one.id).trim(), number = phone && sureOf(box, phone)
      const thread = box.all('thread').find((each) => each.row === one.id && each.wire !== 'web') ?? (number ? threadOf(box, 'whatsapp', { phone: number }) : undefined)
      return { id: one.id, name: name || shown(number), called: calledBy(name), ...(phone ? { phone } : {}), ...(number ? { number } : {}), ...(email ? { email } : {}), ...(thread ? { thread } : {}) }
    })
    if (all.some((one) => one.phone || one.email || one.thread)) return all
    if (!bare.length) bare = all
  }
  return bare
}

/** The reminder of a table: a rule that writes to the customer some days before a date. */
export const reminderOf = (box: Pick<Box, 'all'>, table: string) => box.all('rule').filter((one) => one.when.is === 'day' && one.when.table === table && one.when.days < 0 && one.then.some((act) => act.do === 'write')).sort((a, z) => Number(z.on) - Number(a.on) || z.at - a.at)[0]
export const USUAL = { en: 'Hello {Who}, this is {House}. We see you {When}. Can’t make it? Just answer here.', vi: 'Chào {Ai}, {Nhà} đây. Hẹn gặp bạn {Lúc}. Nếu không đến được, bạn nhắn lại giúp mình nhé.' }

/** `hand`: somebody sent it from their own phone. `moved`: they know another hour than the one that stands there now. */
export type Stand = 'no' | 'moved' | 'hand' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed'
/** A word that is older than this many days before its day was another one: "in a week" does not stand in for "tomorrow". */
const FRESH = 2
export function standOf(box: Pick<Box, 'one'>, row: Row, who: string, value: string, days = -1): Stand {
  const told = row.told?.[who]; if (!told) return 'no'
  if (told.for !== value) return 'moved'
  if (value && told.at < dayAt(value) + (Math.min(days, 0) - FRESH) * DAY) return 'no'
  return told.turn ? box.one('turn', told.turn)?.state ?? 'sent' : 'hand'
}
export const wants = (one: Stand) => one === 'no' || one === 'moved' || one === 'failed'

/** One customer on one day, with everything they come for: they get one message, not three. */
export interface Word { key: string; who?: Reach; rows: Row[]; values: string[]; at: number; stand: Stand }
export function wordsOn(box: Box, table: Table, field: Field, day: string, days = -1): Word[] {
  const ways = waysTo(box, table), heap = new Map<string, Word>()
  const rows = box.all('row').filter((one) => one.table === table.id && !one.bin && String(one.values[field.id] ?? '').startsWith(day) && !isOff(table, one)).sort((a, z) => momentAt(a.values[field.id]) - momentAt(z.values[field.id]) || a.order - z.order)
  for (const row of rows) {
    const value = String(row.values[field.id]), all = reachOf(box, row, ways)
    for (const who of all.length ? all : [undefined]) {
      const key = who?.id ?? row.id, had = heap.get(key), stand = who ? standOf(box, row, who.id, value, days) : 'no'
      if (had) { had.rows.push(row); had.values.push(value); if (!wants(had.stand) && wants(stand)) had.stand = 'moved' } else heap.set(key, { key, ...(who ? { who } : {}), rows: [row], values: [value], at: momentAt(value), stand })
    }
  }
  return [...heap.values()]
}

/** "tomorrow at 10:00 and 14:30", in the language the house writes in. `dated`: the date itself, because an "on" stands before it already. */
export function saidWhen(lang: Lang, values: string[], now = Date.now(), dated = false): string {
  const vi = lang === 'vi', place = vi ? 'vi-VN' : 'en-GB', at = dayAt(values[0]); if (Number.isNaN(at)) return ''
  const off = Math.round((at - dayAt(dayKey(now))) / DAY), times = [...new Set(values.filter((one) => timeIn(one)).map((one) => new Intl.DateTimeFormat(place, { hour: '2-digit', minute: '2-digit' }).format(momentAt(one))))]
  const day = !dated && off === 0 ? (vi ? 'hôm nay' : 'today') : !dated && off === 1 ? (vi ? 'ngày mai' : 'tomorrow') : `${vi || dated ? '' : 'on '}${new Intl.DateTimeFormat(place, { weekday: 'long', day: 'numeric', month: 'long' }).format(at)}`
  return times.length ? `${day} ${vi ? 'lúc' : 'at'} ${times.length > 1 ? `${times.slice(0, -1).join(', ')} ${vi ? 'và' : 'and'} ${times.at(-1)}` : times[0]}` : day
}
export const factsFor = (box: Pick<Box, 'one'>, lang: Lang, who: Pick<Reach, 'called'> | undefined, values: string[], now = Date.now(), dated = false): Record<string, string> => ({ who: who?.called ?? '', house: box.one('house', 'house')?.name ?? '', when: saidWhen(lang, values, now, dated) })

/** What stands in the blanks of a message WhatsApp agreed to: by its name, else in the order they are usually written. */
export const blanksFor = (one: Pick<Saying, 'words'>, vi = false): string[] => blanksOf(one.words).map((name, n) => (/when|date|day|time|ngay|gio|luc/i.test(name) ? 1 : /house|business|shop|firm|company|cua_?hang/i.test(name) ? 2 : /name|who|customer|client|ten|khach/i.test(name) ? 0 : n)).map((n) => (vi ? ['{Ai}', '{Lúc}', '{Nhà}'] : ['{Who}', '{When}', '{House}'])[n] ?? '')
/** They are filled in the language that message is in. */
export function blanksOut(one: Saying, blanks: string[], say: (blank: string, lang: Lang, dated: boolean) => string): string[] {
  const names = blanksOf(one.words), lang = one.ready?.lang.startsWith('vi') ? 'vi' : 'en'
  return blanks.map((blank, n) => say(blank, lang, new RegExp(`(^|\\s)(on|ngày)\\s*\\{\\{\\s*${names[n] ?? ''}\\s*\\}\\}`, 'i').test(one.words)))
}
/** How it reaches them. `talk`: they wrote in the last 24 hours, so our own words are allowed. `ready`: WhatsApp agreed to these words before. `hand`: a person sends it. */
export type Path = 'talk' | 'ready' | 'hand' | 'stop' | 'none'
export function pathFor(box: Pick<Box, 'one'>, who: Reach | undefined, ready?: string): Path {
  if (!who) return 'none'
  if (who.thread?.stop) return 'stop'
  if (who.thread && isFree(who.thread)) return 'talk'
  const saying = ready ? box.one('saying', ready) : undefined
  return saying && goesOut(saying) && who.number && (!who.thread || who.thread.wire === 'whatsapp') ? 'ready' : who.phone || who.email ? 'hand' : 'none'
}
export interface Out { words: string; /** The message WhatsApp agreed to, and its blanks, filled in. */ ready?: { id: string; blanks: string[] }; /** What is made is called after what set it off, so two pages make one. */ id?: string; via?: string; took?: Took }
/** Sends it where that is allowed, and says how. What a person has to send stays as it is. */
export function sendWord(box: Box, { who, rows, values }: Pick<Word, 'who' | 'rows' | 'values'>, { words, ready, id = newId(), via, took }: Out, by = box.me): Path {
  const path = pathFor(box, who, ready?.id)
  if (!who || (path !== 'talk' && path !== 'ready')) return path
  const now = Date.now(), base = `${id}.${who.id}`, said = path === 'ready' ? fillBlanks(box.one('saying', ready!.id)!.words, ready!.blanks) : words
  box.together(() => {
    const thread = who.thread ?? box.one('thread', `t.${base}`) ?? box.put('thread', { id: `t.${base}`, wire: 'whatsapp', who: { name: who.name, phone: who.number! }, row: who.id, state: 'waiting', read: {}, at: now, made: now })
    const [turn] = answer(box, thread, { id: base, words: said, ...(path === 'ready' ? { ready } : {}), ...(via ? { via } : {}), ...(took ? { took } : {}) }, by)
    tell(box, rows, values, who.id, { at: now, by, turn: turn!.id })
  })
  return path
}
const tell = (box: Box, rows: Row[], values: string[], who: string, how: { at: number; by: string; turn?: string }) => { for (const [n, one] of rows.entries()) { const row = box.one('row', one.id); if (row) box.patch('row', row.id, { told: { ...row.told, [who]: { ...how, for: values[n] ?? '' } } }) } }
/** Sent by hand, or by accident: one press either way. */
export const tellByHand = (box: Box, { who, rows, values }: Word) => { if (who) box.together(() => tell(box, rows, values, who.id, { at: Date.now(), by: box.me })) }
export const notTold = (box: Box, { who, rows }: Word) => box.together(() => { for (const one of rows) { const row = box.one('row', one.id); if (row?.told && who) { const { [who.id]: _gone, ...told } = row.told; box.patch('row', row.id, { told }) } } })

/** Whether the clock may still write about this row: not once it began, not to whoever booked after the word would have gone, not twice. */
export function mayStill(box: Box, table: Table, field: Field, row: Row, days: number, ways: Way[], now = Date.now()): boolean {
  const value = String(row.values[field.id] ?? ''); if (isOff(table, row) || isDone(table, row)) return false
  if (days < 0 && ((timeIn(value) ? momentAt(value) <= now : dayAt(value) < dayAt(dayKey(now))) || dayKey(row.made) >= dayKey(dayAt(value) + days * DAY + DAY / 2))) return false
  return reachOf(box, row, ways).some((one) => days >= 0 || wants(standOf(box, row, one.id, value, days)))
}
