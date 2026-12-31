// origin: siso build. What people do with the files of a client: put them in, look at them, put them away, bring them back. The rules are asked first; the server asks them again.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { ClientDriveError, moved, movedMark, newFor, markId } from './kept.ts'
import type { DriveFile } from './kinds.ts'
import type { ClientDriveErrorCode } from './model.ts'
import { pathOf } from './names.ts'

const oneLine = (words: string) => words.replace(/\s+/g, ' ').trim()
const print = async (file: Blob) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map((one) => one.toString(16).padStart(2, '0')).join('')

function keep(box: Box, was: DriveFile | null, now: DriveFile): ClientDriveErrorCode | undefined {
  try { box.put('driveitem', moved(box.all('driveitem'), was, now, box.me)); return undefined } catch (error) { if (error instanceof ClientDriveError) return error.code; throw error }
}
export async function putIn(box: Box, client: string, folder: string, file: File, now = Date.now()): Promise<{ id: string } | ClientDriveErrorCode | 'off'> {
  if (!box.source.keepFile) return 'off'
  const id = newId(), one: DriveFile = { id, client, path: pathOf(folder, file.name), type: file.type.toLowerCase(), size: file.size, sha: await print(file), state: 'new', changed: now, seen: [], by: box.me, at: now }
  // Asked before the file is sent, so what the drive does not take is not left lying around.
  try { moved(box.all('driveitem'), null, one, box.me) } catch (error) { if (error instanceof ClientDriveError) return error.code; throw error }
  await box.source.keepFile(id, file)
  let wrong: ClientDriveErrorCode | undefined
  box.together(() => { box.put('file', { id, name: file.name, folder: null, type: one.type, size: file.size, by: box.me, at: now, of: `row/${client}` }); wrong = keep(box, null, one) })
  return wrong ?? { id }
}
const at = (one: DriveFile) => Math.max(Date.now(), one.changed)
export const look = (box: Box, one: DriveFile) => { const now = at(one); return keep(box, one, { ...one, state: 'reviewed', changed: now, seen: [...one.seen, { by: box.me, at: now }] }) }
export const putAway = (box: Box, one: DriveFile, why: string) => { const now = at(one); return keep(box, one, { ...one, state: 'archived', changed: now, away: { by: box.me, at: now, ...(why.trim() ? { why: oneLine(why) } : {}) } }) }
export const bringBack = (box: Box, one: DriveFile) => { const { away: _away, ...rest } = one; return keep(box, one, { ...rest, state: one.seen.length ? 'reviewed' : 'new', changed: at(one) }) }
/** Everything of this client that is new for them, in one go, and the mark up to now. */
export function lookAtAll(box: Box, client: string) {
  box.together(() => {
    for (const id of newFor(box.all('driveitem'), box.all('drivemark'), client, box.me)) { const one = box.one('driveitem', id); if (one) look(box, one) }
    const now = Date.now(); box.put('drivemark', movedMark(box.all('drivemark'), { id: markId(client, box.me), client, who: box.me, upTo: now, at: now }, box.me))
  })
}
