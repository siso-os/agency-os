import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Rule } from '../workspace/src/base/model.ts'
import { run } from '../workspace/src/rules/run.ts'
const now = () => Date.now(), HOUR = 3600000
it('remembers the exact early reply once and reconciles an overdue sibling after a restart', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'case-inbox-'))
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'))
  const r: Rule = { id: 'r', on: true, when: { is: 'joins' }, tests: [], by: 'me', at: now(), since: now(), then: [{ id: 'wait', do: 'wait', for: { is: 'until', event: { is: 'answer' }, count: 1, unit: 'hours',
    met: [{ id: 'ok', do: 'tell', who: ['*owners'], words: 'Answered {bill_id}' }],
    else: [{ id: 'late', do: 'tell', who: ['*owners'], words: 'Reminder {bill_id}' }] } }] }
  const first = (): Held => ({ ...bare(), rule: [r],
    thread: [{ id: 'shared', who: { name: 'Example' }, wire: 'pretend', state: 'open', at: now(), made: now(), read: {} }],
    bill: ['a', 'b'].map(id => ({ id, by: 'me', at: now(), way: 'in', number: id, who: 'Example', currency: 'USD', tax: '0',
      lines: [{ id: 'line', words: 'Test', count: 1, price: 10 }], sent: '2026-12-20', due: '2026-12-21', state: 'sent' })),
  })
  const start = () => serve({ keep: sqliteKeep(folder), first, who: () => 'me' })
  let os = await start()
  try {
    const reply = { id: 'reply', thread: 'shared', to: 'sent-a', by: '', at: now(), way: 'in' as const, words: 'Received' }
    os.box.put('turn', reply)
    await os.box.settled()
    vi.setSystemTime(now() + 10_000)
    for (const id of ['b', 'a']) {
      run(os.box, { id: 'run-' + id, rule: r, on: { of: 'bill', id }, facts: { bill_id: id, thread_id: 'shared', turn_id: 'sent-' + id } })
      await os.box.settled()
    }
    os.box.put('turn', reply)
    await os.box.settled()
    expect(os.box.one('ran', 'run-a')?.state).toBe('done')
    expect(os.box.one('ran', 'run-b')?.state).toBe('waiting')
    expect(os.box.all('notice').map(one => one.to + ': ' + one.words)).toEqual(['me: Answered a'])
    await os.close()
    vi.setSystemTime(now() + 2 * HOUR)
    os = await start()
    expect(os.box.one('ran', 'run-b')?.state).toBe('done')
    expect(os.box.all('notice').map(one => one.to + ': ' + one.words).sort()).toEqual(['me: Answered a', 'me: Reminder b'])
  } finally { vi.useRealTimers(); await os.close(); rmSync(folder, { recursive: true, force: true }) }
})

it('matches individual row notifications in order, including repeated rows and an early answer', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const { recordCases } = await import('../workspace/src/server/case-events.ts')
  const { Box } = await import('../workspace/src/base/box.ts')
  const db = new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE case_wait(topic, runId, jobId, stepPath, generation, since); CREATE TABLE case_event(topic, occurred)')
    const sql = vi.fn((text: string, ...params: (string | number | null | Uint8Array)[]) => db.prepare(text).all(...params))
    const box = new Box({ read: async () => bare(), write: async () => {} }, bare())
    const edits = Array.from({ length: 163 }, (_, n) => ({ id: String(n), of: 'row' as const, item: String(n % 161), at: n, by: 'me', now: null, was: null }))
    expect(recordCases(sql, box, edits)).toEqual([])
    expect(sql).toHaveBeenCalledTimes(1)
    for (const id of ['0', '1', '160']) {
      const key = JSON.stringify(['row', id])
      sql('INSERT INTO case_wait VALUES(?,?,?,?,?,?)', key, 'run' + id, 'j', 'step', 1, 2)
      if (id === '1') sql('INSERT INTO case_event VALUES(?,?)', key, 3)
    }
    const expected = edits.flatMap(one => recordCases(sql, box, [one]))
    expect(expected).toHaveLength(5)
    sql.mockClear()
    expect(recordCases(sql, box, edits)).toEqual(expected)
    expect(sql).toHaveBeenCalledTimes(4)
  } finally { db.close() }
})
