// origin: siso build. A pass is local. The only writes are my room cursor or my own reply notices.
import type { Box } from '../base/box.ts'
import type { Message, Notice, Room } from '../base/model.ts'
import { insideOf, isQuiet, qualifies, replyOf } from './room-read.ts'

export interface Card {
  key: string
  room: Room
  parent?: Message
  messages: Message[]
  notices: Notice[]
}

const eligible = (box: Box, room: Room) => !isQuiet(room, box.me) && insideOf(box, room).includes(box.me)
export function cards(box: Box) {
  const rooms = new Map(box.all('room').filter(room => eligible(box, room)).map(room => [room.id, room]))
  const groups = new Map<string, Card>()
  function add(room: Room, message: Message, notice?: Notice) {
    const key = JSON.stringify([room.id, message.under])
    let card = groups.get(key)
    if (!card) {
      card = { key, room, messages: [], notices: [], parent: box.one('message', message.under) }
      groups.set(key, card)
    }
    card.messages.push(message)
    if (notice) card.notices.push(notice)
  }
  for (const message of box.all('message')) {
    const room = rooms.get(message.room)
    if (room && qualifies(message, box.me) && message.at > (room.read[box.me] ?? 0)) add(room, message)
  }
  for (const notice of box.all('notice')) {
    const reply = replyOf(box, notice), room = reply && rooms.get(reply.room)
    if (room && reply) add(room, reply, notice)
  }
  for (const card of groups.values()) card.messages.sort((a,b) => a.at - b.at)
  return [...groups.values()].sort((a,b) => b.messages.at(-1)!.at - a.messages.at(-1)!.at)
}

/** Context never participates in the unread count, cursor or undo. */
export function contextFor(messages: readonly Message[], card: Card) {
  if (card.messages.length !== 1) return []
  const first = card.messages[0]!
  return messages.filter(m => m.room === first.room && m.under === first.under && m.at < first.at)
    .sort((a,b) => a.at - b.at).slice(-2)
}

export function preview(live: Card, snapshot: Card) {
  if (live === snapshot) return live
  const ids = new Set(snapshot.messages.map(m => m.id))
  const messages = live.messages.filter(m => ids.has(m.id))
  if (!messages.length) return live
  return { ...live, messages, notices:live.notices.filter(n => n.on?.at && ids.has(n.on.at)) }
}

export function markCard(box: Box, card: Card) {
  const me = box.me, id = card.room.id, room = box.one('room', id)
  const through = card.messages.at(-1)!.at, before = room?.read[me] ?? 0
  if (!room || !eligible(box, room)) return
  if (card.parent) {
    const mine = card.notices.filter(n => box.one('notice', n.id) === n && replyOf(box,n))
    if (!mine.length) return
    box.quietly(() => { for (const n of mine) box.patch('notice', n.id, { read: true }) })
    const marked = mine.map(n => box.one('notice', n.id)!)
    return () => {
      const current = box.one('room', id)
      if (me !== box.me || !current || !eligible(box, current)) return
      box.quietly(() => { for (const n of marked) if (box.one('notice', n.id) === n) box.patch('notice', n.id, { read: false }) })
    }
  }
  if (before !== (card.room.read[me] ?? 0) || through <= before) return
  box.quietly(() => box.patch('room', id, { read: { ...room.read, [me]: through } }))
  return () => {
    const current = box.one('room', id)
    if (me !== box.me || !current || !eligible(box,current) || current.read[me] !== through) return
    box.quietly(() => box.patch('room', id, { read: { ...current.read, [me]: before } }))
  }
}
