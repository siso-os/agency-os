// origin: siso build. Somebody's calendar elsewhere, as hours they are busy here; and theirs here, as a calendar to read elsewhere.
import { finishInBites, worked, type Bites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import { newId, type Day, type Feed } from '../base/model.ts'
import { DAY, timesInBites, zoneOf } from '../calendar/times.ts'
import { busyIn, calendarSteps } from './ical.ts'
import { isOwner } from '../base/line.ts'
import { phoneWindow, scheduleInBites, sourcesInBites, type AgendaRules } from '../calendar/sources.ts'
import { KEY, newKey } from '../doors/keys.ts'

/** How the days that came from outside begin their names. */
export const FED = 'fed.'
/** As far ahead as anything can be booked, and a day back. */
const AHEAD = 366 * DAY, MOST_FROM = 5
/** The same time of the same event has the same name each time it is read. */
const nameOf = (said: string) => { let a = 0xdeadbeef, z = 0x41c6ce57; for (let i = 0; i < said.length; i++) { const at = said.charCodeAt(i); a = Math.imul(a ^ at, 2654435761); z = Math.imul(z ^ at, 1597334677) } return `${(z >>> 0).toString(36)}${(a >>> 0).toString(36)}` }
export function fedDays(text: string, { who, from, words, zone }: { who: string; from: string; words: string; zone: string }, now = Date.now()): Day[] {
  return busyIn(text, now - DAY, now + AHEAD, zone).busy.map((one) => ({ id: `${FED}${who}.${from}.${nameOf(`${one.id} ${one.until}`)}`, title: words, start: one.from, end: one.until, people: [who], tone: 'neutral', by: who, private: true }))
}
/** Everything they are in, for their own phone: three months back, a year ahead. Not what came from outside: they have that there. */
export function feedFile(box: Box, feed: Feed, now?: number): string {
  return worked(box, `calendar personal ${feed.id} ${now ?? 'now'}`, () => personalSteps(box, feed, now ?? Date.now()))
}
function* personalSteps(box: Box, feed: Feed, now: number): Bites<string> {
  const zone = zoneOf(box), input: Day[] = []
  for (const [n, one] of box.all('day').entries()) {
    if (n % 100 === 0) yield
    if ((!one.kind || !one.private || one.by===feed.id) && one.people.includes(feed.id) && one.says?.[feed.id] !== 'no' && !one.id.startsWith(FED)) input.push(one)
  }
  const days = yield* timesInBites(input, now - 90 * DAY, now + AHEAD, zone)
  return yield* calendarSteps(days.slice(0, 3000).map((one) => ({ id: one.id, title: one.title, start: one.start, end: one.end, ...(one.all ? { all: true, zone } : {}), ...(one.place ? { place: one.place } : {}), ...(one.about ? { about: one.about } : {}) })), now, box.one('house', 'house')!.name)
}
export const feedOf = (box: Pick<Box, 'one'>, who: string): Feed => box.one('feed', who) ?? { id: who, from: [] }
/** An address of a calendar as people paste it. */
export const isCalendar = (said: string) => /^(https?|webcals?):\/\/[^\s<>"']+\.[^\s<>"']+$/i.test(said.trim()) && said.length < 2000
export const addFrom = (box: Box, who: string, url: string) => { const feed = feedOf(box, who); if (isCalendar(url) && feed.from.length < MOST_FROM && !feed.from.some((one) => one.url === url.trim())) box.put('feed', { ...feed, from: [...feed.from, { id: newId(), url: url.trim() }] }) }
export const dropFrom = (box: Box, who: string, id: string) => { const feed = feedOf(box, who); box.put('feed', { ...feed, from: feed.from.filter((one) => one.id !== id) }) }
/** Opened, or shut: a new address each time, so the old one finds nothing. */
export const openOurs = (box: Box, who: string, on: boolean) => { const { key: _key, ...feed } = feedOf(box, who); box.put('feed', { ...feed, ...(on ? { key: newKey() } : {}) }) }

/** An additional phone subscription, never an expansion of a previously shared personal link.
 *  Only a workspace projected for this subscriber may be passed in. */
export function combinedFile(box: Box, rules: AgendaRules, now?: number): string {
  // A retry gets a new scoped box and another wall clock reading. The default time belongs to the first attempt.
  return worked(box, `calendar combined ${JSON.stringify([box.me,rules,now])}`, () => combinedSteps(box,rules,now ?? Date.now()))
}
export const combinedFileBites = (box: Box, rules: AgendaRules, now = Date.now()) => finishInBites(combinedSteps(box,rules,now))
function* combinedSteps(box: Box, rules: AgendaRules, now: number): Bites<string> {
  const zone=zoneOf(box), {from,until}=phoneWindow(now,rules.months,zone)
  const days=(yield* scheduleInBites(box,from,until,rules)).days.filter(d=>!d.id.startsWith(FED) && (!d.private || d.by===box.me || (!d.resource && !!d.kind && isOwner(box.one('person',box.me)))))
  const other=(yield* sourcesInBites(box,from,until,rules)).flatMap(b=>b.days)
  const items=[...days,...other].sort((a,b)=>a.start-b.start).slice(0,3000)
  return yield* calendarSteps(items.map(({id,title,start,end,all})=>({id,title,start,end,all,zone})),now,box.one('house','house')?.name)
}

/** The key is personal. Membership, current role and source settings are checked again on every refresh. */
export function calendarResponse(box: Box, scoped:(who:string)=>Box, request:{who?:string; key?:string}, now?:number) {
  const rules=box.one('agenda','agenda'), headers={'cache-control':'private, no-store','x-content-type-options':'nosniff'}
  const off=()=>new Response(null,{status:403,headers})
  if(!rules?.phone) return off()
  const who=request.who ?? (request.key && KEY.test(request.key) ? box.all('feed').find(f=>f.subscription===request.key)?.id : undefined)
  const person=box.one('person',who)
  if(!person || person.left || person.agent || person.access==='guest') return off()
  const own=scoped(person.id)
  if(!own.one('agenda','agenda')?.phone || own.me!==person.id) return off()
  return new Response(combinedFile(own,rules,now),{headers:{...headers,'content-type':'text/calendar; charset=utf-8','content-disposition':'inline; filename="calendar.ics"'}})
}
