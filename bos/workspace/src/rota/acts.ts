// origin: siso build. What can be done to a plan. A change stays a draft until everybody is told; a shift that changes hands is told to
// both at once, since both have said yes. No page here: a button, Home and a tool do the same.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { same } from '../base/merge.ts'
import { newId, type Duty, type Give, type Lang, type Told } from '../base/model.ts'
import { offOn } from '../calendar/free.ts'
import { DAY, wallOf, zoneOf } from '../calendar/times.ts'
import type { Put } from './fill.ts'
import { MINUTE, dayAt, dayAfter, moment, mondayOn, rulesOf, shown } from './plan.ts'
import { sayNews, sayShift, type Line } from './say.ts'
import { PARTS, asTold, known, mayPlan, toldNow } from './who.ts'
import { waitsGive } from './word.ts'

const langOf = (box: Box): Lang => box.one('house', 'house')?.lang ?? 'en'
const notify = (box: Box, to: string | undefined, words: string, id: string) => { const one = to && to !== box.me ? box.one('person', to) : undefined; if (one && !one.left && !one.agent) box.put('notice', { id: newId(), to: one.id, by: box.me, at: Date.now(), words, on: { of: 'duty', id } }) }

/** Not as everybody was told it. */
export const changed = (one: Duty) => !!one.off || !one.told || PARTS.some((key) => !same(one[key], one.told![key]))
export const add = (box: Box, one: Pick<Duty, 'start' | 'end'> & Partial<Duty>): Duty => box.put('duty', { ...one, id: one.id ?? newId(), by: box.me, at: Date.now() })
/** Somebody else on it because its owner is off or cannot: this once, so a copy of the week gives it back. */
const lent = (box: Box, one: Duty, who: string | undefined): string | undefined => {
  if (one.for === who) return
  const had = one.who ? box.one('person', one.who) : undefined
  return one.for ?? (had && who && (one.give?.by === had.id || offOn(box, had, dayAt(one.start, zoneOf(box)))) ? had.id : undefined)
}
export function change(box: Box, id: string, part: Partial<Pick<Duty, (typeof PARTS)[number]>>) {
  const one = box.one('duty', id)
  if (one) box.patch('duty', id, { ...part, ...('who' in part && part.who !== one.who ? { for: lent(box, one, part.who), give: undefined } : {}), off: undefined })
}
export const takeOut = (box: Box, one: Duty) => (one.told ? box.patch('duty', one.id, { off: true, give: undefined }) : box.drop('duty', one.id))
export const putBack = (box: Box, one: Duty) => { const was = asTold(one); if (was) box.put('duty', { ...was, told: one.told, for: one.for }) }
/** What was proposed becomes part of the draft. */
export const takePuts = (box: Box, puts: Put[]): string[] => box.together(() => puts.map((put) => { if (put.into) { change(box, put.into, { who: put.who, start: put.start, end: put.end }); return put.into } return add(box, { who: put.who, start: put.start, end: put.end, post: put.post, place: put.place }).id }))

export interface News { who: string; lines: Line[] }
/** What each person would hear. `''` are the ones open to whoever wants them. */
export function newsOf(duties: Duty[]): News[] {
  const out = new Map<string, Line[]>(), tell = (who: string, line: Line) => { const list = out.get(who); if (list) list.push(line); else out.set(who, [line]) }
  for (const one of duties) {
    if (!changed(one)) continue
    const was = one.told, now = one.off ? undefined : one
    if (was && now && was.who === now.who) tell(now.who ?? '', { id: one.id, was, now })
    else { if (was) tell(was.who ?? '', { id: one.id, was }); if (now) tell(now.who ?? '', { id: one.id, now }) }
  }
  return [...out].map(([who, lines]) => ({ who, lines: lines.sort((a, z) => (a.now ?? a.was)!.start - (z.now ?? z.was)!.start) }))
}
/** Nobody hears about a day that is over. */
export const ahead = (news: News[], now = Date.now()) => news.flatMap((one) => { const lines = one.lines.filter(({ was, now: is }) => Math.max(was?.end ?? 0, is?.end ?? 0) > now); return one.who && lines.length ? [{ ...one, lines }] : [] })
export function tellAll(box: Box, duties: Duty[], monday: string): number {
  const mine = duties.filter((one) => changed(one) && mayPlan(box, box.me, one.who) && (!one.told || mayPlan(box, box.me, one.told.who))), news = ahead(newsOf(mine)), posts = new Map(box.all('post').map((one) => [one.id, one])), zone = zoneOf(box), lang = langOf(box)
  box.together(() => {
    for (const one of mine) if (one.off) box.drop('duty', one.id); else box.patch('duty', one.id, { told: toldNow(one), ...(one.told && one.told.who !== one.who ? { give: undefined } : {}) })
    for (const { who, lines } of news) notify(box, who, sayNews(lines, posts, zone, lang, monday), (lines.find((line) => line.now) ?? lines[0]!).id)
  })
  return news.length
}

