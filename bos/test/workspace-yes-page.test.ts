// @vitest-environment jsdom
// What needs a yes, as a person meets it: the edit goes back, what waits is on the page of whoever may answer, and the answer comes back to
// whoever asked. A workspace that lives in a browser does here what the server does.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider } from '@siso-blocks/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { asksFor } from '../workspace/src/asks.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { hrefOf } from '../workspace/src/base/links.ts'
import type { Deed, Gate, Held, Row, Source } from '../workspace/src/base/model.ts'
import { agree, letGo, refuse } from '../workspace/src/hands/answer.ts'
import { deedSays } from '../workspace/src/hands/told.ts'
import { sample } from '../workspace/src/sample.ts'
import { heldOn, turnSays } from '../workspace/src/yes/held.ts'
import { addGate, readyGates } from '../workspace/src/yes/ready.ts'
import { canBeTwo, gateSays } from '../workspace/src/yes/say.ts'
import Yes from '../workspace/src/yes/yes.tsx'

const glass = vi.hoisted(() => ({ wide: false }))
vi.mock('../workspace/src/yes/wide.ts', () => ({ useWide: () => glass.wide }))
beforeEach(() => setLocale('en'))
const held = (): Held => { const { steps: _steps, ...all } = sample(); return all }
/** The same workspace, open at one person after another. */
async function at(source: Source, who: string) { const box = await Box.open(source, () => { throw new Error('it is there') }); box.me = who; source.follow!((changes) => box.hear(changes)); return box }
const budget = (box: Box, id: string, sum: number) => { const row = box.one('row', id)!; box.patch('row', id, { values: { ...row.values, budget: sum }, at: Date.now(), by: box.me }) }
const as = (who: string) => { const all = held(); return new Box(memorySource(), { ...all, house: all.house!.map((one) => ({ ...one, me: who })) }) }
const drawn = (box: Box, ...path: string[]) => { const into = document.createElement('div'), root = createRoot(into); act(() => root.render(createElement(ToastProvider, null, createElement(BoxContext, { value: box }, createElement(Yes, { path }))))); const said = into.innerHTML; act(() => root.unmount()); return said }

describe('a cost that jumped', () => {
  it('shows whoever has to agree what it cost and what it would cost', () => {
    const box = as('me'), table = box.all('table').find((one) => one.stock?.cost && box.all('row').some((row) => row.table === one.id && Number(row.values[one.stock!.cost!]) > 0))!, field = table.stock!.cost!
    const row = box.all('row').find((one) => one.table === table.id && Number(one.values[field]) > 0)!, was = Number(row.values[field]), by = box.all('person').find((one) => one.id !== 'me' && !one.agent)!.id
    box.put('deed', { id: 'dear', state: 'asks', by, at: 1, tool: 'step', told: '', gates: ['cost'], needs: 1, changes: [{ id: 'c', of: 'row', item: row.id, was: row, now: { ...row, values: { ...row.values, [field]: was * 2 } }, by, at: 1 }] } as unknown as Deed)
    expect(drawn(box, 'dear')).toMatch(/ → [^<]*\(\+100%\)/)
  })
})

describe('an edit that needs a yes, in a workspace of the browser', () => {
  it('goes back out of the page, stands at whoever may answer, and is made by their yes; whoever asked is told', async () => {
    const source = memorySource(held()), linh = await at(source, 'linh')
    budget(linh, 'site', 21000); expect(linh.one('row', 'site')!.values.budget).toBe(21000)
    const saving = await linh.settled(); expect(saving).toMatchObject({ state: 'refused', why: 'This waits for a yes from Ines.' })
    expect(linh.one('row', 'site')!.values.budget).toBe(18000); const deed = linh.one('deed', (saving as { deed: string }).deed)!
    expect(heldOn(linh.all('deed'), 'row', 'site')).toEqual([deed]); expect(turnSays(linh, deed)).toBe('Budget: $18,000 → $21,000')
    const ines = await at(source, 'ines'), ask = asksFor('en').yes(ines).find((one) => one.id === deed.id)
    expect(ask).toMatchObject({ by: 'linh', title: 'Change New website', line: 'Budget: $18,000 → $21,000', href: `#/yes/${deed.id}` }); expect(asksFor('en').agents(ines).some((one) => one.id === deed.id)).toBe(false)
    expect(agree(ines, ines.one('deed', deed.id)!, 'Go on.')).toBe('done'); expect(await ines.settled()).toEqual({ state: 'saved' })
    const again = await at(source, 'linh'); expect(again.one('row', 'site')!.values.budget).toBe(21000)
    const told = again.all('notice').find((one) => one.to === 'linh' && one.on?.of === 'deed')!; expect(told.words).toBe('said yes: Change New website. “Go on.”'); expect(hrefOf(again, told.on)).toBe(`#/yes/${deed.id}`)
  })
  it('tells them of a no with its reason, and lets them take it back themselves', async () => {
    const source = memorySource(held()), linh = await at(source, 'linh'); budget(linh, 'site', 90000); await linh.settled(); budget(linh, 'spring', 7000); await linh.settled()
    const mine = linh.all('deed').filter((one) => one.by === 'linh' && one.state === 'asks'), ines = await at(source, 'ines'); expect(mine).toHaveLength(2)
    refuse(ines, ines.one('deed', mine[0]!.id)!, 'Too much'); await ines.settled(); const again = await at(source, 'linh'); expect(again.all('notice').some((one) => one.to === 'linh' && one.words.endsWith('“Too much”'))).toBe(true)
    letGo(again, again.one('deed', mine[1]!.id)!); expect(await again.settled()).toEqual({ state: 'saved' }); expect(asksFor('en').yes(await at(source, 'ines')).some((one) => mine.some((deed) => deed.id === one.id))).toBe(false)
  })
  it('lets an owner go on alone, and holds even an owner where two have to agree', async () => {
    const source = memorySource(held()), ines = await at(source, 'ines'); budget(ines, 'site', 20000); expect(await ines.settled()).toEqual({ state: 'saved' })
    ines.patch('bill', 'b2', { state: 'void' }); expect(await ines.settled()).toMatchObject({ state: 'refused', why: 'This waits for a yes from Tom.' }); expect(ines.one('bill', 'b2')!.state).toBe('sent')
  })
})

