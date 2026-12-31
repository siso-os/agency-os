// origin: siso build. Server-only rules for Talent: who sees roster/bookings/shortlists/statements, who may write them, what is hidden from staff, and what is forgotten with a client. Never imported by pages.
import type { ForgetFor, PlainlyFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { talent } from './kinds.ts'
import { forStaff, seesMoney, staffWrites } from './who.ts'

// Who is on the roster and which days are taken is for everybody who works here; what they earn, for a few. A talent's own login is asked before this (`sees`).
export const sees: SeesFor<typeof talent> = {
  talent: (me, _one, { inside }) => inside(me),
  booking: (me, _one, { inside }) => inside(me),
  shortlist: (me, _one, { inside }) => inside(me),
  tstatement: (me, one, { here, paysFor }) => seesMoney(me, here.one('talent', one.talent), paysFor(here, me)),
}

// Whoever is on the roster, their days and their money: `talent/who.ts` says it for whoever works here.
export const writes: WritesFor<typeof talent> = {
  talent: ({ me, was, now, here, paysFor }) => staffWrites(here, me, 'talent', was, now, paysFor(here, me)),
  booking: ({ me, was, now, here, paysFor }) => staffWrites(here, me, 'booking', was, now, paysFor(here, me)),
  shortlist: ({ me, was, now, here, paysFor }) => staffWrites(here, me, 'shortlist', was, now, paysFor(here, me)),
  tstatement: ({ me, was, now, here, paysFor }) => staffWrites(here, me, 'tstatement', was, now, paysFor(here, me)),
}

export const plainly: PlainlyFor<typeof talent> = {
  talent: (item, some, { here, me, paysFor }) => forStaff(here, me, 'talent', item, some, paysFor(here, me)),
  booking: (item, some, { here, me, paysFor }) => forStaff(here, me, 'booking', item, some, paysFor(here, me)),
}

export const forget: ForgetFor<typeof talent> = {
  talent: 'open',
  tstatement: 'open',
  booking: { via: ['row'], fields: ['client', 'place', 'note', 'title'] },
  shortlist: { via: ['row'], fields: ['client', 'said', 'words', 'title'] },
}
