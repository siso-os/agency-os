// origin: siso build. Everything good that happened here lately, newest first: thanks, a step somebody came to, a goal reached, somebody new.
import type { Box } from '../base/box.ts'
import { newId, type Goal, type Lang, type Person, type Thanks } from '../base/model.ts'
import { DAY, wallOf, fromWall, zoneOf } from '../calendar/times.ts'
import { sayIn } from '../talk/rooms.ts'
import { comingOn, walks, type Coming } from './road.ts'
import { markSays } from './marks.ts'

export type Good = { at: number; id: string } & ({ is: 'thanks'; one: Thanks } | { is: 'step'; person: Person; step: Coming['step'] } | { is: 'goal'; goal: Goal } | { is: 'new'; person: Person })
const NEW = 21, STEPS = 60
export function goodIn(box: Pick<Box, 'one' | 'all'>, now = Date.now()): Good[] {
  const zone = zoneOf(box), begun = (day: string) => fromWall(wallOf(day), zone) + 8 * 3_600_000
  return [
    ...box.all('thanks').map((one): Good => ({ is: 'thanks', id: one.id, at: one.at, one })),
    ...comingOn(box, STEPS, 0, now).map(({ person, step }): Good => ({ is: 'step', id: `${person.id} ${step.id}`, at: Math.min(now, begun(step.on)), person, step })),
    ...box.all('goal').flatMap((goal): Good[] => (goal.won ? [{ is: 'goal', id: goal.id, at: goal.won.at, goal }] : [])),
    ...box.all('person').flatMap((person): Good[] => { const at = person.since && walks(person) ? begun(person.since) : 0; return at && at <= now && now - at < NEW * DAY ? [{ is: 'new', id: `new ${person.id}`, at, person }] : [] }),
  ].sort((a, z) => z.at - a.at)
}
/** Says thank you for everybody to see, tells those it is for, and puts the card in a room where it should stand too. */
export function thank(box: Box, part: Pick<Thanks, 'to' | 'words' | 'mark'> & Partial<Pick<Thanks, 'ink' | 'on'>>, { room, lang = 'en' }: { room?: string; lang?: Lang } = {}): Thanks {
  return box.together(() => {
    const to = [...new Set(part.to)].filter((id) => id !== box.me && box.one('person', id)), one = box.put('thanks', { id: newId(), by: box.me, at: Date.now(), ...part, to, words: part.words.trim() }), there = box.one('room', room)
    for (const id of to) box.put('notice', { id: newId(), to: id, by: box.me, at: one.at, words: `${lang === 'vi' ? 'cảm ơn bạn' : 'thanked you'}: ${one.words || markSays(one.mark, lang)}`.slice(0, 90), on: { of: 'thanks', id: one.id } })
    if (there) sayIn(box, there, '', undefined, undefined, { carries: { of: 'thanks', id: one.id } })
    return one
  })
}
export const beGlad = (box: Box, one: Thanks) => { const glad = { ...one.glad }; if (glad[box.me]) delete glad[box.me]; else glad[box.me] = true; box.patch('thanks', one.id, { glad }) }
