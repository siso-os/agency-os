// origin: siso build. Server-only sight, write and erase rules for Repeating bills. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { priced } from './terms.ts'
import { leashOf } from '../hands/may.ts'
import type { Repeat, repeats } from './kinds.ts'

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, EVERY = new Set(['week', 'month', 'quarter', 'year']), GOES: Record<Repeat['state'], readonly Repeat['state'][]> = { on: ['rest', 'end'], rest: ['on', 'end'], end: ['on'] }
const whole = (value: unknown) => Number.isSafeInteger(value)
/** What a server cannot count with never gets in: a day that is none, a price in half cents, a rhythm nobody knows. */
export const sound = (one: Repeat) =>
  !!one.who?.trim() && EVERY.has(one.every) && DAY.test(one.from) && DAY.test(one.next) && (one.until === undefined || DAY.test(one.until)) && (one.part === undefined || (DAY.test(one.part.from) && DAY.test(one.part.until) && one.part.until < one.from))
  && Array.isArray(one.lines) && one.lines.length > 0 && [...one.lines, ...(one.once ?? [])].every((line) => whole(line.price) && Number.isFinite(line.count))
  && whole(one.due) && one.due >= 0 && one.due <= 365 && (one.stopAt === undefined || (whole(one.stopAt) && one.stopAt > 0)) && typeof one.send === 'boolean'

export const sees: SeesFor<typeof repeats> = {
  repeat: (me, one, { here, inside, over }) => (me.agent ? leashOf(me, 'money') !== 'never' : over(here, me, one.by) || inside(me)),
}

export const writes: WritesFor<typeof repeats> = {
  repeat: ({ me, was, now, same, isOwner }) => {
    if (now && !same(was?.proposal, now.proposal)) {
      const ask = was?.proposal, answer = now.proposal?.answer
      if (!was || !isOwner(me) || !ask || ask.answer || !answer || answer.by !== me.id || !same({ ...ask, answer }, now.proposal)) return 'fixed'
      if (!answer.yes && !same(was.lines, now.lines)) return 'fixed'
      if (answer.yes && (was.row !== ask.row || was.state !== 'on' || !was.lines.some((line) => line.id === ask.line && line.price === ask.was) || !same(now.lines, priced(was, ask)))) return 'moved'
    }
    if (!now) return was!.steps.length < 2 && was!.by === me.id ? true : 'fixed'
    if (!sound(now)) return 'unfilled'
    if (!was) return now.by !== me.id ? 'name' : now.state === 'on' && now.steps.length === 1 && now.steps[0]!.by === me.id ? true : 'fixed'
    if (was.by !== now.by || was.currency !== now.currency || was.at !== now.at) return 'fixed'
    // What it was worth, and since when, is only ever added to: the months behind us are read from it.
    if (!was.steps.every((one, n) => same(one, now.steps[n]))) return 'fixed'
    if (now.steps.slice(was.steps.length).some((one) => one.by !== me.id)) return 'name'
    if (was.state === now.state) return was.state === 'end' ? 'stepped' : true
    return GOES[was.state].includes(now.state) && now.steps.length > was.steps.length ? true : 'stepped'
  },
}

export const forget: ForgetFor<typeof repeats> = {
  repeat: { via: ['row'], fields: ['who', 'email', 'address', 'note', 'steps.why'] },
}
