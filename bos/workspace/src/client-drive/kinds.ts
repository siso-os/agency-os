// origin: siso build. What Client drive keeps (`driveitem`, `drivemark`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** A file of one client. Its id is the id of the kept file, which hangs on that client (`file.of`), so nobody opens it who may not see them. `path` is where it lies, folders before the name. */
export interface DriveFile { id: string; client: string; path: string; type: string; size: number; sha: string; state: 'new' | 'reviewed' | 'archived'; changed: number; seen: { by: string; at: number; note?: string }[]; away?: { by: string; at: number; why?: string }; by: string; at: number }
/** Until when one person has looked at everything of one client. Only they move it, and only forward. */
export interface DriveMark { id: string; client: string; who: string; upTo: number; at: number }

export const clientDrive = defineModuleKinds({
  id: 'client-drive',
  page: { few: true, group: 'keep', after: 'files' },
  kinds: {
    driveitem: kind<DriveFile>('files', { href: (id, box) => { const one = box.one('driveitem', id) as DriveFile | undefined; return one ? to('client-drive', one.client, id) : to('client-drive') }, name: (one) => one.path }),
    drivemark: kind<DriveMark>(null),
  },
})
