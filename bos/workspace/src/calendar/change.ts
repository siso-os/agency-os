// origin: siso build. Changing what is in the calendar: this one, this and all after it, or all of them. Each is one step of undo, and
// whoever is in it hears of it.
import { weekdayOf } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { newId, type Coming, type Day } from '../base/model.ts'
import { clock, when } from '../base/words.ts'
import { DAY, dayAfter, dayIn, firstOn, fromWall, repeats, rootOf, turned, wall, wallOf, zoneOf, type Time } from './times.ts'

export type Which = 'one' | 'after' | 'all'
const kept = ({ root, on: _on, ...one }: Time): Day => ({ ...one, id: root })
const said = (box: Box, en: string, vi: string) => (box.one('house', 'house')?.lang === 'vi' ? vi : en)
export const invitation = (title: string, lang: string) => lang === 'vi' ? `đã mời bạn tham gia “${title}”` : `invited you to “${title}”`
export const saysWhen = (one: Pick<Day, 'start' | 'all'>) => `${when(one.start)}${one.all ? '' : ` ${clock(one.start)}`}`
/** Tell everybody in it but whoever did it. What is over needs no telling. */
function tell(box: Box, people: string[], one: Day, words: string, on = true) {
  // What an agent does is told by its deed.
  if (one.kind && one.private) people=people.filter(id=>id===one.by)
  if ((one.end < Date.now() && !repeats(one)) || box.one('person', box.me)?.agent) return
  for (const id of new Set(people)) { const person = box.one('person', id); if (id !== box.me && person && !person.left && !person.agent) box.put('notice', { id: newId(), to: id, by: box.me, at: Date.now(), words, ...(on ? { on: { of: 'day' as const, id: one.id } } : {}) }) }
}
/** Its first day is one it falls on, whatever day somebody began to write it. */
export function settled(one: Day, zone: string): Day {
  if (!repeats(one)) return { ...one, repeat: undefined, skip: undefined }
  const day = dayIn(one.start, zone), first = firstOn({ ...one, skip: undefined }, day, zone)
  if (!first || first === day) return one
  const off = wallOf(first) - wallOf(day)
  return { ...one, start: fromWall(wall(one.start, zone) + off, zone), end: fromWall(wall(one.end, zone) + off, zone) }
}
/** Something new. Whoever is asked can say if they come. */
export function plan(box: Box, day: Day): Day {
  return box.together(() => {
    const others = day.people.filter((id) => id !== box.me && !box.one('person', id)?.agent), one = box.put('day', { ...settled(day, zoneOf(box)), ...(others.length ? { says: { ...(day.people.includes(box.me) ? { [box.me]: 'yes' as const } : {}) } } : {}) })
    tell(box, others, one, `${invitation(one.title, box.one('house', 'house')?.lang ?? 'en')}, ${saysWhen(one)}`)
    return one
  })
}
/** Gives the event as it stands now. */
export function change(box: Box, time: Time, part: Partial<Day>, which: Which = 'all'): Day {
  const root = box.one('day', time.root) ?? kept(time), zone = zoneOf(box), again = repeats(root), on = time.on
  const start = part.start ?? time.start, end = part.end ?? time.end, moved = start !== time.start || end !== time.end, day = dayIn(start, zone)
  return box.together(() => {
    let one: Day
    if (!again || !on) one = box.put('day', settled({ ...root, ...part, start, end }, zone))
    else if (which === 'one') {
      box.patch('day', root.id, { skip: { ...root.skip, [on]: true } })
      one = box.put('day', { ...root, ...part, id: newId(), by: box.me, start, end, repeat: undefined, skip: undefined, notes: root.notes?.[on] ? { one: root.notes[on] } : undefined, of: { day: root.id, on } })
    } else {
      const first = firstOn(root, dayIn(root.start, zone), zone), rule = part.repeat ?? turned(root.repeat!, on, day), off = (wallOf(day) - wallOf(on)) / DAY
      const skips = (from = '') => { const left = Object.keys(root.skip ?? {}).filter((key) => key >= from).map((key) => [dayAfter(key, off), true] as const); return left.length ? Object.fromEntries(left) : undefined }
      if (which === 'all' || on === first) {
        const by = wall(start, zone) - wall(time.start, zone), begin = fromWall(wall(root.start, zone) + by, zone)
        one = box.put('day', settled({ ...root, ...part, start: begin, end: fromWall(wall(begin, zone) + wall(end, zone) - wall(start, zone), zone), repeat: rule, skip: skips() }, zone))
      } else {
        box.patch('day', root.id, { repeat: { ...root.repeat!, until: dayAfter(on, -1) } })
        one = box.put('day', settled({ ...root, ...part, id: newId(), by: box.me, start, end, repeat: rule, skip: skips(on), of: { day: root.id, on } }, zone))
        // The ones changed on their own go on with the part they are in.
        for (const other of box.all('day')) if (other.of?.day === root.id && other.of.on >= on && other.id !== one.id && !repeats(other)) box.patch('day', other.id, { of: { ...other.of, day: one.id } })
      }
    }
    const came = one.people.filter((id) => !root.people.includes(id))
    if (came.some((id) => id !== box.me) && !one.says) { box.patch('day', one.id, { says: root.people.includes(box.me) ? { [box.me]: 'yes' } : {} }); one = box.one('day', one.id)! }
    tell(box, came, one, `${invitation(one.title, box.one('house', 'house')?.lang ?? 'en')}, ${saysWhen(one)}`)
    if (moved) tell(box, one.people.filter((id) => !came.includes(id)), one, said(box, `moved ${one.title} to ${saysWhen({ ...one, start })}`, `đã dời ${one.title} sang ${saysWhen({ ...one, start })}`))
    return one
  })
}
export function takeOut(box: Box, time: Time, which: Which = 'all') {
  const root = box.one('day', time.root), on = time.on, zone = zoneOf(box)
  if (!root) return
  box.together(() => {
    if (on && which === 'one') box.patch('day', root.id, { skip: { ...root.skip, [on]: true } })
    else if (on && which === 'after' && on !== firstOn(root, dayIn(root.start, zone), zone)) box.patch('day', root.id, { repeat: { ...root.repeat!, until: dayAfter(on, -1) } })
    else box.drop('day', root.id)
    // What was changed on its own goes with the part that is taken out.
    if (on && which !== 'one') for (const other of box.all('day')) if (other.of?.day === root.id && !repeats(other) && (which === 'all' || other.of.on >= on)) box.drop('day', other.id)
    tell(box, root.people, time, said(box, `called off ${time.title}, ${saysWhen(time)}`, `đã huỷ ${time.title}, ${saysWhen(time)}`), false)
  })
}
/** Whether you come. */
export const come = (box: Box, id: string, is: Coming) => { const one = box.one('day', rootOf(id)[0]); if (one) box.patch('day', one.id, { says: { ...one.says, [box.me]: is } }) }
/** Asked, and has not said. */
export const unsaid = (one: Day, who: string) => !!one.says && !one.says[who] && one.people.includes(who) && one.by !== who
export type Ruled = 'never' | 'day' | 'work' | 'week' | 'month' | 'year'
/** The rules most things follow, as they fall for this day. */
export const usual = (day: string): Record<Exclude<Ruled, 'never'>, Day['repeat']> => ({ day: { every: 'day' }, work: { every: 'week', days: [1, 2, 3, 4, 5] }, week: { every: 'week', days: [weekdayOf(day)] }, month: { every: 'month', date: Number(day.slice(8)) }, year: { every: 'month', step: 12, date: Number(day.slice(8)) } })
