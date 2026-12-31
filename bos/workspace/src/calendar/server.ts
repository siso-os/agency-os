// origin: siso build. Server-only sight, write, redaction and erase rules for Calendar. Never imported by pages.
import { isOwner } from '../base/line.ts'
import { detailsFor } from './access.ts'
import type { ForgetFor, PlainlyFor, SeesFor, SignedFor, TurnsSightFor, WritesFor } from '../base/server-kind.ts'
import { KEY } from '../doors/keys.ts'
import type { calendar, Day } from './kinds.ts'

export const sees: SeesFor<typeof calendar> = {
  agenda: (me, _one, { inside }) => inside(me),
  resource: (me, _one, { inside }) => inside(me),
  day: (me, _one, { inside }) => inside(me),
  // The address of somebody's own calendar opens all of it: only they have it.
  feed: (me, one) => one.id === me.id,
}

// A new event can be filed on another staff member's calendar by an owner.
export const signed: SignedFor<typeof calendar> = {
  day: (who, was, now, here) => !was && now && now.kind && !now.resource && !isOwner(here?.one('person',who)) && now.by !== who ? { ...now, by:who } : now,
}

export const writes: WritesFor<typeof calendar> = {
  agenda: ({me, now}) => !isOwner(me) ? 'owner' : !!now && now.id === 'agenda' && Array.isArray(now.off)
    && now.off.every(k => typeof k === 'string') && [now.ownLeave,now.teamShifts,now.phone].every(v=>typeof v==='boolean')
    && Number.isInteger(now.months) && now.months >= 1 && now.months <= 12 || 'fixed',
  resource: ({ me, now }) => !isOwner(me) ? 'owner' : now ? true : 'fixed',
  // Nobody answers for somebody else. A part that is split off a repeating one keeps what was said to all of it.
  day: ({ me, was, now, here, same, ownKey, only }) => {
    if (was?.resource || now?.resource) {
      if (me.agent || (was && was.by !== me.id && !isOwner(me))) return 'theirs'
      if (!now?.resource || now.by !== (was?.by ?? me.id) || (was && !was.resource)) return 'fixed'
      if (now.cancelled && (!was || was.cancelled || now.cancelled.by !== me.id || typeof now.cancelled.reason !== 'string' || !only(was, now, ['cancelled']))) return 'fixed'
      if (was?.cancelled && !only(was, now, ['cancelled'])) return 'fixed'
      return true
    }
    if (now?.cancelled || now?.attendees !== undefined) return 'fixed'
    if (was && now && was.kind !== now.kind) return 'fixed'
    if (now?.kind && (!['task','event'].includes(now.kind) || !Number.isSafeInteger(now.start) || !Number.isSafeInteger(now.end)
      || now.start>=now.end || typeof now.title!=='string' || !now.title.trim() || !Array.isArray(now.people))) return 'unfilled'
    if (!was && now && now.by !== me.id && isOwner(me)) {
      const person = here.one('person',now.by)
      if (!person || person.left || person.agent || person.access === 'guest') return 'unfilled'
    }
    const said = was?.says ?? here.one('day', now?.of?.day)?.says
    return was && !detailsFor(was,me)
      ? 'theirs'
      : now && !same(said, now.says) && !ownKey(me, was?.says ?? {}, now.says)
        ? 'name'
        : was && was.by !== me.id && !isOwner(me) && (!now || !only(was,now,['says'])) ? 'theirs'
        : !now || (was ? was.by === now.by || 'fixed' : now.by === me.id || isOwner(me) || 'name')
  },
  feed: ({ me, was, now, same, here }) =>
    now?.subscription !== undefined && (typeof now.subscription !== 'string' || !KEY.test(now.subscription) ||
      now.subscription !== was?.subscription && (!here.one('agenda','agenda')?.phone || here.all('feed').some(other=>other.subscription === now.subscription))) ? 'fixed' :
    (me.agent ? 'open' : (was ?? now)!.id !== me.id ? 'name' : (now?.key && !KEY.test(now.key)) ? 'fixed' : !same(was?.went, now ? now.went : was?.went) ? 'server' : true),
}

export const plainly: PlainlyFor<typeof calendar> = {
  day: (item, some, { here, me }) => {
    if (me && detailsFor(item,me)) return some
    const { title, attendees: _attendees, cancelled, place: _place, about: _about, says: _says, row: _row, notes: _notes, tone, ...left } = some as Partial<Day>
    const vi = here.one('house', 'house')?.lang === 'vi'
    const busy = item.resource ? (vi ? 'Đã đặt' : 'Booked') : (vi ? 'Bận' : 'Busy')
    return { ...left, ...(cancelled ? { cancelled: { by: cancelled.by, reason: '' } } : {}), ...(title === undefined ? {} : { title: busy }), ...(tone ? { tone: 'neutral' } : {}) } as typeof some
  },
}

export const turnsSight: TurnsSightFor<typeof calendar> = {
  day: ({ here, who, item, was, now }) => {
    if (!was || !now) return false
    const me = here.one('person', who), one = here.one('day', item), a = was as Day, z = now as Day
    const turned = 'private' in a || 'private' in z
    const canSee = (part: Day) => !!me && !!one && detailsFor({ ...one, ...part, private: turned ? part.private : one.private }, me)
    return ('private' in a || 'private' in z || 'people' in a || 'people' in z) && (!!a.private || !!z.private || !!one?.private) && canSee(a) !== canSee(z)
  },
}

export const forget: ForgetFor<typeof calendar> = {
  day: { via: ['row'], fields: ['title', 'about', 'place', 'notes', 'cancelled.reason'] },
  agenda: 'open',
  resource: 'open',
  feed: 'open',
}
