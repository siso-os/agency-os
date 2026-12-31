// origin: siso build. Somebody is taken out for good while something else reads the file (server/clean-file.ts). Nobody is told that it is done before nothing
// of them is left, neither in the file nor in the log beside it: not with another program reading, not in the middle of a backup, not after a restart.
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { Eraser } from '../workspace/src/server/forget.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import type { Quiet } from '../workspace/src/server/clean-file.ts'
import type { Written } from '../workspace/src/server/sql.ts'

const copying = vi.hoisted(() => ({ fail: false }))
vi.mock('../workspace/src/server/gentle-copy.ts', async (real) => {
  const { gentleCopy } = await real<typeof import('../workspace/src/server/gentle-copy.ts')>()
  return { gentleCopy: async (from: string, to: string) => { if (!copying.fail) return gentleCopy(from, to); writeFileSync(to, 'half'); writeFileSync(`${to}-journal`, 'half'); throw new Error('database or disk is full') } }
})

const folders: string[] = [], NAME = 'MADE-UP-NAME-OF-NOBODY'
afterAll(() => { for (const one of folders) rmSync(one, { recursive: true, force: true }) })
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms))
/** Which files still have the name. Only how the files are called, never what is in them. */
const left = (folder: string) => readdirSync(folder).filter((one) => one.startsWith('business.db') && statSync(join(folder, one)).isFile() && readFileSync(join(folder, one)).includes(NAME))
const owed = (folder: string) => { const base = new DatabaseSync(join(folder, 'business.db'), { readOnly: true }); try { return base.prepare("SELECT value FROM about WHERE key = 'unclean'").all().length } finally { base.close() } }
async function filled(many: number, size: number, quiet?: Quiet) {
  const folder = mkdtempSync(join(tmpdir(), 'clean-file-')), keep = sqliteKeep(folder, quiet); folders.push(folder)
  let at = 0; const line = 'x'.repeat(size)
  for (let from = 0; from < many; from += 100) await keep.write(Array.from({ length: 100 }, (_, one) => { const id = `e${from + one}`, now = { id, words: `${one % 10 ? 'other' : NAME} ${line}` }; at += 1; return { n: at, id: `c${at}`, of: 'errand', item: id, by: 'olga', at, was: null, now, whole: now } }) as unknown as Written[])
  return { folder, keep, many }
}
const eraser = (many: number): Eraser => ({
  step: () => Array.from({ length: many / 10 }, (_, one) => ({ id: `g${one}`, of: 'errand', item: `e${one * 10}`, by: 'olga', at: 1, was: null, now: null, whole: null })),
  clean: one => JSON.stringify(one).includes(NAME) ? { ...one, was: null, now: null } : null,
  words: one => one, files: () => [], drawer: () => false,
  said: () => ({ gone: many / 10, stays: 0, books: 0, files: 0, maybe: 0 }),
})

