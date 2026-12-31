// origin: siso build. The log beside the file is carried over by a thread of its own (server/log-tidy.ts), not inside somebody's save.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { logTidy } from '../workspace/src/server/log-tidy.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import type { Written } from '../workspace/src/server/sql.ts'

const folders: string[] = []
afterAll(() => { for (const one of folders) rmSync(one, { recursive: true, force: true }) })
const folderOf = () => { const one = mkdtempSync(join(tmpdir(), 'log-tidy-')); folders.push(one); return one }
let n = 0
const put = (id: string, words: string) => { const now = { id, number: id, who: words, state: 'draft', by: 'ann', at: ++n, steps: [], currency: 'VND', lines: [] }; return { n, id: `c${n}`, of: 'order', item: id, by: 'ann', at: n, was: null, now, whole: now } as unknown as Written }
const until = async (is: () => boolean, most = 15_000) => { const end = Date.now() + most; while (!is() && Date.now() < end) await new Promise((done) => setTimeout(done, 50)); return is() }
/** What the file has without the log beside it. */
const inFile = (folder: string) => { const alone = join(folderOf(), 'alone.db'); copyFileSync(join(folder, 'business.db'), alone); const base = new DatabaseSync(alone); try { return Number(base.prepare("SELECT COUNT(*) AS n FROM items WHERE kind = 'order'").get()!.n) } catch { return 0 } finally { base.close() } }
const long = 'words '.repeat(2_000)
const open = async () => { const folder = folderOf(), keep = sqliteKeep(folder); await keep.write(Object.entries(bare({ name: 'Made up', currency: 'VND' }, { id: 'ann', name: 'Ann' })).flatMap(([of, all]) => (all as { id: string }[]).map((now) => ({ n: ++n, id: `c${n}`, of, item: now.id, by: 'ann', at: n, was: null, now, whole: now }) as unknown as Written))); return { folder, keep } }

describe('the log beside the file', () => {
  it('is not carried over inside a save, and is soon after by the thread', async () => {
    const { folder, keep } = await open(), mark = keep.big!.hand()
    // 9 MB and more, without a breath: SQLite would have done it several times by now.
    for (let one = 0; one < 700; one += 1) await keep.write([put(`o${one}`, long)])
    expect(statSync(join(folder, 'business.db-wal')).size).toBeGreaterThan(8_000_000)
    expect(inFile(folder)).toBe(0)
    expect(await until(() => inFile(folder) === 700)).toBe(true)
    // To the server that is not somebody else who wrote.
    expect(keep.big!.hand()).toBe(mark)
    // The log begins again from its start, so it does not grow for ever. Perhaps not with the very next save: the orders stand in the file a moment before
    // the thread is done, and on a slow disk that moment is long enough for all of these.
    const size = () => statSync(join(folder, 'business.db-wal')).size, again = async () => { const was = size(); for (let one = 0; one < 300; one += 1) await keep.write([put(`p${one}`, long)]); return size() === was }
    let began = false
    for (let turn = 0; turn < 6 && !(began = await again()); turn += 1) await new Promise((done) => setTimeout(done, 1_500))
    expect(began).toBe(true)
    await keep.close?.()
  }, 60_000)

  it('is gone after closing, also when the thread is at work, and everything is there', async () => {
    const { folder, keep } = await open()
    for (let one = 0; one < 700; one += 1) await keep.write([put(`o${one}`, long)])
    await new Promise((done) => setTimeout(done, 1_010))
    await keep.close?.()
    expect(existsSync(join(folder, 'business.db-wal'))).toBe(false)
    expect(inFile(folder)).toBe(700)
  }, 60_000)

  it('goes back to SQLite when the thread cannot do it', async () => {
    const folder = folderOf(), file = join(folder, 'no.db'); writeFileSync(`${file}-wal`, Buffer.alloc(5_000_000))
    let self = 0
    const tidy = logTidy(join(folder, 'no.db'), () => { self += 1 })
    // No database under that name: a folder stands there.
    rmSync(file, { force: true }); mkdirSync(file)
    expect(await until(() => { tidy.saved(); return self > 0 }, 12_000)).toBe(true)
    expect(self).toBe(1); tidy.saved(); tidy.still(); tidy.close()
  }, 30_000)
})

it('a thread that dies at work holds nobody up, and the log of the server says so', async () => {
  const folder = folderOf(), file = join(folder, 'business.db'); writeFileSync(file, ''); writeFileSync(`${file}-wal`, Buffer.alloc(5_000_000))
  const said = vi.spyOn(console, 'error').mockImplementation(() => {}); let self = 0
  const log = logTidy(file, () => { self += 1 }, "require('node:worker_threads').parentPort.on('message', () => { throw new Error('made to fall over') })")
  let longest = 0, last = performance.now(); const clock = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now }, 5)
  log.saved(); expect(await until(() => self > 0)).toBe(true); await new Promise((done) => setTimeout(done, 50)); clearInterval(clock)
  expect(longest).toBeLessThan(2_000); expect(self).toBe(1)
  expect(said.mock.calls.map(([words]) => String(words))).toEqual([expect.stringContaining('made to fall over')]); said.mockRestore(); log.close()
}, 60_000)
