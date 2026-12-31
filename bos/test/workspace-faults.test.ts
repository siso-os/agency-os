// @vitest-environment node
// What is told of an error: what kind it was and where, and never a word of what somebody typed, whoever tells it.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Away, newId, type Snag } from '../workspace/src/base/model.ts'
import type { Box } from '../workspace/src/base/box.ts'
import { draftOf } from '../workspace/src/outside/sites.ts'
import { lineUp } from '../workspace/src/server/due.ts'
import { faultOf, isOurs, routeOf } from '../workspace/src/snags/fault.ts'
import { counts, MINUTE, MOST } from '../workspace/src/snags/use-faults.ts'
import { AT, Browser, came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { vi.restoreAllMocks(); await shutAll() })
const TYPED = 'Mia Marsh owes 480', chrome = (message: string, name = 'TypeError') => Object.assign(new Error(message), { name, stack: `${name}: ${message}\n    at de (https://team.hearth.test/assets/tables-Bx1.js?v=${encodeURIComponent(TYPED)}:1:4032)\n    at https://team.hearth.test/assets/os-9.js:2:77` })
/** A form for customers that asks for a name and a file. */
async function newSite(box: Box) {
  box.put('table', { id: 'leads', name: 'Leads', one: 'lead', icon: 'Table2', order: 9, by: 'ann', at: 0, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'plan', name: 'Plan', type: 'file' }], views: [{ id: 'form', name: 'Ask us', kind: 'form', hidden: [] }] } as never)
  const site = box.put('site', { ...draftOf(box, 'form'), table: 'leads', view: 'form', on: true }); await box.settled(); return { key: site.key, field: { words: 'f-name', file: 'f-plan' } }
}

