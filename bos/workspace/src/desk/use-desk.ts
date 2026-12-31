// origin: siso build. Staff see the arrangement. Each viewer only sees deliveries from their direct conversations.
import { useNow } from '@siso-blocks/bos'
import { WORLD_FILES, type WorldName } from '@siso-blocks/bos/scenery'
import { placeFor } from '../people/page/place.tsx'
import { useSpots } from '../live/live.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { offNow } from '../people/awake.ts'
import { useMemo } from 'react'
import { useAll, useBox, useHouse, usePeople, useMe } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { useHour } from '../base/sky/living.tsx'
import { worldOf } from '../base/sky/worlds.ts'
import { directRoom, sayIn } from '../talk/rooms.ts'
import { standing, trophiesOf, saysOf, type Trophy } from '../wins/trophies.ts'
import { useRows } from '../wins/use-shelf.ts'
import { deliveries, giftText, type Gift } from './gifts.ts'
import { aisle, nearby, defaults, coffeeSpot, place, validLayout, type Layout } from './layout.ts'

export function useDeskWindow(person: Person) {
  const { ground } = useHouse(), { mix } = useHour()
  const place = placeFor(person.cover, person.id)
  const scene = place && Object.hasOwn(WORLD_FILES, place) ? WORLD_FILES[place as WorldName] : undefined
  return { scene: scene?.[mix.near], world: worldOf(place ? 'world:' + place : ground), dark: ['predawn', 'night', 'dusk'].includes(mix.near) }
}
export function useDeskShelf(person: Person) {
  const box = useBox(), { lang } = useHouse()
  useRows()
  return { lang, awards: standing(trophiesOf(box, person)).slice(0, 2) }
}
export function useAward(item: Trophy) {
  const { name, lang } = useHouse()
  return { name, label: saysOf(item, lang) }
}
export function useDesk(person: Person) {
  const box = useBox(), house = useHouse(), people = usePeople(), mine = box.me === person.id
  const layout = validLayout(person.desk) ? person.desk : defaults(person.id)
  const rooms = useAll('room'), messages = useAll('message')
  const gifts = useMemo(() => deliveries(rooms, messages, person.id, box.me), [rooms, messages, person.id, box.me])
  const note = gifts.find(item => item.kind === 'note')
  const present = { ...layout }
  if (note) {
    const lamp = layout.lamp!
    present.note = place('note', { x: lamp.x - 10, y: lamp.y + 31 })
  }
  if (gifts.some(item => item.kind === 'takeaway')) present.takeaway = coffeeSpot(present)
  function save(next: Layout) {
    const { note: _note, takeaway: _coffee, ...furniture } = next
    if (mine && validLayout(furniture)) box.patch('person', person.id, { desk: furniture })
  }
  function leave(kind: Gift, text: string) {
    if (mine || (kind === 'note' && !text.trim())) return
    sayIn(box, directRoom(box, person.id), giftText(kind, house.lang, kind === 'note' ? text : ''))
  }
  return { mine, layout, present, note, gifts, people, save, leave }
}

export const kitchen: Person = { id: ':kitchen', name: '', email: '', role: '', team: '', access: 'member' }
export function useOffice(entry: Person, at: string) {
  const staff = useAll('person'), viewer = useMe()
  const sorted = useMemo(() => aisle(staff, viewer), [staff, viewer])
  const person = sorted.find(one => one.id === at) ?? sorted.find(one => one.id === entry.id) ?? entry
  const seat = at === kitchen.id ? kitchen : person
  return { person, seat, neighbours: nearby([...sorted, kitchen], seat) }
}
export function useSeat(person: Person) {
  const box = useBox(), { lang } = useHouse(), now = useNow(60_000), spots = useSpots()
  useAll('duty')
  useAll('leave')
  const thanks = useAll('thanks')
  const cards = useMemo(() => thanks.filter(one => one.to.includes(person.id)).sort((a, b) => a.at - b.at), [thanks, person.id])
  const starts = person.since && Number.isFinite(Date.parse(person.since)) && person.since > dayIn(now, zoneOf(box))
    ? new Intl.DateTimeFormat(lang, { weekday: 'long', timeZone: 'UTC' }).format(new Date(person.since)) : undefined
  const lit = !starts && person.presence !== 'away' && !offNow(box, person, now, spots.some(spot => spot.who === person.id))
  return { starts, lit, cards }
}
