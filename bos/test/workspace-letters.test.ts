// A paper that goes out as a link: what the other side reads, who may send one, and that nothing about a signed one can change.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Change, Kind, Kinds, Letter, Person, Role } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { write } from '../workspace/src/docs/write.ts'
import { opensUp, reachOf } from '../workspace/src/hands/may.ts'
import { piecesOf } from '../workspace/src/hands/told.ts'
import { behind, isTheirs, papersOf } from '../workspace/src/doors/keys.ts'
import { keptBy } from '../workspace/src/print/kept.ts'
import { agreedPage, asLetter } from '../workspace/src/print/older.ts'
import { zipOf } from '../workspace/src/print/zip.ts'
import { changed, deviceOf, DRAWN, lettersOf, moment, proofOf, sealOf, send, signLetter, wentHow } from '../workspace/src/print/letters.ts'
import { canonical, sheetWords } from '../workspace/src/print/sheet.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { sees as mayRead } from '../workspace/src/server/sight.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { readPdf } from './exam/read.ts'

const NOW = Date.parse('2026-12-24T10:00:00Z'), AT = 'http://works.test', folders: string[] = [], open: Served[] = []
beforeEach(() => { setLocale('en') })
afterEach(() => { vi.useRealTimers() })
afterAll(async () => { for (const one of open) await one.close(); for (const one of folders) rmSync(one, { recursive: true, force: true }) })
const base = { by: 'ann', at: NOW }, person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@works.test`, access: 'member', ...more })
const NOTHING: Role = { ...base, id: 'packer', name: 'Packer', icon: 'Boxes', order: 1, opens: ['tables'], parts: { docs: { sees: 'all' } }, tables: {} }
const held = () => { const all = bare({ name: 'Fable Works' }, { id: 'ann', name: 'Ann' }); return { ...all, house: [{ ...all.house![0]!, currency: 'GBP', zone: 'Europe/London', head: '12 Harbour Street', paper: { tax: 'VAT 123' } }], role: [NOTHING], person: [...all.person!, person('bob'), person('gus', { access: 'guest' }), person('pat', { roles: ['packer'] }), person('scout', { agent: true, boss: 'ann', may: { customers: 'alone', money: 'alone' } })],
  order: [{ ...base, id: 'o', number: '1042', who: 'Anna Kowalska', lines: [{ id: 'l1', words: 'Garden wall <b>', count: 14, price: 165_00, tax: '20' }], currency: 'GBP', state: 'draft' as const, steps: [] }],
  bill: [{ ...base, id: 'b', way: 'in' as const, number: 'INV-7', who: 'Mill', lines: [{ id: 'l', words: 'Flour', count: 2, price: 10_00 }], tax: '20', currency: 'GBP', sent: '2026-12-24', due: '2027-01-07', state: 'sent' as const }],
  doc: [{ ...base, made: NOW, id: 'deal', parent: null, order: 1, title: 'Agreement', body: write('# One\nWe agree.') }, { ...base, made: NOW, id: 'own', parent: null, order: 2, title: 'Private', body: write('Only mine.'), only: ['ann'] }] } }
const here = () => new Box(memorySource(), held() as never)
const made = (box: Box, more: Partial<Parameters<typeof send>[1]> = {}) => send(box, { of: 'order', id: 'o', kind: 'quote', until: '2027-01-31', who: 'Anna Kowalska', email: 'anna@example.com', sign: true, ...more }, NOW) as Letter

describe('a letter', () => {
  it('is kept as it was sent: what changes afterwards is not on it, and it says so', () => {
    const box = here(), letter = made(box), before = canonical(letter.sheet)
    expect(letter.hash).toBe(createHash('sha256').update(before).digest('hex')); expect(changed(box, letter)).toBe(false)
    box.patch('order', 'o', { lines: [{ ...box.one('order', 'o')!.lines[0]!, count: 20 }] })
    expect(canonical(box.one('letter', letter.id)!.sheet)).toBe(before); expect(changed(box, letter)).toBe(true)
    const next = made(box, { instead: letter.id }); expect(next.hash).not.toBe(letter.hash); expect(box.one('letter', letter.id)!.off).toBe(NOW)
    // The old address leads to the paper that stands now.
    expect(behind(box, letter.key)).toEqual({ letter: next }); expect(lettersOf(box, 'order', 'o').map((one) => one.id)).toContain(next.id)
  })
  it('is told in a few words, in both languages', () => {
    const box = here(), letter = made(box), signed = { ...letter, signed: { name: 'Anna Kowalska', at: NOW } } as Letter, says = (was: Letter | null, now: Letter, lang: 'en' | 'vi') => piecesOf(box, [{ of: 'letter', item: letter.id, was, now, by: 'ann', at: NOW, id: 'c' } as unknown as Change], lang).map((one) => one.words).join('')
    expect(says(null, letter, 'en')).toBe('Sent Anna Kowalska Quote 1042'); expect(says(letter, signed, 'en')).toBe('Anna Kowalska signed Quote 1042'); expect(says(letter, { ...letter, off: NOW }, 'en')).toBe('Shut the link of Anna Kowalska to Quote 1042'); expect(says(null, letter, 'vi')).toBe('Đã gửi Anna Kowalska Quote 1042')
  })
  it('is signed once, by a name, and never after its last day or once it is shut', () => {
    const box = here(), letter = made(box), sign = (one: Letter, name = 'Anna Kowalska', now = NOW) => signLetter(box, one, { name, from: '10.0.0.7', on: 'Firefox, Linux', drawn: 'M10 20L40 60L80 20' }, now), fresh = () => box.one('letter', letter.id)!
    expect(sign(letter, ' a ')).toBeUndefined(); expect(sign(letter, 'Anna', Date.parse('2027-02-01T12:00:00Z'))).toBeUndefined()
    expect(sign({ ...letter, sheet: { ...letter.sheet, title: 'Quote 1' } })).toBeUndefined()
    expect(sign(letter)!.signed).toMatchObject({ name: 'Anna Kowalska', from: '10.0.0.7', drawn: 'M10 20L40 60L80 20' }); expect(sign(fresh(), 'Eve')).toBeUndefined(); expect(fresh().signed!.name).toBe('Anna Kowalska')
    const proof = sheetWords(proofOf(box, fresh())!); for (const word of ['Anna Kowalska', '10.0.0.7', letter.hash, 'anna@example.com', '24 December 2026', 'GMT']) expect(proof).toContain(word)
    expect(box.all('notice').some((one) => one.to === 'ann' && one.words === 'Anna Kowalska signed Quote 1042')).toBe(true)
    const shut = made(box); box.patch('letter', shut.id, { off: NOW }); expect(sign(box.one('letter', shut.id)!)).toBeUndefined(); expect(behind(box, shut.key)).toBeUndefined()
    expect(wentHow(box, 'order', 'o', NOW, fresh()).map((one) => one.is)).toEqual(['made', 'sent', 'opened', 'signed'])
  })
  it('says an invoice is paid when all of it is here, and no longer when the money went back', () => {
    const box = here(), DAY = 86_400_000, is = () => wentHow(box, 'bill', 'b', NOW + 9 * DAY).map((one) => one.is), pay = (id: string, amount: number, day: number, more: object = {}) => { box.put('payment', { id, dir: 'in', way: 'cash', for: 'part', amount, currency: 'GBP', bill: 'b', by: 'ann', at: NOW + day * DAY, ...more }) }
    expect(is()).toEqual(['made', 'sent']); pay('p1', 10_00, 1); expect(is()).toEqual(['made', 'sent'])
    pay('p2', 14_00, 3); expect(wentHow(box, 'bill', 'b', NOW + 9 * DAY).at(-1)).toEqual({ is: 'paid', at: NOW + 3 * DAY })
    pay('p3', 14_00, 4, { dir: 'back', turns: 'p2', why: 'By mistake' }); expect(is()).toEqual(['made', 'sent'])
    const marked = here(); marked.patch('bill', 'b', { state: 'paid', paid: '2026-12-30' }); expect(wentHow(marked, 'bill', 'b', NOW).at(-1)).toEqual({ is: 'paid', at: Date.parse('2026-12-30') })
  })
  it('of a customer from before is one of these as they open it, and what they said yes to stays', () => {
    const box = here(), old = { title: 'House rules', body: write('No smoking.'), by: 'bob', at: 5 }, thread = { id: 't', wire: 'web' as const, who: { name: 'Anna Kowalska', handle: 'Anna@example.com' }, state: 'open' as const, read: {}, at: 1, made: 1, papers: { a: old, z: { ...old, title: 'Prices', yes: { name: 'Anna K', at: Date.parse('2026-12-01T09:30:00Z') } } } }; box.put('thread', thread)
    expect(asLetter(box, thread, 'z', NOW)).toBeUndefined(); expect(asLetter(box, thread, 'none', NOW)).toBeUndefined()
    const letter = asLetter(box, thread, 'a', NOW)!; expect(letter).toMatchObject({ by: 'bob', who: 'Anna Kowalska', email: 'Anna@example.com', thread: 't', sign: true, on: { of: 'doc', id: 'a' } }); expect(sheetWords(letter.sheet)).toContain('No smoking.')
    const now = box.one('thread', 't')!; expect(Object.keys(now.papers!)).toEqual(['z']); expect(asLetter(box, now, 'a', NOW)).toBeUndefined(); expect(papersOf(box, now).map((one) => one.id)).toEqual([letter.id])
    expect(sheetWords(agreedPage(box, now.papers!.z!))).toMatch(/Anna K agreed to this on their own page on 1 December 2026.*SHA-256 were not kept/s)
    // The names a server gives, and what is found under them here.
    signLetter(box, letter, { name: 'Anna Kowalska', from: '1' }, NOW); expect(keptBy(box, ['thread/t/z', `letter/${letter.id}`, 'letter/gone', 'thread/t/a']).map((one) => one.title)).toEqual(['House rules', 'Prices'])
  })
  it('belongs to a customer by their talk, their row or their address, and those that wait stand first', () => {
    const box = here(), thread = { id: 't', row: 'r', who: { name: 'Anna', handle: 'anna@example.com' } }, by = (more: object) => made(box, { email: undefined, ...more } as never), mine = [by({ thread: 't' }), by({ row: 'r' }), by({ email: 'ANNA@example.com ' })]; by({ row: 'x' }); by({ thread: 'u' }); by({ email: 'eve@example.com' }); by({})
    expect(new Set(papersOf(box, thread as never).map((one) => one.id))).toEqual(new Set(mine.map((one) => one.id))); expect(isTheirs(by({}), { id: 'v', who: { name: 'Nobody' } } as never)).toBe(false)
    signLetter(box, mine[0]!, { name: 'Anna', from: '1' }, NOW); box.patch('letter', mine[1]!.id, { off: NOW }); expect(papersOf(box, thread as never).map((one) => one.id)).toEqual([mine[2]!.id, mine[0]!.id])
  })
  it('goes with others into one file that any system opens', async () => {
    const files = [{ name: 'Báo giá 7.pdf', bytes: new Uint8Array([1, 2, 3]) }, { name: 'a.pdf', bytes: new TextEncoder().encode('123456789') }, { name: 'A.pdf', bytes: new Uint8Array() }], at = mkdtempSync(join(tmpdir(), 'os-zip-')); folders.push(at); writeFileSync(join(at, 'all.zip'), zipOf(files, NOW))
    expect(execFileSync('unzip', ['-tq', join(at, 'all.zip')], { encoding: 'utf8' })).toContain('No errors'); execFileSync('unzip', ['-q', join(at, 'all.zip'), '-d', join(at, 'out')])
    const out = new Map(readdirSync(join(at, 'out')).map((one) => [one.normalize('NFC'), readFileSync(join(at, 'out', one))])); expect([...out.keys()].sort()).toEqual(['A (2).pdf', 'Báo giá 7.pdf', 'a.pdf']); expect(out.get('a.pdf')!.toString()).toBe('123456789'); expect([...out.get('Báo giá 7.pdf')!]).toEqual([1, 2, 3])
  })
  it('takes only the line of a finger as a drawing', () => { for (const bad of ['', 'M0 0', 'M0 0L1 1"/><script>', 'M0 0C1 1 2 2 3 3', 'M1000 0L1 1']) expect(DRAWN.test(bad), bad).toBe(false); expect(DRAWN.test('M0 0L300 100M4 4L5 5')).toBe(true) })
  it('knows a browser by its name', () => { expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBe('Safari, iPhone'); expect(deviceOf('Mozilla/5.0 (Windows NT 10.0) Chrome/143.0 Safari/537.36 Edg/143.0')).toBe('Edge, Windows'); expect(deviceOf('')).toBe('') })
  it('has no line to sign on by hand when it is signed at its link, and is not another paper for that', () => {
    const box = here(), lines = (one: Letter) => one.sheet.blocks.filter((block) => block.is === 'sign').length, read = made(box, { kind: 'delivery', sign: false }), signs = made(box, { kind: 'delivery' }); expect([lines(read), lines(signs)]).toEqual([1, 0]); expect([changed(box, read), changed(box, signs)]).toEqual([false, false])
    // One that went out before, with its lines, is the same paper still.
    expect(changed(box, { ...signs, sheet: read.sheet })).toBe(false); box.patch('order', 'o', { note: 'Ring twice' }); expect([changed(box, read), changed(box, signs)]).toEqual([true, true])
  })
  it('says the moment once in Vietnamese', () => { expect(moment(NOW, 'vi', 'UTC')).toBe('10:00:00 GMT+0 24 tháng 12, 2026'); expect(moment(NOW, 'en', 'UTC')).toContain('24 December 2026') })
  it('is for an agent to write and for a person to open to the world', () => {
    const letter = made(here()), change = (was: Letter | null, now: Letter) => ({ of: 'letter' as const, was, now })
    expect(opensUp(change(null, letter))).toBe(true); expect(opensUp(change(letter, { ...letter, off: 1 }))).toBe(false); expect(reachOf({ ...change(null, letter), id: 'x', item: letter.id, by: 'scout', at: 1 })).toBe('customers')
  })
})

const start = async () => { const data = mkdtempSync(join(tmpdir(), 'os-letters-')); folders.push(data); const os = await serve({ keep: sqliteKeep(data), first: held as never }); open.push(os); return os }
const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null, by: string): Change => ({ id: `e${Math.random()}`, of, item: (now ?? was)!.id, was, now, by, at: NOW }) as never
const call = (os: Served, path: string, body?: Record<string, string>, more: Record<string, string> = {}) => os.fetch(new Request(AT + path, body ? { method: 'POST', body: new URLSearchParams(body), headers: { origin: AT, ...more } } : { headers: more }), '203.0.113.9')

describe('at the door', () => {
  it('stands on a customer’s own page, opened there and signed as at its link', async () => {
    const os = await start(), { box } = os, KEY = 'k'.repeat(24), script = { 'x-out': '1' }; box.put('site', { id: 'mine', kind: 'mine', key: 'm'.repeat(24), on: true, by: 'ann', at: 1 } as never)
    box.put('thread', { id: 't', wire: 'web', who: { name: 'Anna Kowalska', handle: 'anna@example.com' }, state: 'open', read: {}, at: 1, made: 1, page: { key: KEY, on: true, by: 'ann', at: 1 }, papers: { a: { title: 'House rules', body: write('No smoking.'), by: 'ann', at: 5 }, z: { title: 'Old prices', body: write('Ten each.'), by: 'ann', at: 5, yes: { name: 'Anna K', at: 6 } } } } as never)
    const letter = made(box, { until: '2999-01-01' }); await box.settled()
    // Nobody reads or signs there before they have shown who they are.
    expect(await (await call(os, `/o/${KEY}`)).text()).not.toContain('House rules'); expect((await call(os, `/o/${KEY}/paper`, { paper: 'a' }, script)).status).toBe(403)
    const cookie = (await call(os, `/o/${KEY}/in`, { last: 'anna@example.com' }, script)).headers.get('set-cookie')!.split(';')[0]!, mine = async () => (await call(os, `/o/${KEY}`, undefined, { cookie })).text()
    const page = await mine(); for (const word of ['Quote 1042', `/o/${letter.key}`, 'House rules', 'Old prices', 'Agreed by Anna K', 'Ten each.']) expect(page).toContain(word); expect(page).not.toContain('I agree')
    // The way it was done before is gone.
    expect((await call(os, `/o/${KEY}/agree`, { paper: 'a', name: 'Anna Kowalska' }, { ...script, cookie })).status).toBe(404); expect(box.one('thread', 't')!.papers!.a!.yes).toBeUndefined()
    const opened = await (await call(os, `/o/${KEY}/paper`, { paper: 'a' }, { ...script, cookie })).json() as { html: string; to: string }, made_ = box.all('letter').find((one) => one.on.id === 'a')!; expect(opened.to).toBe(made_.key); expect(opened.html).toContain('No smoking.'); expect(opened.html).toContain(`/o/${made_.key}/sign`)
    expect((await call(os, `/o/${made_.key}/sign`, { name: 'Anna Kowalska', agree: 'yes' }, script)).status).toBe(200); expect(box.one('letter', made_.id)!.signed!.name).toBe('Anna Kowalska')
    expect(await mine()).toContain('Signed by Anna Kowalska'); expect(box.all('turn').filter((one) => one.thread === 't').map((one) => one.words)).toEqual(['Signed: House rules (Anna Kowalska)'])
    await expect(os.write('ann', [edit('thread', box.one('thread', 't')!, { ...box.one('thread', 't')!, papers: { ...box.one('thread', 't')!.papers, n: { title: 'New', body: [], by: 'ann', at: 1 } } }, 'ann')])).rejects.toThrow(/./)
  })
  it('is read, counted when somebody has it before them, signed once, and saved with its proof', async () => {
    const os = await start(), letter = { ...made(here()), at: Date.now(), until: '2999-01-01' }; await os.write('ann', [edit('letter', null, letter, 'ann')]); const now = () => os.box.one('letter', letter.id)!
    const first = await call(os, `/o/${letter.key}`), html = await first.text(); expect(first.status).toBe(200); expect(html).toContain('Garden wall &lt;b&gt;'); expect(html).toContain('£2,772'); expect(html).not.toContain('Garden wall <b>'); expect(first.headers.get('x-robots-tag')).toContain('noindex')
    // A chat that fetches the page to show a card of it has not opened it.
    expect(now().opened).toBeUndefined()
    const script = { 'x-out': '1', 'user-agent': 'Mozilla/5.0 (Android 15; Mobile) Firefox/140.0' }; await call(os, `/o/${letter.key}/seen`, { zone: 'UTC' }, script); await call(os, `/o/${letter.key}/seen`, { zone: 'UTC' }, script); expect(now().opened!.many).toBe(1)
    const once = /name="once" value="([^"]+)"/.exec(html)![1]!, form = { name: 'Anna Kowalska', agree: 'yes', drawn: 'M10 20L40 60L80 20', once }
    expect((await call(os, `/o/${letter.key}/sign`, { ...form, name: '', once: 'a'.repeat(24) }, script)).status).toBe(422); expect((await call(os, `/o/${letter.key}/sign`, { name: 'Anna Kowalska', once: 'b'.repeat(24) }, script)).status).toBe(422); expect(now().signed).toBeUndefined()
    const [a, z] = await Promise.all([call(os, `/o/${letter.key}/sign`, form, script), call(os, `/o/${letter.key}/sign`, form, script)]); expect([a.status, z.status]).toEqual([200, 200]); expect(await a.text()).toContain('Signed by Anna Kowalska')
    const { signed } = now(); expect(signed).toMatchObject({ name: 'Anna Kowalska', from: '203.0.113.9', on: 'Firefox, Android', drawn: 'M10 20L40 60L80 20' }); expect(os.box.all('notice').filter((one) => one.words.includes('signed'))).toHaveLength(1)
    await call(os, `/o/${letter.key}/sign`, { ...form, name: 'Eve Adams', once: 'c'.repeat(24) }, script); expect(now().signed).toEqual(signed)
    const file = await call(os, `/o/${letter.key}/pdf`); expect(file.headers.get('content-type')).toBe('application/pdf'); expect(file.headers.get('content-disposition')).toContain('Quote%201042.pdf')
    const { text: pages, beside } = await readPdf(new Uint8Array(await file.arrayBuffer())); expect(pages.length).toBeGreaterThan(1); expect(pages[0]).toContain('2,772'); for (const word of ['Anna Kowalska', '203.0.113.9', letter.hash, 'anna@example.com']) expect(pages.at(-1)).toContain(word)
    // What goes along in the file is what they saw: anybody can work out the same hash.
    expect(createHash('sha256').update((await beside('paper.json'))!).digest('hex')).toBe(letter.hash)
    expect((await call(os, `/o/${letter.key}/pdf/x`)).status).toBe(404); expect((await call(os, '/o/nobodyknowsthisaddress1234/pdf')).status).toBe(404)
  })
  it('cannot be made in another name, with another hash, or changed after it went out', async () => {
    const os = await start(), letter = made(here()), put = (was: Letter | null, now: Letter | null, by: string) => os.write(by, [edit('letter', was, now, by)]), no = /./
    await expect(put(null, { ...letter, id: 'x1' }, 'bob')).rejects.toThrow(no); await expect(put(null, { ...letter, id: 'x2', hash: 'f'.repeat(64) }, 'ann')).rejects.toThrow(no); await expect(put(null, { ...letter, id: 'x3', signed: { name: 'Me', at: 1, from: '' } }, 'ann')).rejects.toThrow(no); await expect(put(null, { ...letter, id: 'x4', key: 'short' }, 'ann')).rejects.toThrow(no); await expect(put(null, { ...letter, id: 'x5', by: 'scout' }, 'scout')).rejects.toThrow(no)
    await put(null, letter, 'ann'); const was = os.box.one('letter', letter.id)!, title = { ...was.sheet, title: 'Quote 1' }
    await expect(put(was, { ...was, sheet: title, hash: sealOf(title) }, 'ann')).rejects.toThrow(no); await expect(put(was, { ...was, signed: { name: 'Anna', at: 1, from: '' } }, 'ann')).rejects.toThrow(no); await expect(put(was, { ...was, until: '2999-01-01' }, 'ann')).rejects.toThrow(no)
    await put(was, { ...was, off: NOW }, 'ann'); expect((await call(os, `/o/${letter.key}`)).status).toBe(404); await put(os.box.one('letter', letter.id)!, { ...was }, 'ann'); expect((await call(os, `/o/${letter.key}`)).status).toBe(200)
    signLetter(os.box, os.box.one('letter', letter.id)!, { name: 'Anna Kowalska', from: '1' }, NOW); await os.box.settled(); const signed = os.box.one('letter', letter.id)!
    await expect(put(signed, { ...signed, off: NOW }, 'ann')).rejects.toThrow(no); await expect(put(signed, null, 'ann')).rejects.toThrow(no)
  })
  it('is for whoever sees all of what it is of, and nobody else', async () => {
    const os = await start(), box = here(), bill = send(box, { of: 'bill', id: 'b', who: 'Mill' }, NOW) as Letter, own = send(box, { of: 'doc', id: 'own', who: 'Eve' }, NOW) as Letter, deal = send(box, { of: 'doc', id: 'deal', who: 'Eve', sign: true }, NOW) as Letter
    expect(bill.sign).toBeUndefined(); await os.write('ann', [bill, own, deal].map((one) => edit('letter', null, one, 'ann')))
    const sees = (who: string) => os.box.all('letter').filter((one) => mayRead(os.box, who, 'letter', one)).map((one) => one.id).sort(), all = (...some: Letter[]) => some.map((one) => one.id).sort()
    expect(send(box, { of: 'doc', id: 'nothing', who: 'Eve' }, NOW)).toBe('none')
    expect(sees('ann')).toEqual(all(bill, own, deal)); expect(sees('bob')).toEqual(all(deal)); expect(sees('gus')).toEqual([]); expect(sees('pat')).toEqual(all(deal))
    // Who may only read a page may not send it out.
    await expect(os.write('pat', [edit('letter', null, { ...deal, id: 'p', by: 'pat', key: `p${deal.key}` }, 'pat')])).rejects.toThrow(/./)
  })
})
