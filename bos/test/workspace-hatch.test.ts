// Somebody outside sends us files by a link: what the link says when it is shut, what waits until one of us has looked, and where it lands.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import type { Hatch, Held, Row, Table } from '../workspace/src/base/model.ts'
import { answered, isOdd, newHatch, waiting } from '../workspace/src/hatch/hatch.ts'
import { dayAfter, dayIn } from '../workspace/src/calendar/times.ts'
import { AT, came, edit, open, shutAll, type Browser, type Os } from './workspace-ways-kit.ts'

beforeEach(() => { setLocale('en') })
afterEach(shutAll)
const TABLE = { id: 'people', name: 'Customers', icon: 'users', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }], views: [], by: 'ann', at: 1 } as unknown as Table, ROW = { id: 'mia', table: 'people', values: { name: 'Mia' }, order: 1, by: 'ann', at: 1 } as unknown as Row
const PDF = '%PDF-1.4 signed'
async function shop(part: Partial<Hatch> = {}) {
  const os = await open(), ann = await came(os, 'ann'), today = dayIn(Date.now(), os.box.one('house', 'house')!.zone), hatch = { ...newHatch('in', { of: 'row', id: 'mia' }, 'Mia', dayAfter(today, 7), 'The signed contract', 'ann', 1), ...part }
  expect((await ann.put(edit('table', null, TABLE), edit('row', null, ROW))).status).toBe(200); expect((await ann.put(edit('hatch', null, hatch))).why).toBeUndefined()
  return { os, ann, hatch, today }
}
const see = (os: Os, path: string) => os.fetch(new Request(`${AT}/o/${path}`), '198.51.100.9')
function send(os: Os, key: string, files: [name: string, words: string, type?: string][], from = '198.51.100.9') { const form = new FormData(); for (const [name, words, type = 'application/pdf'] of files) form.append('files', new File([words], name, { type })); return os.fetch(new Request(`${AT}/o/${key}/send`, { method: 'POST', body: form, headers: { origin: AT } }), from) }
const now = (os: Os) => os.box.one('hatch', 'in')!
const all = async (one: Browser) => (await one.say<{ held: Held }>('GET', '/api/all')).held
const say = (os: Os, one: Browser, who: string, yes: boolean) => { const was = now(os), { came: has, kept } = answered(was, was.came![0]!.id, yes, who, Date.now()); return one.put(edit('hatch', was, { ...was, came: has }), ...(kept ? [edit('file', null, kept)] : [])) }

