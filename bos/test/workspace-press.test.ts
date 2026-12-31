// A form anybody can press: one budget for an address, half of a form kept for whoever is signed in, and a whole office behind one address still gets through.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Held } from '../workspace/src/base/model.ts'
import { sample } from '../workspace/src/sample.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { limits } from '../workspace/src/server/limits.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://quay.test', folders: string[] = [], opened: Served[] = [], HOUR = 3_600_000
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const folder = () => { const one = mkdtempSync(join(tmpdir(), 'os-press-')); folders.push(one); return one }
const many = (n: number, run: () => boolean) => { let through = 0; for (let k = 0; k < n; k += 1) if (!run()) through += 1; return through }

describe('one budget for a form', () => {
  it('stops an address at its own, and what it is refused is taken from nobody', async () => {
    const keep = sqliteKeep(folder()), press = limits(keep, 'x').fair('send', 100, 800, HOUR)
    expect(many(5_000, () => press('192.0.2.1', 'form', false))).toBe(100); expect(many(30, () => press('192.0.2.2', 'form', false)), 'thirty of an office').toBe(30)
    // The address counts over every form, and the form over every address.
    expect(press('192.0.2.1', 'other', false)).toBe(true); await keep.close()
  })
  it('keeps half for whoever is signed in, however many strangers press', async () => {
    const keep = sqliteKeep(folder()), press = limits(keep, 'x').fair('send', 100, 800, HOUR); let through = 0
    for (let n = 0; n < 50; n += 1) through += many(100, () => press(`3.3.3.${n}`, 'form', false))
    expect(through).toBe(400); expect(press('192.0.2.4', 'form', false)).toBe(true); expect(many(100, () => press('me ann', 'form', true))).toBe(100); expect(press('192.0.2.4', 'other', false)).toBe(false); await keep.close()
  })
  it('holds after a restart', async () => {
    const keep = sqliteKeep(folder()), first = limits(keep, 'x').fair('send', 3, 800, HOUR); many(9, () => first('192.0.2.1', 'form', false)); await new Promise((done) => { setTimeout(done, 50) })
    const later = limits(keep, 'x'), again = later.fair('send', 3, 800, HOUR); await later.ready(); expect(again('192.0.2.1', 'form', false)).toBe(true); expect(again('192.0.2.2', 'form', false)).toBe(false); await keep.close()
  })
})

describe('on a server', () => {
  const held = sample(), FRONT = `/o/${held.site!.find((one) => one.id === 'front')!.key}`
  const start = async (first: () => Held = () => ({ ...sample(), deed: [], rule: [] })) => { const os = await serve({ keep: sqliteKeep(folder()), first }); opened.push(os); return os }
  const send = (os: Served, from: string, name: string, cookie = '') => os.fetch(new Request(`${AT}${FRONT}/ask`, { method: 'POST', headers: { origin: AT, ...(cookie ? { cookie } : {}) }, body: new URLSearchParams({ name, reach: `${name}@home.test`, words: 'Hello' }) }), from).then((got) => got.status)
  it('one who goes on pressing stops only themselves: the next address, and whoever works here at the same one, still send', async () => {
    const os = await start(), at = '10.9.0.1', me = os.box.all('person').find((one) => one.access === 'owner' && !one.agent)!.id, link = (await os.link(me)).split('/').at(-1)
    const cookie = (await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link }) }), at)).headers.get('set-cookie')!.split(';')[0]!
    let through = 0; for (let n = 0; n < 260; n += 1) if ((await send(os, at, `bot${n}`)) < 400) through += 1
    expect(through).toBe(100); expect(await send(os, '10.9.0.2', 'mai')).toBeLessThan(400); expect(await send(os, at, 'colleague', cookie)).toBeLessThan(400)
  })
  it('an office of forty behind one address all get theirs in', async () => {
    const os = await start(), said: number[] = []; for (let n = 0; n < 40; n += 1) said.push(await send(os, '10.9.0.3', `person${n}`)); expect(said.filter((one) => one >= 400)).toEqual([])
  })
})
