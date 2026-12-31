// origin: siso build. Whoever wants a thing that is sold out is written down with their yes and told once when it is back: who asked first is first, and never more people than pieces.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Wait } from '../workspace/src/base/model.ts'
import { freeOf, lineFor, markTurns, putDown, stillTurn, takeOff, toldThem, TURN, turnFor, wordsDue, type Asked } from '../workspace/src/goods/back.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { hasGone, lineUp, pageIn, stillWanted } from '../workspace/src/server/due.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import type { Post } from '../workspace/src/server/send.ts'
import { goOut } from '../workspace/src/stock/goods.ts'
import { EN } from '../workspace/src/shop/words/en.ts'
import { shopHeld } from './shop-goods.ts'

const NOW = Date.now(), HOUR = 3_600_000, JUG = 'jug'
const boxOf = () => new Box(memorySource(), shopHeld())
const left = (box: Box, n: number, id = JUG) => { const row = box.one('row', id)!; box.patch('row', id, { values: { ...row.values, left: n } }) }
const ask = (box: Box, name: string, more: Partial<Asked> = {}, at = NOW) => putDown(box, { thing: JUG, name, email: `${name.toLowerCase()}@mail.example`, from: 'till', yes: true, ...more }, at)
const names = (all: Wait[]) => all.map((one) => one.who.name)

