// origin: siso build. Who may begin an order or a quote: an owner, and whoever has a role that adds to the orders. Every button that begins one asks here,
// so nobody fills an order in and hears at the end that it is not theirs to make.
import { useMemo } from 'react'
import { useAll, useBox } from '../base/box.ts'
import { isOwner, type World } from '../base/line.ts'
import { limitsOf, lotOf } from '../roles/api.ts'

export function mayOrder(here: World, me: string): boolean {
  const who = here.one('person', me); if (!who || who.access === 'guest') return false
  return isOwner(who) || limitsOf(here, who).every(({ roles }) => roles.some((role) => lotOf(role, 'orders').add))
}
export function useMayOrder(): boolean { const box = useBox(), roles = useAll('role'), people = useAll('person'); return useMemo(() => mayOrder(box, box.me), [box, roles, people]) }