describe('what stays of an error', () => {
  it('is its kind, the first line of ours and the number of the answer', () => {
    expect(faultOf(chrome(TYPED))).toBe('TypeError · tables-Bx1.js:1:4032'); expect(faultOf(Object.assign(new Error('x'), { name: 'TypeError', stack: 'de@https://team.hearth.test/assets/tables-Bx1.js:1:4032\n@https://team.hearth.test/assets/os-9.js:2:77' }))).toBe('TypeError · tables-Bx1.js:1:4032')
    expect(faultOf(Object.assign(chrome(TYPED, 'Error'), { status: 404 }))).toBe('Error 404 · tables-Bx1.js:1:4032'); expect(faultOf(Object.assign(chrome(TYPED, 'Error'), { code: 'ERR_SQLITE_ERROR' }))).toBe('Error ERR_SQLITE_ERROR · tables-Bx1.js:1:4032')
  })
  it('is nothing that was typed, wherever it hides', () => {
    let real: unknown; try { JSON.parse(TYPED) } catch (error) { real = error }
    const all: unknown[] = [real, TYPED, { name: TYPED, message: TYPED, stack: TYPED }, chrome(`${TYPED}\n    at Mia (Marsh.js:4:80)`), chrome(TYPED, TYPED), Object.assign(new Error('x'), { code: TYPED, name: `${TYPED}: x` }), `TypeError: ${TYPED}\n${TYPED}`, [TYPED], { status: TYPED }, null, undefined, 480, `Mia · Marsh.js:4:80 ${TYPED}`]
    for (const one of all) { const said = faultOf(one); expect(said).not.toMatch(/Mia|Marsh|480|owes/); expect(said).toMatch(/^[A-Z]\w+/); expect(faultOf(said)).toBe(said) }
  })
  it('and of the page its place, not what was looked for there', () => {
    expect(routeOf('#/orders/25ylsb4butmz')).toBe('#/orders/25ylsb4butmz'); expect(routeOf('#/settings/sending')).toBe('#/settings/sending')
    for (const [hash, said] of [['#/find/mia-marsh', '#/find'], ['#/tables/mia', '#/tables'], [`#/orders?q=${TYPED}`, '#/orders'], [`#/${TYPED}`, '#/'], ['', '#/'], ['#/door/a-long-link-that-signs-in-1', '#/door'], ['#/orders/25ylsb4butmz/mia', '#/orders/25ylsb4butmz']]) expect(routeOf(hash!)).toBe(said)
  })
})
describe('what is no fault of ours', () => {
  it('is not told: no net, somebody who left, a script of somebody else, a refusal in plain words', () => {
    for (const one of [new Away('No connection'), new TypeError('Failed to fetch'), new Error('Script error.'), new Error('ResizeObserver loop limit exceeded'), new DOMException('x', 'AbortError'), Object.assign(new Error('Only an owner'), { status: 403 }), Object.assign(new Error('x'), { stack: 'Error: x\n    at chrome-extension://abc/x.js:1:1' })]) expect(isOurs(one)).toBe(false)
    expect(isOurs(chrome('x'))).toBe(true); expect(isOurs(Object.assign(new Error('x'), { status: 404 }))).toBe(true)
  })
  it('nor is the same one twice in a minute, or more than fifty from one tab, also when the page loads itself again', () => {
    let at = 0; const kept = new Map<string, string>(), store = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) } }, may = counts(store, () => at); expect([may('a'), may('a'), may('b')]).toEqual([true, false, true]); at = MINUTE; expect(may('a')).toBe(true)
    for (let n = 0; n < 200; n++) { at += MINUTE; counts(store, () => at)(`x${n}`) } expect(counts(store, () => at + MINUTE)('new')).toBe(false); expect(JSON.parse(kept.get('ws-faults')!)).toMatchObject({ n: MOST })
    const shut = counts({ getItem: () => { throw new Error('shut') }, setItem: () => { throw new Error('shut') } }, () => 0); expect([shut('a'), shut('a')]).toEqual([true, false])
  })
})
describe('on the server', () => {
  it('a page that still sends the whole message has it cut there', async () => {
    const os = await open(), bob = await came(os, 'bob'), id = newId(), now: Snag = { id, how: 'broke', by: 'bob', at: 1, state: 'new', words: '', page: '#/tables', error: `TypeError: ${TYPED}\n    at x (https://a.test/assets/t.js:1:2)` }
    expect((await bob.put({ id: newId(), of: 'snag', item: id, was: null, now, by: 'bob', at: 1 })).status).toBe(200); expect(os.box.one('snag', id)!.error).toBe('TypeError · t.js:1:2'); expect(await os.keep.beside((run) => JSON.stringify([...run('SELECT * FROM log')]))).not.toContain('Marsh')
  })
  it('a file of a customer that did not come in is told to them and to whoever works here, and nothing half is kept', async () => {
    const os = await open(), { key, field } = await newSite(os.box), rows = os.box.all('row').length, form = (type: string, name: string) => { const all = new FormData(); all.set('once', newId() + newId()); all.set(field.words, 'Mia Marsh'); all.append(field.file, new Blob(['MZ'], { type }), name); return all }
    const send = (body: FormData) => os.fetch(new Request(`${AT}/o/${key}/send`, { method: 'POST', headers: { origin: AT, 'x-out': '1' }, body })), said = await send(form('application/x-msdownload', 'Mia Marsh.exe')); expect(said.status).toBe(415); expect(((await said.json()) as { why: string }).why).toContain('Nothing was sent yet'); expect(os.box.all('row')).toHaveLength(rows)
    await expect.poll(() => os.box.all('snag')).toHaveLength(1)
    const [snag] = os.box.all('snag'); expect(snag).toMatchObject({ how: 'outside', by: '', title: 'A file from a customer did not come in', page: '/o', error: 'Upload' }); expect(JSON.stringify(snag)).not.toMatch(/Mia|exe/)
    const put: string[] = []; await lineUp(os.box, { rules: async () => ({ on: { telegram: true } }) as never, since: async () => 0, add: async ({ words }) => { put.push(words); return { id: 'x' } } }, {}); expect(put).toEqual(['Something broke'])
    expect((await send(form('image/png', 'cut.png'))).status).toBe(200); expect(os.box.all('row')).toHaveLength(rows + 1)
  })
  it('a page for customers that breaks is told of without what stood in it', async () => {
    const os = await open(), who = new Browser(os); vi.spyOn(console, 'error').mockImplementation(() => {}); const { key } = await newSite(os.box), all = os.box.all.bind(os.box); vi.spyOn(os.box, 'all').mockImplementation(((of: 'site') => { if (of === 'site') throw new TypeError(TYPED); return all(of) }) as never)
    expect((await who.ask('GET', `/o/${key}`)).status).toBe(500); vi.mocked(os.box.all).mockRestore()
    await expect.poll(() => os.box.all('snag')).toHaveLength(1)
    const [snag] = os.box.all('snag'); expect(snag!.error).toMatch(/^TypeError/); expect(JSON.stringify(snag)).not.toContain('Marsh'); expect(JSON.stringify(snag)).not.toContain(key)
  })
})
