import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import type { Buyer, Row } from '../base/model.ts'
import { setBuyer } from '../trade/terms.ts'

type Trail = NonNullable<NonNullable<Row['joined']>['customer']>

// Remember IDs rather than copies of people's names, so a later erasure stays erased.
export function carryProfile(box: Box, keep: string, gone: string, trail: Trail) {
  const from = box.one('buyer', gone), to = box.one('buyer', keep)
  const copy: Partial<Buyer> = {}
  if (from) {
    const places = (from.places ?? []).filter(place => !to?.places?.some(one => one.place === place.place))
    if (places.length) { copy.places = [...(to?.places ?? []), ...places]; trail.places = places.map(one => one.id) }
    if (from.people?.length) {
      trail.people = from.people.map(one => one.id)
      trail.main = from.people.find(one => one.main)?.id
      copy.people = [...(to?.people ?? []), ...from.people.map(({ main, ...one }) => main && !to?.people?.length ? { ...one, main } : one)]
    }
    if (from.is && !to?.is) { copy.is = from.is; trail.copied.push('is') }
    if (from.firm && !to?.firm) { copy.firm = from.firm; trail.copied.push('firm') }
    if (from.sent?.length && !to?.sent?.length && from.sent.every(one => one.row !== keep && one.row !== gone)) {
      copy.sent = from.sent
      trail.copied.push('sent')
    }
    if (Object.keys(copy).length) setBuyer(box, keep, copy)
    if (from.people?.length) box.patch('buyer', gone, { people: undefined })
  }
  for (const buyer of box.all('buyer')) {
    if (buyer.id === gone || !buyer.sent?.some(one => one.row === gone)) continue
    const sent = buyer.sent.map(one => {
      if (one.row !== gone) return one
      trail.referrals.push([buyer.id, one.id])
      return { ...one, row: buyer.id === keep ? undefined : keep }
    })
    box.patch('buyer', buyer.id, { sent })
  }
}

export function restoreProfile(box: Box, keep: string, gone: string, trail: Trail) {
  const own = box.one('buyer', keep), other = box.one('buyer', gone)
  const patch: Partial<Buyer> = {}
  if (own && other) {
    if (trail.people.length) {
      const people = (own.people ?? []).filter(one => !trail.people.includes(one.id))
      const back = (own.people ?? []).filter(one => trail.people.includes(one.id)).map(({ main, ...person }) =>
        person.id === trail.main ? { ...person, main: true as const } : person)
      if (back.length) box.patch('buyer', gone, { people: [...(other.people ?? []), ...back] })
      patch.people = people.length ? people : undefined
    }
    if (trail.places.length) {
      const places = own.places?.filter(one => !trail.places.includes(one.id))
      patch.places = places?.length ? places : undefined
    }
    for (const key of ['is', 'firm', 'sent'] as const) if (trail.copied.includes(key) && same(own[key], other[key])) patch[key] = undefined
    if (Object.keys(patch).length) box.patch('buyer', keep, patch)
  }
  for (const [id, sender] of trail.referrals) {
    const buyer = box.one('buyer', id), sent = buyer?.sent
    if (sent) box.patch('buyer', id, { sent: sent.map(one => one.id === sender && one.row === (id === keep ? undefined : keep) ? { ...one, row: gone } : one) })
  }
}