describe('who waits for a thing', () => {
  it('writes down only who said yes, can be reached, and waits for what is not there', () => {
    const box = boxOf(); expect(freeOf(box, JUG)).toBe(0)
    expect(ask(box, 'Ada', { yes: false })).toEqual({ ok: false, why: 'yes' }); expect(ask(box, 'Ada', { email: 'ada@' })).toEqual({ ok: false, why: 'reach' }); expect(ask(box, 'Ada', { email: undefined })).toEqual({ ok: false, why: 'reach' })
    expect(ask(box, 'Ada', { thing: 'mug' })).toEqual({ ok: false, why: 'here' }); expect(ask(box, 'Ada', { thing: 'nothing' })).toEqual({ ok: false, why: 'gone' }); expect(box.all('wait')).toEqual([])
    expect(ask(box, 'Ada')).toMatchObject({ ok: true, again: false }); expect(box.all('wait')[0]).toMatchObject({ thing: JUG, n: 1, yes: NOW, from: 'till', by: 'me' })
  })
  it('keeps one place for one person, however they write their number, and what they want now counts', () => {
    const box = boxOf(); ask(box, 'Ada', { email: undefined, phone: '020 7946 0100' }); ask(box, 'Bo', {}, NOW + 1); expect(ask(box, 'A. Marsh', { email: undefined, phone: '+44 20 7946 0100', n: 3 }, NOW + 2)).toMatchObject({ again: true })
    expect(lineFor(box, JUG).map((one) => [one.who.name, one.n])).toEqual([['Ada', 3], ['Bo', 1]])
  })
  it('tells whoever asked first, and no more people than there are pieces', () => {
    const box = boxOf(); for (const [n, name] of ['Ada', 'Bo', 'Cy', 'Dee'].entries()) ask(box, name, {}, NOW + n)
    expect(turnFor(box, JUG)).toEqual([]); expect(markTurns(box, NOW)).toBe(0)
    left(box, 2); expect(names(turnFor(box, JUG, NOW))).toEqual(['Ada', 'Bo']); expect(markTurns(box, NOW)).toBe(2); expect(markTurns(box, NOW)).toBe(0)
    const [ada, bo] = lineFor(box, JUG); toldThem(box, ada!.id, 'mail', 'me', NOW)
    expect(names(turnFor(box, JUG, NOW + HOUR))).toEqual(['Bo']); toldThem(box, bo!.id, 'mail', 'me', NOW)
    // Both were told and nobody has bought: what is there is theirs for two days, then the next two hear.
    expect(turnFor(box, JUG, NOW + HOUR)).toEqual([]); expect(names(turnFor(box, JUG, NOW + TURN + 1))).toEqual(['Cy', 'Dee'])
  })
  it('counts how many each wants, and one who wants more than there are still hears of it', () => { const box = boxOf(); ask(box, 'Ada', { n: 5 }); ask(box, 'Bo', {}, NOW + 1); left(box, 3); expect(names(turnFor(box, JUG, NOW))).toEqual(['Ada']); left(box, 6); expect(names(turnFor(box, JUG, NOW))).toEqual(['Ada', 'Bo']) })
  it('takes the turn back where it is sold again before the word went, and gives it again the next time', () => {
    const box = boxOf(); ask(box, 'Ada'); left(box, 1); markTurns(box, NOW); const { id } = lineFor(box, JUG)[0]!; expect(stillTurn(box, id, NOW, NOW)).toBe(true)
    goOut(box, JUG, 1, { why: 'sold' }); if (freeOf(box, JUG)) left(box, 0); expect(stillTurn(box, id, NOW, NOW)).toBe(false); markTurns(box, NOW + 1); expect(box.one('wait', id)!.due).toBeUndefined()
    left(box, 1); markTurns(box, NOW + HOUR); expect(box.one('wait', id)!.due).toBe(NOW + HOUR)
  })
  it('tells nobody who was taken off', () => { const box = boxOf(); ask(box, 'Ada'); takeOff(box, lineFor(box, JUG)[0]!.id); left(box, 1); expect(turnFor(box, JUG, NOW)).toEqual([]) })
})
describe('the word that goes out', () => {
  const out = () => { const posts: Post[] = []; return { posts, send: { rules: async () => ({ ...USUAL, on: { email: true, sms: true } }), since: async () => 0, add: async (one: Post) => { if (posts.some((each) => each.once === one.once)) return { no: 'once' } as never; posts.push(one); return { id: newId() } as never } } } }
  it('goes the one way out, once, by mail or as a text, and marks them told', async () => {
    const box = boxOf(), { posts, send } = out(); ask(box, 'Ada'); ask(box, 'Bo', { email: undefined, phone: '020 7946 0100' }, NOW + 1); left(box, 2); markTurns(box, NOW)
    expect(await lineUp(box, send, { now: NOW, address: 'https://shop.test' })).toBe(2); expect(await lineUp(box, send, { now: NOW + 5, address: 'https://shop.test' })).toBe(0)
    expect(posts.map((one) => [one.way, one.to, one.kind, one.alone])).toEqual([['email', 'ada@mail.example', 'restock', true], ['sms', '+442079460100', 'restock', true]])
    expect(posts[0]!.words).toContain('is back.'); expect(posts[0]!.words).toContain(`https://shop.test/s/products/`); const one = { ...posts[0]!, about: posts[0]!.about! }
    expect(stillWanted(box, one, NOW)).toBe(true); hasGone(box, one); expect(box.one('wait', one.about)!.told).toMatchObject({ how: 'mail' }); expect(stillWanted(box, one, NOW)).toBe(false); expect(wordsDue(box, NOW)).toHaveLength(1)
  })
  it('names no page the shop does not have', () => { const box = boxOf(); expect(pageIn(box)(JUG, 'en')).toBeUndefined(); expect(pageIn(box, 'https://shop.test')('secret', 'en')).toBeUndefined(); expect(pageIn(box, 'https://shop.test')('mug', 'en')).toMatch(/^https:\/\/shop\.test\/s\/products\/morning-mug\/mug$/) })
})
describe('on the web page', () => {
  let folder: string, os: Served
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'os-back-')); os = await serve({ keep: sqliteKeep(folder), first: shopHeld }) })
  afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const AT = 'http://os.test'
  const get = async (path: string) => (await os.fetch(new Request(AT + path), '10.0.0.1')).text()
  const post = async (body: Record<string, string>, from = '10.0.0.1') => { const got = await os.fetch(new Request(`${AT}/s/back`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() }), from); return { status: got.status, to: got.headers.get('location') ?? '' } }
  const on = () => { const site = os.box.all('site').find((one) => one.kind === 'shop')!; os.box.patch('site', site.id, { shop: { ...site.shop, back: true } }) }
  it('asks nobody for an address until the house switched it on', async () => { expect((await post({ id: JUG, reach: 'ada@mail.example', yes: '1' })).status).toBe(404); expect(os.box.all('wait')).toEqual([]) })
  it('writes them down once, says the same to everybody, and wants their yes', async () => {
    on(); const { slug } = { slug: (await os.fetch(new Request(`${AT}/s/products/x/${JUG}`), '10.0.0.1')).headers.get('location')! }; expect(await get(slug)).toContain(EN.backTitle)
    expect((await post({ id: JUG, reach: 'ada@mail.example' })).to).toContain('back=reach'); expect((await post({ id: JUG, reach: 'nobody', yes: '1' })).to).toContain('back=reach'); expect(os.box.all('wait')).toEqual([])
    const first = await post({ id: JUG, reach: 'ada@mail.example', yes: '1' }), second = await post({ id: JUG, reach: 'Ada@mail.example', yes: '1' }); expect(first).toEqual(second); expect(first.to).toContain('back=yes'); expect(os.box.all('wait')).toHaveLength(1)
    expect(os.box.all('wait')[0]).toMatchObject({ from: 'web', who: { email: 'ada@mail.example' } }); expect(await get(first.to.split('#')[0]!)).toContain(EN.backDone)
    // A thing that is there takes nobody in line, and says nothing of it.
    expect((await post({ id: 'mug', reach: 'ada@mail.example', yes: '1' })).status).toBe(303); expect(os.box.all('wait')).toHaveLength(1)
  })
  it('stops whoever sends one form after the other', async () => { on(); const all: number[] = []; for (let n = 0; n < 32; n += 1) all.push((await post({ id: JUG, reach: `a${n}@mail.example`, yes: '1' })).status); expect(all.at(-1)).toBe(429); expect(os.box.all('wait').length).toBeLessThanOrEqual(30) })
})