describe('an erase is done when the file is clean', () => {
  it('with nobody else there, at once', async () => {
    const { folder, keep, many } = await filled(200, 5_000)
    await keep.erase(eraser(many), 'olga', 1); expect(keep.tidy!()).toBe(true)
    expect(left(folder)).toEqual([]); expect(owed(folder)).toBe(0); await keep.close()
  }, 30_000)

  it('with another program reading: "not yet" and not "done", at once, nobody else waits, and it is clean soon after that one is through', async () => {
    const { folder, keep, many } = await filled(200, 5_000), other = new DatabaseSync(join(folder, 'business.db')); other.exec('BEGIN'); other.prepare('SELECT COUNT(*) FROM items').get()
    await keep.erase(eraser(many), 'olga', 1)
    let longest = 0, last = performance.now(); const clock = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now }, 5)
    const asked = performance.now(); expect(keep.tidy!()).toBe(false); expect(performance.now() - asked).toBeLessThan(500)
    // It goes on trying by itself, and holds nobody up with it.
    await rest(2_500); clearInterval(clock); expect(longest).toBeLessThan(1_000)
    expect(left(folder).length).toBeGreaterThan(0); expect(owed(folder)).toBe(1)
    other.exec('COMMIT'); other.close()
    for (let n = 0; n < 100 && owed(folder); n += 1) await rest(100)
    expect(owed(folder)).toBe(0); expect(left(folder)).toEqual([]); await keep.close()
  }, 40_000)

  it('a large file: not while people save, and by itself once nobody has for a while', async () => {
    const { folder, keep, many } = await filled(400, 20_000, { quiet: 1_500 }); let n = many
    const save = () => keep.write([{ n: (n += 1), id: `s${n}`, of: 'errand', item: 'one', by: 'olga', at: n, was: null, now: { id: 'one' }, whole: { id: 'one' } }] as unknown as Written[])
    await keep.erase(eraser(many), 'olga', 1); n += many / 10; expect(keep.tidy!()).toBe(false)
    n = (await keep.all()).at
    for (let one = 0; one < 12; one += 1) { await save(); await rest(300) }
    expect(owed(folder)).toBe(1)
    for (let one = 0; one < 100 && owed(folder); one += 1) await rest(100)
    expect(owed(folder)).toBe(0); expect(left(folder)).toEqual([]); await keep.close()
  }, 40_000)

  it('a large file where nobody ever stops saving: after the longest time it is done anyway', async () => {
    const { folder, keep, many } = await filled(400, 20_000, { quiet: 600_000, latest: 1_500 })
    await keep.erase(eraser(many), 'olga', 1); expect(keep.tidy!()).toBe(false)
    for (let one = 0; one < 100 && owed(folder); one += 1) await rest(100)
    expect(owed(folder)).toBe(0); expect(left(folder)).toEqual([]); await keep.close()
  }, 40_000)

  it('stopped while it was owed: the next start does it', async () => {
    const { folder, keep, many } = await filled(200, 5_000), other = new DatabaseSync(join(folder, 'business.db')); other.exec('BEGIN'); other.prepare('SELECT COUNT(*) FROM items').get()
    // Stopped right after the erase: it never came to the cleaning.
    await keep.erase(eraser(many), 'olga', 1); await keep.close(); other.exec('COMMIT'); other.close()
    expect(owed(folder)).toBe(1)
    const beside = sqliteKeep(folder); expect(owed(folder), 'a program beside the server leaves it alone').toBe(1); await beside.close()
    const again = sqliteKeep(folder); again.serves!(); expect(owed(folder)).toBe(0); expect(left(folder)).toEqual([]); await again.close()
  }, 40_000)

  it('in the middle of a real backup', async () => {
    const { folder, keep, many } = await filled(2_000, 40_000, { quiet: 0 }), copy = join(folder, 'copy-of-it.db')
    let over = false; const backup = keep.backup!(copy).finally(() => { over = true })
    while (!over && !statSync(copy, { throwIfNoEntry: false })?.size) await rest(1)
    await keep.erase(eraser(many), 'olga', 1); const during = !over
    // Done or not done, but never done with something left.
    if (keep.tidy!()) expect(left(folder)).toEqual([])
    await backup; for (let n = 0; n < 100 && owed(folder); n += 1) await rest(100)
    expect(during).toBe(true); expect(owed(folder)).toBe(0); expect(left(folder)).toEqual([]); await keep.close()
  }, 60_000)
})

it('a full disk is called a full disk', async () => {
  const { keep } = await filled(100, 100), before = (await keep.all()).at
  await keep.beside((run) => { const [{ page_count: now }] = [...run('PRAGMA page_count')] as [{ page_count: number }]; void [...run(`PRAGMA max_page_count = ${now + 2}`)] })
  await expect(filledMore(keep, before)).rejects.toThrow(/full/)
  // SQLite took it back by itself, as it does on a disk without room.
  await expect(keep.beside((run) => { run('ROLLBACK'); throw new Error('database or disk is full') })).rejects.toThrow('database or disk is full')
  expect((await keep.all()).at).toBe(before); await keep.close()
})
const filledMore = (keep: ReturnType<typeof sqliteKeep>, at: number) => { const now = { id: 'big', words: 'x'.repeat(200_000) }; return keep.write([{ n: at + 1, id: 'big', of: 'errand', item: 'big', by: 'olga', at: 1, was: null, now, whole: now }] as unknown as Written[]) }

it('a backup that cannot be made leaves nothing behind, and never touches a file that was there', async () => {
  const { folder, keep } = await filled(100, 100), to = join(folder, 'copies.db')
  writeFileSync(join(folder, 'mine.db'), 'mine'); await expect(keep.backup(join(folder, 'mine.db'))).rejects.toThrow('already there'); expect(readFileSync(join(folder, 'mine.db'), 'utf8')).toBe('mine')
  // The copy fails after its first part is on the disk, as it does when the disk is full.
  copying.fail = true
  try { await expect(keep.backup(to)).rejects.toThrow('disk is full') } finally { copying.fail = false }
  expect(readdirSync(folder).filter((one) => one.startsWith('copies.db'))).toEqual([])
  await keep.backup(to); expect(statSync(to).size).toBeGreaterThan(0); await keep.close()
})