describe('a link for files', () => {
  it('says the same when it never was, has run out, or was taken back', async () => {
    const { os, ann, hatch } = await shop(), never = 'A'.repeat(24), bare = async (path: string) => { const got = await see(os, path), page = await got.text(); return [got.status, page.replaceAll(path, '')] }
    const told = await bare(never); expect(told[0]).toBe(404); expect((await see(os, hatch.key)).status).toBe(200)
    expect((await ann.put(edit('hatch', now(os), { ...now(os), off: 5 }))).status).toBe(200); expect(await bare(hatch.key)).toEqual(told)
    const sent = await send(os, hatch.key, [['a.pdf', PDF]]), same = await send(os, never, [['a.pdf', PDF]]); expect([sent.status, await sent.text()]).toEqual([same.status, await same.text()])
    os.box.patch('hatch', 'in', { until: '2020-01-01' }); await os.box.settled(); expect(await bare(hatch.key)).toEqual(told)
    // Taken back is for good: a new link is a new address.
    expect((await ann.put(edit('hatch', now(os), { ...now(os), off: undefined }))).status).toBe(403)
  })
  it('shows whom it is for and what is wanted, and nothing else of the house', async () => {
    const { os, hatch } = await shop(), page = await (await see(os, hatch.key)).text()
    expect(page).toContain('Send files to Hearth and Loam'); expect(page).toContain('The signed contract'); expect(page).toContain('For Mia'); expect(page).not.toMatch(/ann@|Customers/)
  })
  it('keeps what comes, tells whoever asked for it once, and opens it for nobody', async () => {
    const { os, ann, hatch } = await shop()
    const got = await send(os, hatch.key, [['contract.pdf', PDF], [['..', '..', 'site.pdf'].join('/'), '<html>hello</html>']]); expect(got.status).toBe(303)
    await send(os, hatch.key, [['more.pdf', PDF]])
    const files = now(os).came!; expect(files.map((one) => [one.name, one.odd])).toEqual([['contract.pdf', undefined], ['.. .. site.pdf', true], ['more.pdf', undefined]]); expect(waiting(now(os))).toHaveLength(3)
    const held = await all(ann); expect(held.file ?? []).toEqual([]); expect(held.notice!.filter((one) => one.on?.of === 'hatch').map((one) => one.words)).toEqual(['Mia sent 3 files. Have a look before anybody opens them.'])
    expect(await os.keep.file(files[0]!.id)).toBeTruthy(); expect((await ann.ask('GET', `/api/files/${files[0]!.id}`)).status).toBe(404)
    // The page never lists what came before: the address may have gone on to somebody else.
    expect(await (await see(os, hatch.key)).text()).not.toContain('contract.pdf')
  })
  it('puts a file with its customer once one of us has taken it in, and only so', async () => {
    const { os, ann, hatch } = await shop(), bob = await came(os, 'bob'); await send(os, hatch.key, [['contract.pdf', PDF]])
    const id = now(os).came![0]!.id, { kept } = answered(now(os), id, true, 'bob', 1)
    expect((await bob.put(edit('file', null, kept!))).status, 'without the yes').toBe(403)
    expect((await say(os, bob, 'ann', true)).status, 'in the name of another').toBe(403)
    expect((await say(os, bob, 'bob', true)).status).toBe(200)
    expect((await all(ann)).file!.map((one) => [one.name, one.of])).toEqual([['contract.pdf', 'row/mia']])
    const open_ = await ann.ask('GET', `/api/files/${id}`); expect(await open_.text()).toBe(PDF)
    expect((await say(os, ann, 'ann', false)).status, 'said is said').toBe(403)
  })
  it('deletes what was turned down, bytes and all', async () => {
    const { os, ann, hatch } = await shop(); await send(os, hatch.key, [['odd.pdf', PDF]]); const { id } = now(os).came![0]!
    expect((await say(os, ann, 'ann', false)).status).toBe(200); expect((await ann.say('POST', '/api/jobs/thrown')).status).toBe(200)
    expect(await os.keep.file(id)).toBeNull()
  })
  it('is not written by whoever is a guest or an agent, nor with files nobody sent', async () => {
    const { os, ann } = await shop(), gus = await came(os, 'gus'), one = newHatch('two', { of: 'row', id: 'mia' }, 'Mia', '2099-01-01', '', 'gus', 1)
    expect((await gus.put(edit('hatch', null, one))).status).toBe(403)
    expect((await ann.put(edit('hatch', now(os), { ...now(os), came: [{ id: 'x', name: 'x', size: 1, type: 'text/plain', at: 1 }] }))).status).toBe(403)
  })
  it('refuses programs, pages and what is too much', async () => {
    const { os, hatch } = await shop()
    expect((await send(os, hatch.key, [['run.exe', 'MZ..', 'application/x-msdownload']])).status).toBe(415)
    expect((await send(os, hatch.key, [])).status).toBe(422); expect(now(os).came).toBeUndefined()
  })
  it('knows a file that is not what its name says', () => {
    const of = (words: string) => new TextEncoder().encode(words)
    expect([isOdd('application/pdf', of(PDF)), isOdd('application/pdf', of('MZ')), isOdd('image/png', of(PDF)), isOdd('text/plain', of('hello')), isOdd('text/plain', of('<script>'))]).toEqual([false, true, true, false, true])
  })
})
