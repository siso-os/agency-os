// origin: siso build. An agency notices a client gone silent. An agency is whoever keeps work for clients (posts, files, a room each); a shop has none and
// hears nothing from this: its own quiet rule goes by how often somebody buys (`stage.ts`).
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { unopened } from '../client-drive/index.ts'
import { isOwner } from '../base/line.ts'
import { keepersOf, kindOf, peopleTables } from './who.ts'

export const QUIET_DAYS = 10
const DAY = 86_400_000

/** The clients this person looks after. One nobody looks after is an owner's; a paused one waits for nothing. */
function myClients(box: Box, /** An owner is told of every client, not only of those nobody looks after. */ all = false) {
  const tables = new Map(peopleTables(box).map((one) => [one.id, one])), owner = isOwner(box.one('person', box.me))
  return box.all('row').filter((row) => {
    const table = tables.get(row.table)
    if (!table || row.bin || kindOf(table, row)?.id === 'paused') return false
    const keepers = keepersOf({ table, row })
    return keepers.length ? keepers.includes(box.me) || (all && owner) : owner
  })
}

/** Of those, the ones with files nobody has looked at for two days: how many, and since when the first has waited. */
export function unopenedFiles(box: Box, now = Date.now()): { id: string; name: string; n: number; since: number }[] {
  const waiting = box.all('driveitem').filter((one) => unopened(one, now))
  if (!waiting.length) return []
  return myClients(box, true).flatMap((row) => {
    const theirs = waiting.filter((one) => one.client === row.id)
    return theirs.length ? [{ id: row.id, name: rowName(box, row.id), n: theirs.length, since: Math.min(...theirs.map((one) => one.at)) }] : []
  })
}

/** The clients this person looks after who had no published post, file, message or call for `QUIET_DAYS`. One nobody looks after is an owner's. */
export function quietClients(box: Box, now = Date.now()): { id: string; name: string; since: number }[] {
  const posts = box.all('clientpost'), files = box.all('driveitem'), rooms = box.all('clientroom')
  if (!posts.length && !files.length && !rooms.length) return []
  const last = new Map<string, number>(), heard = (id: string | undefined, at: number) => { if (id && at <= now && at > (last.get(id) ?? 0)) last.set(id, at) }
  for (const one of posts) if (one.state === 'published') heard(one.client, one.on ?? one.at)
  for (const one of files) heard(one.client, one.at)
  // What an automation wrote into the room is nobody being in touch.
  const whose = new Map(rooms.map((one) => [one.id, one.client])), sent = new Set(box.all('roomrun').map((one) => one.message))
  for (const one of box.all('message')) if (!sent.has(one.id)) heard(whose.get(one.room), one.at)
  for (const one of box.all('thread')) heard(one.row, one.at)
  for (const one of box.all('call')) if (one.how === 'spoke') heard(one.to, one.at)
  return myClients(box).flatMap((row) => {
    // Somebody just added has not had the time to go quiet.
    const since = Math.max(last.get(row.id) ?? 0, row.made)
    return now - since >= QUIET_DAYS * DAY ? [{ id: row.id, name: rowName(box, row.id), since }] : []
  })
}

/** From this many on they are one thing to do and one line on the bell, not one for each. */
export const QUIET_TOGETHER = 3
/** What is said of them all: how many, and who has heard nothing the longest. */
export function quietSays(all: ReturnType<typeof quietClients>, lang: 'en' | 'vi', now = Date.now()) {
  const days = (since: number) => Math.floor((now - since) / DAY), first = [...all].sort((a, z) => a.since - z.since || a.name.localeCompare(z.name)), top = first[0]
  return {
    first, days,
    title: lang === 'vi' ? `${all.length} khách im lặng` : `${all.length} clients have gone quiet`,
    line: top ? lang === 'vi' ? `Lâu nhất: ${top.name}, ${days(top.since)} ngày` : `Longest: ${top.name}, ${days(top.since)} days` : '',
  }
}
