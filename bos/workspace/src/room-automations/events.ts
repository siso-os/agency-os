// origin: siso build. What happened, looked up where it is kept and never taken from whoever says so: a file or a post brings its own client with it, so one client's news
// cannot be passed off as another's.
import type { Box } from '../base/box.ts'
import { DriveError, driveStateOf, getDriveItem } from '../client-drive/index.ts'
import type { RoomWhen } from './kinds.ts'

export type Here = Pick<Box, 'one' | 'all'>
export interface Happened { client: string; name: string; link: string }
/** `client`: for whom it is asked. A press is for whoever presses; everything else must be that client's own. */
export function happened(here: Here, when: RoomWhen, id: string, client: string): Happened | undefined {
  if (when === 'by.hand') return { client, name: '', link: '' }
  if (when === 'post.out') { const post = here.one('clientpost', id); return post?.state === 'published' ? { client: post.client, name: post.words, link: post.link ?? '' } : undefined }
  const file = here.one('driveitem', id); if (!file) return undefined
  try { const item = getDriveItem(driveStateOf([file]), { clientId: client, itemId: id }); return { client: item.clientId, name: here.one('file', id)?.name ?? item.path.split('/').at(-1) ?? item.path, link: '' } } catch (error) { if (error instanceof DriveError) return { client: file.client, name: '', link: '' }; throw error }
}