/** Last week again, without what was only that week: whoever was off is back on their own shifts, whoever stepped in is not on them,
 *  and nobody is put on a day they are off. */
export function copyWeek(box: Box, from: string, to: string): number {
  const zone = zoneOf(box), days = Math.round((wallOf(to) - wallOf(from)) / DAY), start = moment(from, 0, zone), end = moment(dayAfter(from, 7), 0, zone), over = (at: number) => { const wall = shown(at, zone); return moment(dayAfter(dayAt(at, zone), days), wall % DAY / MINUTE, zone) }
  const rules = rulesOf(box, box.all('duty'), to), list = box.all('duty').filter((one) => !one.off && one.start >= start && one.start < end && (one.for ?? one.who) && mayPlan(box, box.me, one.for ?? one.who))
  let many = 0
  box.together(() => {
    for (const one of list) {
      const whose = one.for ?? one.who!, copy = { start: over(one.start), end: over(one.end), post: one.post, place: one.place }, wrong = rules.wrong({ ...copy, who: whose })
      if (wrong.some((each) => each.what === 'twice')) continue
      const put = add(box, { ...copy, who: box.one('person', whose)?.left || wrong.some((each) => each.what === 'off') ? undefined : whose })
      rules.set(put.id, put); many++
    }
  })
  return many
}

// A shift that is given away.
const give = (box: Box, one: Duty, give: Give | undefined) => box.patch('duty', one.id, { give })
const told = (one: Duty): Told => one.told ?? one
export const offer = (box: Box, one: Duty, to?: string) => box.together(() => { give(box, one, { by: box.me, at: Date.now(), to }); const zone = zoneOf(box), lang = langOf(box), said = sayShift(told(one), zone, lang); notify(box, to, lang === 'vi' ? `nhờ bạn nhận ca ${said}` : `asks if you can take ${said}`, one.id) })
export const cannot = (box: Box, one: Duty, why?: string) => give(box, one, { by: box.me, at: Date.now(), cant: true, why: why || undefined })
export const keep = (box: Box, one: Duty) => give(box, one, undefined)
export const refuse = (box: Box, one: Duty) => box.together(() => { const by = one.give?.by, lang = langOf(box), said = sayShift(told(one), zoneOf(box), lang); give(box, one, undefined); notify(box, by, lang === 'vi' ? `không nhận được ca ${said}` : `cannot take ${said}`, one.id) })
/** What stands in the way of this person on it, as everybody knows the week. */
export const against = (box: Box, one: Duty, who: string) => { const as = asTold(one) ?? one; return rulesOf(box, known(box), mondayOn(dayAt(as.start, zoneOf(box)))).wrong({ ...as, who }) }
export const take = (box: Box, one: Duty) => { const [wrong] = against(box, one, box.me); give(box, one, { ...(one.give ?? { at: Date.now() }), taker: box.me, wrong: wrong?.what }) }
export const untake = (box: Box, one: Duty) => { const { taker: _taker, wrong: _wrong, ...rest } = one.give!; give(box, one, rest.by ? rest : undefined) }
export const mayAgree = (box: Box, one: Duty) => !!one.give?.taker && (waitsGive(box, one).includes(box.me) || mayPlan(box, box.me, one.told?.who))
/** The last word of whoever plans. */
export function agree(box: Box, id: string) {
  const one = box.one('duty', id), taker = one?.give?.taker
  if (!one?.told || !taker) return
  const had = one.told.who, lang = langOf(box), said = sayShift(one.told, zoneOf(box), lang), name = (who: string) => called(box.one('person', who))
  box.together(() => {
    box.patch('duty', id, { ...(one.who === had ? { who: taker } : {}), told: { ...one.told!, who: taker, at: Date.now() }, for: had && had !== taker ? one.for ?? had : one.for, give: undefined })
    notify(box, taker, lang === 'vi' ? `đồng ý: ca ${said} là của bạn` : `said yes: ${said} is yours`, id)
    notify(box, had, lang === 'vi' ? `đồng ý: ${name(taker)} làm ca ${said} thay bạn` : `said yes: ${name(taker)} has your shift on ${said}`, id)
  })
}
export function decline(box: Box, id: string) {
  const one = box.one('duty', id), taker = one?.give?.taker
  if (!one || !taker) return
  const lang = langOf(box), said = sayShift(told(one), zoneOf(box), lang)
  box.together(() => { untake(box, one); notify(box, taker, lang === 'vi' ? `chưa đồng ý để bạn nhận ca ${said}` : `said no to you taking ${said}`, id) })
}
