// A project update travels as one remark, through the same SQLite server and the same offline queue as comments.
import { afterEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Away, type Held, type Remark } from '../workspace/src/base/model.ts'
import { updateAge, updatesByRow } from '../workspace/src/tables/project-index.ts'
import { AT, came, edit, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)
const key = 'p'.repeat(24)
function first(): Held {
  const held = team()
  return {
    ...held,
    doc: held.doc!.map(doc => ({ ...doc, with: ['gus'] })),
    person: held.person!.map(p => p.id === 'cy' ? { ...p, roles: ['reader'] } : p),
    role: [{ id: 'reader', name: 'Reader', by: 'ann', at: 1, order: 1, icon: '', opens: ['tables'], parts: {}, tables: { projects: { sees: 'all' } } }],
    table: [{ id: 'projects', name: 'Projects', one: 'Project', icon: '', by: 'ann', at: 1, order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] }],
    row: [{ id: 'site', table: 'projects', by: 'ann', at: 1, made: 1, order: 1, values: { name: 'Public project name' } }],
    site: [{ id: 'mine', kind: 'mine', key: 's'.repeat(24), on: true, by: 'ann', at: 1, table: 'projects' }],
    thread: [{ id: 'outside', wire: 'pretend', who: { name: 'Visitor', handle: 'visitor@example.com' }, row: 'site', state: 'done', read: {}, at: 1, made: 1, page: { key, on: true, by: 'ann', at: 1 } }],
  }
}
const update = (id: string, by = 'ann'): Remark => ({ id, by, at: 5000, on: { of: 'row', id: 'site' }, words: 'Waiting for private approval', health: 'at-risk' })
const start = () => open(undefined, { first })

describe('project updates', () => {
  it('shows the project to the client and shared page to the guest, keeping the staff reason out of both', async () => {
    const os = await start(), one = update('u')
    await os.write('ann', [edit('remark', null, one)])
    const guest = await came(os, 'gus'), reader = await came(os, 'cy')
    const outside = await guest.say<{ held: Held }>('GET', '/api/all')
    expect(outside.held.doc?.length).toBeGreaterThan(0)
    expect(JSON.stringify(outside.held)).not.toContain(one.words)
    expect(outside.held.remark ?? []).toEqual([])
    const on = { of: 'doc' as const, id: outside.held.doc![0]!.id }
    await expect(os.write('gus', [edit('remark', null, { ...update('guest', 'gus'), on })])).rejects.toThrow()
    expect((await reader.say<{ held: Held }>('GET', '/api/all')).held.remark).toEqual([one])
    const page = await os.fetch(new Request(AT + '/o/' + key + '/in', {
      method: 'POST', body: new URLSearchParams({ last: 'visitor@example.com' }), headers: { origin: AT, 'x-out': '1' },
    }), '203.0.113.9')
    const body = await page.text()
    expect(page.status).toBe(200)
    expect(body).toContain('Public project name')
    expect(body).not.toContain(one.words)
    expect(body).not.toContain(one.health)
    for (const by of ['gus', 'cy']) await expect(os.write(by, [edit('remark', null, update(by, by))])).rejects.toThrow()
  })

  it('removes existing updates when the role loses the parent row', async () => {
    const os = await start(), reader = await came(os, 'cy'), one = update('u')
    await os.write('ann', [edit('remark', null, one)])
    const role = os.box.one('role', 'reader')!
    await os.write('ann', [edit('role', role, { ...role, tables: { projects: { sees: 'none' } } })])
    const { held } = await reader.say<{ held: Held }>('GET', '/api/all')
    expect(held.row ?? []).toEqual([])
    expect(held.remark ?? []).toEqual([])
    expect(JSON.stringify(held)).not.toContain(one.words)
  })

  it('requires a real project, root, author, valid health and nonblank reason, and keeps a post immutable', async () => {
    const os = await start(), one = update('u')
    const invalid: Partial<Remark>[] = [{ words: '   ' }, { by: 'bob' }, { under: 'other' }, { on: { of: 'row', id: 'missing' } }, { on: { of: 'doc', id: 'welcome' } }, { health: 'other' as never }]
    for (const part of invalid) await expect(os.write('ann', [edit('remark', null, { ...one, ...part })])).rejects.toThrow()
    await os.write('ann', [edit('remark', null, one)])
    await expect(os.write('ann', [edit('remark', one, { ...one, words: 'Replacement' })])).rejects.toThrow()
    await expect(os.write('bob', [edit('remark', one, null)])).rejects.toThrow()
    await os.write('ann', [edit('remark', one, null)])
    expect(os.box.all('remark')).toEqual([])
  })

  it('keeps simultaneous posts and a retry once, in deterministic order even with matching timestamps', async () => {
    const os = await start(), a = update('a'), b = update('b', 'bob'), change = edit('remark', null, a)
    await Promise.all([os.write('ann', [change]), os.write('bob', [edit('remark', null, b)])])
    await os.write('ann', [change])
    await os.write('ann', [edit('remark', null, a)])
    expect(os.box.all('remark')).toHaveLength(2)
    expect(updatesByRow(os.box.all('remark')).get('site')).toEqual([b, a])
  })

  it('keeps the previous summary on refusal and queues a retry through disconnect and reconnect', async () => {
    const prior = update('prior'), next = { ...update('next'), at: 6000 }, held = { ...first(), remark: [prior] }
    const source = memorySource(held), write = source.write
    let attempts = 0
    source.write = async changes => {
      if (++attempts === 1) throw new Error('refused')
      if (attempts === 2) throw new Away()
      return write(changes)
    }
    const box = new Box(source, held)
    try {
      box.put('remark', next)
      expect((await box.settled()).state).toBe('refused')
      expect(box.all('remark')).toEqual([prior])
      box.put('remark', next)
      expect((await box.settled()).state).toBe('waiting')
      expect(box.waitsWith('remark', next.id)).toBe(true)
      box.retry()
      expect((await box.settled()).state).toBe('saved')
      expect(box.waitsWith('remark', next.id)).toBe(false)
      expect(updatesByRow(box.all('remark')).get('site')).toEqual([next, prior])
    } finally { box.dispose() }
  })

  it('indexes 0, 1 and 1,000 rows, ignores echoes, replies and plain comments and says how old a report is', () => {
    const one = update('a')
    expect(updatesByRow([]).size).toBe(0)
    expect(updatesByRow([one, one, { ...update('b'), under: 'a' }, { ...update('c'), health: undefined }]).get('site')).toEqual([one])
    expect(updatesByRow(Array.from({ length: 1000 }, (_, n) => ({ ...update(String(n)), on: { of: 'row', id: String(n) } }))).size).toBe(1000)
    expect(updateAge(0, 30 * 86400000, false)).toBe('30 days ago')
    expect(updateAge(0, 30 * 86400000, true)).toBe('30 ngày trước')
  })
})