describe('the sentences', () => {
  const gate = (part: Partial<Gate>): Gate => ({ id: 'g', on: 'row', table: 'projects', does: 'change', fields: ['budget'], who: 'owner', by: 'ines', at: 1, ...part })
  it('read as one says them, in both languages', () => {
    const box = new Box(memorySource(), held()), en = (part: Partial<Gate>) => gateSays(box, gate(part), 'en')
    expect(en({})).toBe('Changing Budget in Projects needs a yes from an owner'); expect(en({ fields: undefined, who: 'above' })).toBe('Changing anything in Projects needs a yes from whoever they answer to')
    expect(en({ on: 'send', over: 500_000, who: ['tom', 'priya'] })).toBe('Sending an invoice over $5,000 needs a yes from Tom or Priya'); expect(en({ on: 'cancel', who: ['tom'], two: true })).toBe('Cancelling an invoice that went out needs two yeses from Tom and an owner')
    expect(gateSays(box, gate({ does: 'gone' }), 'vi')).toBe('Bỏ dòng khỏi Projects cần chủ duyệt')
  })
  it('are offered while they are not there, and two are asked for only where two may say it', () => {
    const box = new Box(memorySource(), { ...held(), gate: [] }), all = readyGates(box); expect(all.map((one) => (one.on === 'row' ? one.does : one.on))).toEqual(['send', 'cancel', 'refund', 'off', 'change', 'gone', 'rights'])
    box.me = 'ines'; for (const one of all) addGate(box, one); expect(readyGates(box)).toEqual([]); expect(canBeTwo(box, 'owner')).toBe(false); expect(canBeTwo(box, ['tom'])).toBe(true)
  })
  it('can be pressed by an owner and are only read by everybody else', () => {
    expect(drawn(as('ines'), 'rules')).toContain('ws-fill'); const read = drawn(as('linh'), 'rules'); expect(read).not.toContain('ws-fill'); expect(read).toContain('Budget')
  })
  it('show what waits to whoever may answer, and only the way back to whoever asked', () => {
    const page = drawn(as('ines')), box = as('leo'); expect(page.match(/ws-yq-others/g)).toHaveLength(1); expect(page).toContain('$19,500'); expect(box.all('deed').filter((one) => one.needs === 2 && one.state === 'asks').map((one) => drawn(as('ines'), one.id)).join()).toContain('1 of 2 yeses')
    expect(drawn(box)).toContain('Nothing waits for you'); expect(drawn(box)).toContain('Waits for somebody else'); const own = drawn(box, 'y-app'); expect(own).toContain('Take it back'); expect(own).not.toContain('Yes</button>')
    const deed = box.one('deed', 'y-app')!, row = deed.changes[0]!.now as Row; expect(row.values.budget).toBe(19500); expect(deedSays(box, deed, 'vi')).toBe('Sửa Phone app for site visits'); expect(drawn(box, 'y-app')).toContain('Waits for')
  })
})
describe('answering one after the other on a wide page', () => {
  it('goes on to the next one, and never shows another in between', () => {
    glass.wide = true
    const into = document.body.appendChild(document.createElement('div')), root = createRoot(into), box = as('ines'), title = () => into.querySelector('.ws-yq-pane h2')!.textContent
    const show = (path: string[]) => act(() => root.render(createElement(ToastProvider, null, createElement(BoxContext, { value: box }, createElement(Yes, { path })))))
    show([]); const rows = [...into.querySelectorAll<HTMLAnchorElement>('.ws-yq-list a')], names = rows.map((one) => one.querySelector('b')!.textContent)
    // One in the middle that is answered where it stands. The address changes a little later than the page, and until then the old one is asked for.
    const yes = () => [...into.querySelectorAll<HTMLButtonElement>('.ws-yq-pane footer button')].find((one) => /^(Yes$|Approve )/.test(one.textContent!)), n = rows.findIndex((row, at) => { if (!at || names[at + 1] === names[0]) return false; show([row.hash.split('/').at(-1)!]); return !!yes() })
    expect(n).toBeGreaterThan(0); expect(title()).toBe(names[n]); act(() => yes()!.click()); expect(title()).toBe(names[n + 1])
    act(() => root.unmount()); into.remove(); glass.wide = false
  })
})
