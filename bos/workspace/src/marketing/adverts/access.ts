// The workspace is the client boundary. A general staff seat has no import rights.
import { isOwner, works, type World } from '../../base/line.ts'
import type { Person } from '../../base/model.ts'
import { limitsOf } from '../../roles/rights.ts'
import { closedTo } from '../../roles/pages.ts'

export function mayImport(here: World, me?: Person) {
  return !!me && works(me) && !closedTo(here, me).has('adverts') && (isOwner(me) || limitsOf(here, me).some(({ roles }) =>
    roles.some(({ parts: { marketing } }) => marketing?.sees === 'all' && marketing.change)))
}

export function mayReview(here: World, me?: Person, sales = false) {
  if (!me || !works(me) || closedTo(here, me).has('adverts')) return false
  return isOwner(me) || limitsOf(here, me).some(({ roles }) =>
    roles.some(({ parts }) => parts.marketing?.sees === 'all' || (sales && parts.orders?.sees === 'all')))
}
