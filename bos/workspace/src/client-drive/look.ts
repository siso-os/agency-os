// origin: siso build. What the page of a client's drive lists, worked out by the rules (`rules.ts`) from what is kept.
import type { Box } from '../base/box.ts'
import type { DriveFile, DriveMark } from './kinds.ts'
import { newFor } from './kept.ts'

export type Shelf = 'new' | 'all' | 'away'
export function shelvesOf(items: readonly DriveFile[], marks: readonly DriveMark[], client: string, me: string): Record<Shelf, DriveFile[]> {
  // A business that has just begun has no client yet, and the rules refuse to look for nobody.
  if (!client) return { new: [], all: [], away: [] }
  const theirs = items.filter((one) => one.client === client).sort((a, z) => z.at - a.at), fresh = new Set(newFor(theirs, marks, client, me))
  return { new: theirs.filter((one) => fresh.has(one.id)), all: theirs.filter((one) => one.state !== 'archived'), away: theirs.filter((one) => one.state === 'archived') }
}
export const UNOPENED_HOURS = 48
/** It came in two days ago or longer and nobody has looked at it. */
export const unopened = (one: DriveFile, now = Date.now()) => one.state === 'new' && !one.seen.length && now - one.at >= UNOPENED_HOURS * 3_600_000
/** Which drive to open with: where something came in last. */
export const lastDrive = (items: readonly DriveFile[]): string | undefined => items.reduce<DriveFile | undefined>((a, z) => (!a || z.at > a.at ? z : a), undefined)?.client
/** The folders there are already. */
export const foldersOf = (items: readonly DriveFile[], client: string): string[] => [...new Set(items.filter((one) => one.client === client && one.path.includes('/')).map((one) => one.path.slice(0, one.path.lastIndexOf('/'))))].sort()
/** The name it came with; where it lies it has one every system can keep. */
export const calledOf = (here: Pick<Box, 'one'>, one: DriveFile) => here.one('file', one.id)?.name ?? nameOf(one.path)
export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)
export const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))
export const sizeSays = (bytes: number, say: (n: number) => string) => (bytes < 1024 * 1024 ? `${say(Math.max(1, Math.round(bytes / 1024)))} KB` : `${say(Math.round((bytes / 1024 / 1024) * 10) / 10)} MB`)
