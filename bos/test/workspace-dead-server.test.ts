// @vitest-environment node
// The server is gone and all there is left is a copy: put into an empty folder, the app starts from it, the same people get in with their password and
// second step, a photo opens, and what waited goes out once an owner looked at it. Synthetic business; no message leaves this machine.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, expect, it } from 'vitest'
import { snapshotOnce } from '../workspace/ops/restore/backup-sqlite.mjs'
import { restoreSqlite } from '../workspace/ops/restore/restore-sqlite.mjs'
import type { Sending } from '../workspace/src/send/names.ts'
import { holdOf } from '../workspace/src/server/keep.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { AT, Browser, KEY, WORD, open, shows, shutAll, stop, twoStep, type Os } from './workspace-ways-kit.ts'

const top = mkdtempSync(join(tmpdir(), 'bos-dead-')), PHOTO = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4])
afterEach(shutAll)
afterAll(() => rmSync(top, { recursive: true, force: true }))
const file = (os: Os, by: Browser, method: string, body?: Uint8Array<ArrayBuffer>) => os.fetch(new Request(`${AT}/api/files/photo-1`, { method, headers: { ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'image/png' }), cookie: [...by.jar].map((one) => one.join('=')).join('; ') }, body }), '10.0.0.1')

it('goes from a dead server to a shop somebody is signed in to', async () => {
  const old = join(top, 'old'), archive = join(top, 'archive'), fresh = join(top, 'fresh'), sent: string[] = []
  // The key of the server lies beside the business, as `start.ts` puts it.
  mkdirSync(old, { recursive: true }); writeFileSync(join(old, 'seal.key'), KEY)
  const way = (async (to: string) => { sent.push(String(to)); return Response.json({ id: 'one' }) }) as unknown as typeof fetch
  const before = await open(old, { fetch: way }), { one: ann, key } = await twoStep(before, 'ann')
  expect((await file(before, ann, 'PUT', PHOTO)).status).toBe(200)
  before.box.put('file', { id: 'photo-1', name: 'Front.png', type: 'image/png', size: PHOTO.length, by: 'ann', at: 1 } as never); await before.box.settled()
  expect((await ann.say('POST', '/api/services/email', { fields: { key: 're_madeupkey_long_enough', from: 'hello@hearth.test' } })).status).toBe(200)
  // No quiet hours, or this holds only by day.
  expect((await ann.say('POST', '/api/send', { rules: { on: { email: true }, quiet: { from: '00:00', until: '00:00' } } })).status).toBe(200)
  // It waits for its hour, so it is still here when the copy is made.
  const now = Date.now(), writer = await openSend({ keep: before.keep, box: before.box, holds: Object.assign(() => 'held', {}), vault: { list: async () => [], get: async () => null }, fetch: way })
  await writer.add({ once: 'ready', way: 'email', to: 'mia@example.test', head: 'Hearth', words: 'Your lamp is ready', kind: 'bill', by: 'ann', alone: true, at: now + 1, until: now + 86_400_000 } as never, now)
  await stop(before); const went = sent.length

  snapshotOnce({ dataDir: old, archiveDir: archive, fullCheck: true })
  rmSync(old, { recursive: true, force: true })
  restoreSqlite({ archiveDir: archive, dataDir: fresh })

  const after = await open(fresh, { seal: readFileSync(join(fresh, 'seal.key'), 'utf8').trim(), paused: holdOf(fresh, fresh, ''), fetch: way }), again = new Browser(after)
  expect(await again.enter('ann', WORD)).toMatchObject({ code: true }); expect(await again.who()).toBeNull()
  expect((await again.enter('ann', WORD, await shows(key, 1))).status).toBe(200); expect(await again.who()).toBe('ann')
  const photo = await file(after, again, 'GET'); expect(photo.status).toBe(200); expect(new Uint8Array(await photo.arrayBuffer())).toEqual(PHOTO)
  // Nothing goes by itself: the copy may have been older than the last message.
  await again.say('POST', '/api/jobs/send'); expect(sent).toHaveLength(went)
  const { recovery } = await again.say<Sending>('GET', '/api/send'); expect(recovery!.messages.map((one) => one.to)).toEqual(['mia@example.test'])
  expect((await again.say('POST', `/api/send/${recovery!.token}`, { does: 'resume' })).status).toBe(200)
  await again.say('POST', '/api/jobs/send'); expect(sent.slice(went).filter((one) => one.includes('resend'))).toHaveLength(1)
})
