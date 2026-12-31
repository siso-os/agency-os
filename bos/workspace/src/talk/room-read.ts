// origin: workspace. Read-only room helpers (name, unread count, membership, quiet state) without `talk/stands.ts`.
import type { Box } from '../base/box.ts'
import { newId, type Change, type Message, type Notice, type Person, type Room } from '../base/model.ts'

interface RoomBucket {
  /** Indexed qualifying message timestamps by message id (non-thread replies not authored by `me` and excluding calls `me` joined). */
  items: Map<string, number>
  /** Sorted qualifying timestamps for binary search on read-cursor changes and O(1) tail appends. */
  sortedAts: number[]
  /** Cached unread count for the most recently queried `read` watermark (`NaN` when uncached). */
  cachedRead: number
  cachedCount: number
}

interface UnreadIndex {
  me: string
  projection: object
  appliedEdits: number
  lastChange: Change | undefined
  needsRebuild: boolean
  rooms: Map<string, RoomBucket>
  /** Maps message id -> room id so edits/deletes update in O(1) even if a message changes room. */
  msgRoom: Map<string, string>
}

const unreadIndexes = new WeakMap<Box, UnreadIndex>()

const upperBound = (arr: readonly number[], value: number): number => {
  let lo = 0, hi = arr.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (arr[mid]! <= value) lo = mid + 1
    else hi = mid
  }
  return lo
}

const insertSorted = (arr: number[], value: number) => {
  const n = arr.length
  if (n === 0 || value >= arr[n - 1]!) { arr.push(value); return }
  arr.splice(upperBound(arr, value), 0, value)
}

const removeSorted = (arr: number[], value: number) => {
  const n = arr.length
  if (n === 0) return
  if (arr[n - 1] === value) { arr.pop(); return }
  const idx = upperBound(arr, value) - 1
  if (idx >= 0 && arr[idx] === value) arr.splice(idx, 1)
}

export const qualifies = (one: Message, me: string): boolean => !one.under && one.by !== me && !one.talked?.who.includes(me)

function removeMessage(index: UnreadIndex, id: string) {
  const roomId = index.msgRoom.get(id)
  if (roomId === undefined) return
  index.msgRoom.delete(id)
  const bucket = index.rooms.get(roomId)
  if (!bucket) return
  const oldAt = bucket.items.get(id)
  if (oldAt === undefined) return
  bucket.items.delete(id)
  removeSorted(bucket.sortedAts, oldAt)
  if (!Number.isNaN(bucket.cachedRead) && oldAt > bucket.cachedRead) bucket.cachedCount = Math.max(0, bucket.cachedCount - 1)
  if (bucket.items.size === 0) index.rooms.delete(roomId)
}

function upsertMessage(index: UnreadIndex, msg: Message | null | undefined, id: string) {
  const prevRoom = index.msgRoom.get(id)
  if (!msg || !qualifies(msg, index.me)) {
    if (prevRoom !== undefined) removeMessage(index, id)
    return
  }
  if (prevRoom !== undefined) {
    const prevBucket = index.rooms.get(prevRoom)
    if (prevRoom === msg.room && prevBucket?.items.get(id) === msg.at) return
    removeMessage(index, id)
  }
  let bucket = index.rooms.get(msg.room)
  if (!bucket) {
    bucket = { items: new Map(), sortedAts: [], cachedRead: Number.NaN, cachedCount: 0 }
    index.rooms.set(msg.room, bucket)
  }
  bucket.items.set(id, msg.at)
  insertSorted(bucket.sortedAts, msg.at)
  if (!Number.isNaN(bucket.cachedRead) && msg.at > bucket.cachedRead) bucket.cachedCount += 1
  index.msgRoom.set(id, msg.room)
}

function populateIndex(box: Box, index: UnreadIndex) {
  index.rooms.clear()
  index.msgRoom.clear()
  index.me = box.me
  index.projection = box.projection
  index.needsRebuild = false
  const me = box.me
  for (const one of box.all('message')) {
    if (!qualifies(one, me)) continue
    let bucket = index.rooms.get(one.room)
    if (!bucket) {
      bucket = { items: new Map(), sortedAts: [], cachedRead: Number.NaN, cachedCount: 0 }
      index.rooms.set(one.room, bucket)
    }
    bucket.items.set(one.id, one.at)
    bucket.sortedAts.push(one.at)
    index.msgRoom.set(one.id, one.room)
  }
  for (const bucket of index.rooms.values()) {
    // Only sort if out of order (common append-only case is already sorted in O(K)).
    let sorted = true
    const ats = bucket.sortedAts
    for (let i = 1; i < ats.length; i++) if (ats[i]! < ats[i - 1]!) { sorted = false; break }
    if (!sorted) ats.sort((a, b) => a - b)
  }
  index.appliedEdits = box.edits
  index.lastChange = box.changes.at(-1)
}

