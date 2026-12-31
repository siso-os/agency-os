// The owner's first way in outlives a restart. On 31 December 2026 every restart before the owner pressed the link they had been sent made a new one,
// and the one in their hands opened nothing. Here the whole server stops and starts again over the same folder, as a container does.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { LINK_LASTS } from '../workspace/src/server/doors.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { ownerOf } from '../workspace/src/server/sight.ts'
import { welcome } from '../workspace/src/server/start.ts'

const AT = 'https://team.test', tokenIn = (said: string) => /#\/door\/([\w-]{43})/.exec(said)?.[1]
let data = '', os: Served
const open = async () => { os = await serve({ keep: sqliteKeep(data), first: () => bare(), address: AT }) }
/** What a start says to whoever reads its log. */
const says = async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  try { await welcome(os, AT); return log.mock.calls.flat().join('\n') } finally { log.mockRestore() }
}
const restarted = async () => { await os.close(); await open(); return says() }
const press = async (link: string) => (await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link, name: 'Ann' }) }), '192.0.2.7')).status

beforeEach(async () => { data = mkdtempSync(join(tmpdir(), 'owner-link-')); await open() })
afterEach(async () => { vi.useRealTimers(); await os.close(); rmSync(data, { recursive: true, force: true }) })

it('is made at the first start, and every restart leaves that same link working', async () => {
  expect(await os.hasValidOwnerLink()).toBe(false)
  const sent = tokenIn(await says())!
  expect(sent).toBeTruthy(); expect(await os.hasValidOwnerLink()).toBe(true)
  for (let n = 0; n < 3; n++) {
    const said = await restarted()
    expect(tokenIn(said)).toBeUndefined(); expect(said).toContain('already waiting'); expect(said).toContain('start.js link')
  }
  expect(await press(sent)).toBe(200)
  // Somebody is in: a restart says nothing more about it, and the link that was used is none any more.
  expect(await restarted()).toBe(''); expect(await os.hasValidOwnerLink()).toBe(false)
})

it('is replaced when somebody asks for a new one: the one before opens nothing', async () => {
  const sent = tokenIn(await says())!, fresh = tokenIn(await os.link())!
  expect(fresh).not.toBe(sent); expect(await press(sent)).not.toBe(200)
  expect(tokenIn(await restarted())).toBeUndefined(); expect(await press(fresh)).toBe(200)
})

it('is made again once it ran out, and a link of somebody else is not the owner\'s', async () => {
  const owner = ownerOf(os.box)!
  await os.write(owner.id, [{ id: 'bob-comes', of: 'person', item: 'bob', by: owner.id, at: Date.now(), was: null, now: { id: 'bob', name: 'Bob', role: '', team: '', email: '', access: 'member' } }]); expect(os.box.one('person', 'bob')).toBeTruthy()
  await os.link('bob'); expect(await os.hasValidOwnerLink()).toBe(false)
  const sent = tokenIn(await says())!; expect(sent).toBeTruthy()
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + LINK_LASTS + 1 })
  const next = tokenIn(await says())!; expect(next).toBeTruthy(); expect(next).not.toBe(sent)
  expect(await press(sent)).not.toBe(200); expect(await press(next)).toBe(200)
})
