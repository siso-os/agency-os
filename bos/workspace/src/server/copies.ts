/// <reference types="node" />
// origin: siso build. The backups that lie in a folder, read by the server itself: each is opened once, from its first page to its last.
import { mkdir, readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { Copy } from '../watch/copies.ts'
import { checkCopy } from './keep.ts'

/** What lies there. `open`: the newest one is opened too, if it was not yet. A folder that is not there is empty; one that does not answer throws. */
export interface CopyShelf {
  place: string
  look(open: boolean): Promise<Copy[]>
  /** Makes one now, while the business runs. */
  make?(): Promise<void>
  /** Optional non-secret Library backup status JSON written beside copies by the host backup timer. */
  library?(): Promise<string | null>
}
/** Written a moment ago, it may still be written to. */
const SETTLES = 60_000, MOST = 400
export function copiesIn(place: string, now = Date.now, write?: (file: string) => Promise<void>): CopyShelf {
  /** Made and closed by this server itself: whole from the start. */
  const own = new Set<string>()
  /** By name, size and time: a file that was put in the place of another is another. */
  const opened = new Map<string, Pick<Copy, 'people' | 'rows' | 'things' | 'broken'>>(), /** Those that did not open once: they are tried again before that is what they are. */ doubted = new Set<string>()
  return {
    place,
    ...(write ? { async make() {
      const name = `${new Date(now()).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}.db`
      await mkdir(place, { recursive: true, mode: 0o700 })
      await write(join(place, name)); own.add(name)
    } } : {}),
    async library() {
      return readFile(join(place, 'library-status.json'), 'utf8').catch(() => null)
    },
    async look(open) {
      const names = (await readdir(place).catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return []; throw error })).filter((one) => /\.(db|sqlite)$/.test(one) && !one.startsWith('.')).slice(-MOST)
      const all = (await Promise.all(names.map(async (name): Promise<Copy | null> => { const one = await stat(join(place, name)).catch(() => null); return one?.isFile() && (own.has(name) || now() - one.mtimeMs >= SETTLES) ? { name, at: Math.round(one.mtimeMs), size: one.size } : null }))).filter((one) => !!one).sort((a, z) => z.at - a.at)
      const keyOf = (one: Copy) => `${one.name} ${one.size} ${one.at}`, [last] = all
      if (last && open && !opened.has(keyOf(last))) { try { const { people, rows, things } = checkCopy(join(place, last.name)); opened.set(keyOf(last), { people, rows, things }) } catch { if (doubted.has(keyOf(last))) opened.set(keyOf(last), { broken: true }); else { doubted.add(keyOf(last)); last.broken = true } } }
      return all.map((one) => ({ ...one, ...opened.get(keyOf(one)) }))
    },
  }
}
