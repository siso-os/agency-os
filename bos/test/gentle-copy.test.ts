import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, expect, it } from 'vitest'
import { gentleCopy } from '../workspace/src/server/gentle-copy.ts'

const folders: string[] = []
afterEach(() => { for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const start = () => {
  const folder = mkdtempSync(join(tmpdir(), 'gentle-')); folders.push(folder)
  const from = join(folder, 'from.db'), to = join(folder, 'to.db'), base = new DatabaseSync(from)
  base.exec('PRAGMA journal_mode = WAL; CREATE TABLE t (id INTEGER PRIMARY KEY, words TEXT)')
  const put = base.prepare('INSERT INTO t (words) VALUES (?)')
  base.exec('BEGIN'); for (let n = 0; n < 20_000; n += 1) put.run(`${n} ${'word '.repeat(60)}`); base.exec('COMMIT')
  closeSync(openSync(to, 'wx', 0o600))
  return { from, to, base, put }
}

it('copies one moment, whole, while others save', async () => {
  const { from, to, base, put } = start()
  let over = false, saves = 0
  const copy = gentleCopy(from, to).finally(() => { over = true })
  while (!over) { put.run('new'); put.run('and its pair'); saves += 1; await new Promise((done) => setImmediate(done)) }
  await copy
  const it = new DatabaseSync(to, { readOnly: true }), many = Number(it.prepare('SELECT COUNT(*) AS n FROM t').get()!.n), last = Number(it.prepare('SELECT MAX(id) AS n FROM t').get()!.n)
  expect(it.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' }); it.close(); base.close()
  expect(saves).toBeGreaterThan(3); expect(many).toBeGreaterThanOrEqual(20_000); expect(last).toBe(many)
})

it('leaves out what was erased', async () => {
  const { from, to, base } = start()
  base.prepare('INSERT INTO t (words) VALUES (?)').run('MADE-UP-SECRET'); base.exec("DELETE FROM t WHERE words = 'MADE-UP-SECRET'"); base.close()
  await gentleCopy(from, to)
  expect(readFileSync(to).includes('MADE-UP-SECRET')).toBe(false)
})

it('says so when it cannot be made', async () => {
  const { from, to, base } = start(); base.close()
  writeFileSync(from, 'this is no such file'.repeat(500))
  await expect(gentleCopy(from, to)).rejects.toThrow()
})
