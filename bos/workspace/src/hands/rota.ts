// origin: siso build. Who works when, for an agent: read a week with its holes and who could stand in them, put people in, fill what is
// missing, say how many are needed. All of it is a draft that only whoever plans can see; telling everybody waits for a person (`opensUp`).
import type { Box } from '../base/box.ts'
import type { Duty, Person } from '../base/model.ts'
import { zoneOf } from '../calendar/times.ts'
import { add, ahead, change, changed, newsOf, takeOut, takePuts, tellAll } from '../rota/acts.ts'
import { fill } from '../rota/fill.ts'
import { HARD, axisOf, coverOf, dayAfter, dayAt, minutesOf, moment, mondayOn, needSpans, rulesOf, shown, weekFrom } from '../rota/plan.ts'
import { layNeeds, postNamed, readNeeds, sayDays } from '../rota/read.ts'
import { SHORT, sayDay, sayTimes } from '../rota/say.ts'
import { dutiesFor, mayPlan } from '../rota/who.ts'
import { plans } from '../rota/word.ts'
import { sayWhy, sayWrong } from '../rota/words.ts'
import { addressOf, personBy, Wrong } from './names.ts'

interface Said { shift?: string; who?: string; day?: string; from?: string; until?: string; as?: string; note?: string; out?: boolean }
export interface Given { week?: string; put?: Said[]; need?: string; fill?: boolean; tell?: boolean }
const SHOWN = { ...SHORT }, onDay = (day: string) => sayDay(day, SHOWN, 'en'), isDay = (said: string) => /^\d{4}-\d\d-\d\d$/.test(said) && !Number.isNaN(Date.parse(said))
const when = (one: { start: number; end: number }, zone: string) => `${onDay(dayAt(one.start, zone))} ${sayTimes(one, zone)}`
const nameOf = (box: Box, who: string | undefined) => (who ? box.one('person', who)?.name ?? 'somebody who left' : 'OPEN'), jobOf = (box: Box, post: string | undefined) => (post ? box.one('post', post)?.name ?? '' : '')
/** One shift by its address. */
export function openDuty(box: Box, id: string): string | undefined {
  const one = dutiesFor(box, box.me).find((each) => each.id === id), zone = zoneOf(box)
  return one && `duty/${id} ${when(one, zone)}: ${nameOf(box, one.who)}${one.post ? `, ${jobOf(box, one.post)}` : ''}${one.place ? `, ${one.place}` : ''}${one.note ? `\n“${one.note}”` : ''}${one.give?.taker ? `\n${nameOf(box, one.give.taker)} would take it; that waits for a yes.` : one.give ? '\nGiven away, nobody took it yet.' : ''}${changed(one) && plans(box, box.me) ? '\nNobody has been told.' : ''}`
}
/** Who stands in every hole, if anybody can. */
function found(box: Box, monday: string) {
  const zone = zoneOf(box), duties = dutiesFor(box, box.me), days = weekFrom(monday), posts = box.all('post').filter((one) => !one.bin), near = duties.filter((one) => { const on = dayAt(one.start, zone); return on >= days[0]! && on <= days[6]! }), axis = axisOf([...near.map((one) => ({ from: shown(one.start, zone), until: shown(one.end, zone) })), ...needSpans(posts, days)])
  return { zone, duties, days, posts, near, axis, ...fill(box, duties, days, axis, monday, (who) => mayPlan(box, box.me, who)) }
}
function week(box: Box, monday: string): string {
  const { zone, duties, days, posts, near, axis, puts, left } = found(box, monday), rules = rulesOf(box, duties, monday), from = shown(moment(days[0]!, axis.cut, zone), zone), cover = coverOf(duties, posts, from, from + 7 * 86_400_000, zone), drafts = near.filter(changed), gaps = [...puts.map((one) => ({ one, said: `${nameOf(box, one.who)} could: ${sayWhy(one.why, 'en').toLowerCase()}` })), ...left.map((one) => ({ one, said: 'nobody can' }))].sort((a, z) => a.one.start - z.one.start)
  let need = 0, there = 0; for (const one of cover.posts) for (let n = 0; n < cover.slots; n++) { need += one.need[n]!; there += Math.min(one.in[n]!, one.need[n]!) }
  const heard = plans(box, box.me)
  return [
    `# ${onDay(monday)} to ${onDay(days[6]!)}: ${near.length} shifts${need ? `, ${Math.floor(there / need * 100)} % of the hours needed are filled` : ''}${heard && drafts.length ? `, ${drafts.length} not told yet` : ''}`,
    ...posts.map((post) => `${post.name}: ${post.needs.map((one) => `${sayDays(one.days, 'en')} ${one.from}–${one.until} ${one.many}`).join('; ') || 'not said how many'}. Can do it: ${post.who.map((id) => nameOf(box, id)).join(', ') || 'anybody'}.`),
    ...days.flatMap((day) => { const own = near.filter((one) => dayAt(one.start, zone) === day).sort((a, z) => a.start - z.start); return own.length ? ['', onDay(day), ...own.map((one) => { const wrong = rules.wrong(one).filter((each) => each.what !== 'busy')[0]; return `duty/${one.id} ${sayTimes(one, zone)} ${nameOf(box, one.who)}${one.post ? `, ${jobOf(box, one.post)}` : ''}${heard && changed(one) ? ' (draft)' : ''}${wrong ? ` ! ${sayWrong(wrong, zone, 'en')}` : ''}` })] : [] }),
    ...(gaps.length ? ['', 'Missing', ...gaps.map(({ one, said }) => `${when(one, zone)}${one.post ? ` ${jobOf(box, one.post)}` : ''}: ${said}`)] : need ? ['', 'Nobody is missing.'] : []),
  ].join('\n')
}
function putOne(box: Box, said: Said): string {
  const zone = zoneOf(box), id = said.shift ? addressOf(said.shift)?.[1] ?? said.shift : undefined, had = id ? dutiesFor(box, box.me).find((one) => one.id === id) : undefined
  if (id && !had) throw new Wrong(`There is no ${said.shift}.`)
  const may = (who: string | undefined) => { if (!mayPlan(box, box.me, who)) throw new Wrong(`You do not plan for ${nameOf(box, who)}.`) }
  if (had) may(had.who)
  if (said.out) { if (!had) throw new Wrong('Say which shift.'); takeOut(box, had); return `Took out ${when(had, zone)} ${nameOf(box, had.who)}` }
  const day = said.day ?? (had && dayAt(had.start, zone)), hour = (given: string | undefined, was: number | undefined, what: string) => { if (given === undefined && was !== undefined) return was; if (!/^\d{1,2}:\d\d$/.test(given ?? '')) throw new Wrong(`${what} is an hour: 18:00.`); return minutesOf(given!) }
  if (!day || !isDay(day)) throw new Wrong('day is 2026-12-24.')
  const at = (time: number) => shown(time, zone) % 86_400_000 / 60_000, from = hour(said.from, had && at(had.start), 'from'), until = hour(said.until, had && at(had.end), 'until'), post = said.as === undefined ? had?.post : postNamed(box.all('post').filter((one) => !one.bin), said.as)?.id
  if (said.as && !post) throw new Wrong(`There is no job ${said.as}. There is ${box.all('post').filter((one) => !one.bin).map((one) => one.name).join(', ') || 'none yet: say with need how many are needed'}.`)
  const who = said.who === undefined ? had?.who : /^(nobody|open|)$/i.test(said.who.trim()) ? undefined : personBy(box, said.who).id
  may(who)
  const next = { who, start: moment(day, from, zone), end: moment(until > from ? day : dayAfter(day, 1), until, zone), post, note: said.note ?? had?.note }, wrong = who ? rulesOf(box, dutiesFor(box, box.me), mondayOn(day)).wrong({ ...next, id: had?.id }) : [], hard = wrong.find((one) => HARD.has(one.what)), whose: Person | undefined = who ? box.one('person', who) : undefined
  if (hard) throw new Wrong(`${whose?.name}, ${when(next, zone)}: ${sayWrong(hard, zone, 'en')}.`)
  const made: Duty = had ? (change(box, had.id, next), { ...had, ...next }) : add(box, next)
  return `duty/${made.id} ${when(next, zone)} ${nameOf(box, who)}${post ? `, ${jobOf(box, post)}` : ''}${wrong.length ? ` ! ${wrong.map((one) => sayWrong(one, zone, 'en')).join(', ')}` : ''}`
}
export function rota(box: Box, given: Given): string {
  const zone = zoneOf(box), today = dayAt(Date.now(), zone), day = given.week ?? today
  if (!isDay(day)) throw new Wrong('week is a day in it: 2026-12-24.')
  const monday = mondayOn(day), said: string[] = []
  if ((given.need || given.put?.length || given.fill || given.tell) && !plans(box, box.me)) throw new Wrong('You plan for nobody here.')
  box.together(() => {
    if (given.need) { const need = readNeeds(given.need, today); if (!need) throw new Wrong('need reads like this: Fri 18:00 to 23:00: 2 bar, 1 kitchen. A date in place of the day is that day only.'); layNeeds(box, need); said.push(`Needed ${need.date ? onDay(need.date) : sayDays(need.days, 'en')} ${need.from}–${need.until}: ${need.needs.map((one) => `${one.many} ${one.name}`).join(', ')}`) }
    for (const one of given.put ?? []) said.push(putOne(box, one))
    if (given.fill) { const { puts, left } = found(box, monday); takePuts(box, puts); said.push(...puts.map((one) => `${when(one, zone)} ${nameOf(box, one.who)}${one.post ? `, ${jobOf(box, one.post)}` : ''}: ${sayWhy(one.why, 'en').toLowerCase()}`), ...(left.length ? [`${left.length} that nobody can do`] : puts.length ? [] : ['Nobody is missing.'])) }
    if (given.tell) { const all = dutiesFor(box, box.me).concat(box.all('duty').filter((one) => one.off)), mine = all.filter((one) => { const at = dayAt(one.told && one.off ? one.told.start : one.start, zone); return at >= monday && at < dayAfter(monday, 7) }), hears = ahead(newsOf(mine.filter(changed))); tellAll(box, mine, monday); said.push(hears.length ? `Told ${hears.map((one) => nameOf(box, one.who)).join(', ')}` : 'There was nothing new to tell.') }
  })
  return said.length ? said.join('\n') : week(box, monday)
}
