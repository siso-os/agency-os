import { it } from 'vitest'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openJobs } from '../workspace/src/server/jobs.ts'

it('leases a five-second job across two SQLite connections and runs the next tick once', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'quick-')), a = sqliteKeep(dir), b = sqliteKeep(dir)
  let count = 0
  const jobs = [{ id: 'quick', every: 5000, most: 2000, run: async () => { count++ } }]
  const open = (keep: typeof a) => openJobs({ keep, jobs, tell: () => {} })
  try {
    const left = await open(a), right = await open(b)
    for (const tick of [100000, 105000, 110000]) await Promise.all([left.look(tick), right.look(tick)])
    assert.equal(count, 3)
    assert.equal((await left.lines('quick'))[0]?.many, 3)
    const restarted = await open(b)
    await restarted.look(110000)
    assert.equal(count, 3)
    await restarted.look(115000)
    assert.equal(count, 4)
  } finally { await a.close(); await b.close(); rmSync(dir, { recursive: true, force: true }) }
})
it('keeps an active lease when the second scheduler is a millisecond behind', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'skew-')), a = sqliteKeep(dir), b = sqliteKeep(dir)
  let entered!: () => void, finish!: () => void, count = 0
  const started = new Promise<void>(resolve => { entered = resolve })
  const held = new Promise<void>(resolve => { finish = resolve })
  const jobs = [{ id: 'mail', every: 60000, most: 5000, run: async () => { if (++count === 1) { entered(); await held } } }]
  const open = (keep: typeof a) => openJobs({ keep, jobs, tell: () => {} })
  const left = await open(a), right = await open(b)
  const first = left.look(100000)
  try {
    await started
    await right.look(99999)
    assert.equal(count, 1)
  } finally { finish(); await first; await a.close(); await b.close(); rmSync(dir, { recursive: true, force: true }) }
})