function applyStep(box: Box, index: UnreadIndex, step: readonly Change[]) {
  if (index.needsRebuild) return
  if (index.me !== box.me) { index.needsRebuild = true; return }
  for (const change of step) {
    if (change.of !== 'message') continue
    upsertMessage(index, box.one('message', change.item), change.item)
  }
  index.appliedEdits = box.edits
  index.lastChange = box.changes.at(-1)
}

function indexFor(box: Box): UnreadIndex {
  let index = unreadIndexes.get(box)
  if (!index) {
    index = { me: box.me, projection: box.projection, appliedEdits: -1, lastChange: undefined, needsRebuild: true, rooms: new Map(), msgRoom: new Map() }
    unreadIndexes.set(box, index)
    const ref = index
    box.heed((step) => applyStep(box, ref, step), true)
    box.overhear((step) => applyStep(box, ref, step))
    box.leaving((of, was) => { if (of === 'row' && was === undefined) ref.needsRebuild = true })
    populateIndex(box, index)
    return index
  }
  if (index.needsRebuild || index.me !== box.me) {
    populateIndex(box, index)
    return index
  }
  if (index.appliedEdits !== box.edits) {
    // Reconcile any hushed remote edits or mid-transaction edits not delivered via heed/overhear.
    const changes = box.changes
    const prev = index.lastChange
    if (prev === undefined && changes.length < 400 && changes.length > 0) {
      applyStep(box, index, changes)
    } else if (prev !== undefined) {
      const pos = changes.lastIndexOf(prev)
      if (pos >= 0) {
        if (pos + 1 < changes.length) applyStep(box, index, changes.slice(pos + 1))
        else { index.appliedEdits = box.edits }
      } else {
        populateIndex(box, index)
      }
    } else {
      // Mid-together() edit not yet pushed to box.changes: fall back to safe rebuild.
      populateIndex(box, index)
    }
  }
  return index
}

export const roomName = (room: Room, me: string, people: Map<string, Person>) => (room.kind === 'direct' ? room.people.filter((id) => id !== me).map((id) => people.get(id)?.name).filter(Boolean).join(', ') || people.get(me)?.name || '' : room.name)
/** Said since you last looked. An answer under a message is not in the room itself: whoever is in that thread is told of it. */
const roomOnly = (box: Box, room: Room): number => {
  const index = indexFor(box)
  const bucket = index.rooms.get(room.id)
  if (!bucket || bucket.sortedAts.length === 0) return 0
  const read = room.read[box.me] ?? 0
  if (bucket.cachedRead === read) return bucket.cachedCount
  const count = bucket.sortedAts.length - upperBound(bucket.sortedAts, read)
  bucket.cachedRead = read
  bucket.cachedCount = count
  return count
}
/** Who is in it. Everybody who works here is in the first room, also those who came after it was made. */
export const insideOf = (box: Box, room: Room): string[] => (room.id === 'everyone' ? box.all('person').filter((one) => room.people.includes(one.id) || (one.access !== 'guest' && !one.agent && !one.left)).map((one) => one.id) : room.people)
export const isQuiet = (room: Room, me: string) => room.hush?.[me] ?? !!room.quiet
/** Whether you are in it, or could be. */
export const seesRoom = (room: Room, me: string) => room.people.includes(me) || (room.kind === 'room' && !room.closed)
/** What is said behind a closed door is said to nobody outside it, named or not. */
export const hears = (box: Box, room: Room, id: string) => seesRoom(room, id) || insideOf(box, room).includes(id)
/** Whom these words name who will not hear of it. */
export const outsideOf = (box: Box, room: Room, words: string): string[] => [...new Set([...words.matchAll(/@\[person:([^\]]+)\]/g)].map((one) => one[1]!))].filter((id) => box.one('person', id) && !hears(box, room, id))
/** The room between two people, made when it is not there yet. */
export const directRoom = (box: Box, person: string): Room => box.all('room').find((one) => one.kind === 'direct' && one.people.length === 2 && one.people.includes(person) && one.people.includes(box.me)) ?? box.put('room', { id: newId(), name: '', kind: 'direct', people: [box.me, person], order: Date.now(), read: {} })


/** Only replies addressed to me, still attached to a message in the same room. */
export function replyOf(box: Box, n: Notice) {
  if (n.read || n.to !== box.me || n.on?.of !== 'room') return
  const m = box.one('message', n.on.at)
  if (m?.under && m.by !== box.me && m.room === n.on.id && box.one('message',m.under)?.room === m.room) return m
}

const replies = new WeakMap<Box, { me:string; notices:Notice[]; messages:Message[]; counts:Map<string,number> }>()
export function unreadIn(box: Box, room: Room) {
  const notices = box.all('notice'), messages = box.all('message')
  let cache = replies.get(box)
  if (!cache || cache.me !== box.me || cache.notices !== notices || cache.messages !== messages) {
    const counts = new Map<string,number>()
    for (const n of notices) {
      const m = replyOf(box,n)
      if (m) counts.set(m.room,(counts.get(m.room) ?? 0)+1)
    }
    cache = { me:box.me, notices, messages, counts }
    replies.set(box, cache)
  }
  return roomOnly(box,room) + (cache.counts.get(room.id) ?? 0)
}
