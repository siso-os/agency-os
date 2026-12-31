import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { isOpen } from '../workspace/src/server/web.ts'
import type { Doc } from '../workspace/src/docs/kinds.ts'

const KEY = 'a'.repeat(32)
const CHILD_KEY = 'b'.repeat(32)

it('revokes public /p/ links when a page or its parent becomes restricted by only', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bos-web-priv-'))
  const keep = sqliteKeep(dir)
  const now = Date.now()
  const baseDoc = (id: string, title: string, text: string, extra: Partial<Doc> = {}): Doc => ({
    id, parent: null, order: 0, title,
    body: [{ id: `p-${id}`, type: 'paragraph', content: [{ type: 'text', text, styles: {} }] }],
    by: 'owner', at: now, made: now,
    ...extra,
  })
  const os = await serve({
    keep,
    who: async () => 'owner',
    first: () => ({
      house: [{ id: 'house', name: 'Test Shop', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', lang: 'vi', look: 'blue', ground: 'drawn:paper', places: ['docs'], me: 'owner' }],
      person: [{ id: 'owner', name: 'Owner', role: 'Owner', team: 'Shop', email: 'owner@example.invalid', access: 'owner' }],
      doc: [
        baseDoc('doc-web-open', 'Open', 'WEB_PUBLIC_BODY', { web: { key: KEY, by: 'owner', at: now } }),
        baseDoc('doc-web-child', 'Child', 'WEB_CHILD_BODY', { parent: 'doc-web-open', web: { key: CHILD_KEY, by: 'owner', at: now } }),
      ],
    }) as never,
  })
  try {
    // Open initially
    const openRes = await os.fetch(new Request(`http://local.test/p/${KEY}`))
    expect(openRes.status).toBe(200)
    expect(await openRes.text()).toContain('WEB_PUBLIC_BODY')

    // Patch doc-web-open to only: ['owner'] via /api/changes
    const wasDoc = baseDoc('doc-web-open', 'Open', 'WEB_PUBLIC_BODY', { web: { key: KEY, by: 'owner', at: now } })
    const nowDoc = baseDoc('doc-web-open', 'Open', 'WEB_PUBLIC_BODY', { only: ['owner'], web: { key: KEY, by: 'owner', at: now } })
    const changeRes = await os.fetch(new Request('http://local.test/api/changes', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://local.test' },
      body: JSON.stringify({
        changes: [{ id: 'chg-1', of: 'doc', item: 'doc-web-open', by: 'owner', at: now, was: wasDoc, now: nowDoc }],
      }),
    }))
    expect(changeRes.status, await changeRes.clone().text()).toBe(200)

    // Public /p/ link must be closed immediately for both the doc and its child
    expect((await os.fetch(new Request(`http://local.test/p/${KEY}`))).status).toBe(404)
    expect((await os.fetch(new Request(`http://local.test/p/${CHILD_KEY}`))).status).toBe(404)

    // Stored doc.web itself must be stripped
    const allRes = await os.fetch(new Request('http://local.test/api/all'))
    const all = await allRes.json() as { held?: { doc?: Doc[] }; doc?: Doc[] }
    const docs = all.held?.doc ?? all.doc ?? []
    expect(docs.find((d) => d.id === 'doc-web-open')?.web).toBeUndefined()

    // Direct isOpen check also rejects doc.only
    expect(isOpen(baseDoc('x', 'X', 'Y', { only: ['owner'], web: { key: KEY, by: 'owner', at: now } }), '2026-12-31')).toBe(false)
  } finally {
    await os.close?.()
    rmSync(dir, { recursive: true, force: true })
  }
})
