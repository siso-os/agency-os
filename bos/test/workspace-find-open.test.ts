// The search by what it shows (bos/workspace/src/find.tsx, find-open.ts): what it opens on, what stands first for some words, and that its last row asks.
// @vitest-environment jsdom
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { noteBeen } from '../workspace/src/find-been.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { fold } from '../workspace/src/base/words.ts'
import { awaySaid, backTo, startsHere, whoFirst } from '../workspace/src/find-open.ts'
import Find from '../workspace/src/find.tsx'
import { isMoney } from '../workspace/src/home/api.ts'
import { EveryModule, ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { askAll, type Need } from '../workspace/src/needs.ts'
import { present } from '../workspace/src/own/block.ts'
import { OWN } from '../workspace/src/own/find.ts'
import { sample } from '../workspace/src/sample.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
class Watch { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(() => {
  vi.stubGlobal('ResizeObserver', Watch); vi.stubGlobal('IntersectionObserver', Watch)
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [] })
})
beforeEach(() => { localStorage.clear(); location.hash = '#/home' })
let cleanup = async () => {}
afterEach(async () => { await cleanup(); cleanup = async () => {} })

const every = modulesFor('en')
const shown = (box: Box) => present(every, box.one('house', 'house')!, OWN)
/** Opens the search over a business. `words` stand in the field from the start. */
async function open(box: Box, words = '', more: Partial<Parameters<typeof Find>[0]> = {}) {
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at), modules = shown(box)
  cleanup = async () => { await act(async () => root.unmount()); at.remove() }
  await act(async () => { root.render(h(BoxContext, { value: box }, h(EveryModule, { value: every }, h(ModulesContext, { value: modules }, h(ToastProvider, null, h(Find, { modules, start: words, onClose: () => {}, ...more }))))) as never) })
  const rows = () => [...at.querySelectorAll('[role="option"]')].map((one) => ({ name: one.querySelector('strong')?.textContent ?? '', line: one.querySelector('small')?.textContent ?? '', group: one.closest('[role="group"]')?.getAttribute('aria-label') ?? '', el: one as HTMLButtonElement }))
  return { at, rows, names: () => rows().map((one) => one.name), groups: () => [...new Set(rows().map((one) => one.group))] }
}

const said = (box: Box) => shown(box)
describe('what it opens on', () => {
  it('what needs this person first, with its answers on the lit row, then people and what to start', async () => {
    const see = await open(new Box(memorySource(), sample())), rows = see.rows()
    expect(rows[0]!.group).toBe('Needs you'); expect(rows.filter((one) => one.group === 'Needs you').length).toBeLessThanOrEqual(3)
    expect(see.groups()).toEqual(['Needs you', 'Places', 'People']); expect(rows[0]!.el.getAttribute('aria-selected')).toBe('true')
    expect(rows.filter((one) => one.group === 'People').length).toBeLessThanOrEqual(5)
    expect(see.at.textContent).not.toContain('Settings')
    // Whatever stands lit has something to press: its own yes and no, or Open where it has to be read first.
    expect(see.at.querySelectorAll(`[role="group"][aria-label="${rows[0]!.name}"] button`).length).toBeGreaterThan(0)
  })
  it('after a yes the foot says what was done, not the word of the button', async () => {
    const see = await open(new Box(memorySource(), sample())), field = see.at.querySelector('[role="combobox"]')!, lit = () => see.at.querySelector('[role="option"][aria-selected="true"] strong')!.textContent!
    // The first row here can only be opened: down to the first that is answered.
    for (let n = 0; n < 3 && !see.at.querySelector('[data-yes]'); n++) await act(async () => { field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })) })
    const row = lit(); await act(async () => { see.at.querySelector<HTMLButtonElement>('[data-yes]')!.click(); await new Promise((ok) => setTimeout(ok, 700)) })
    expect(see.at.querySelector('.ws-find-done')?.textContent).toMatch(/^Approved · /); expect(see.at.querySelector('.ws-find-done')?.textContent).toContain(row)
  })
  it('money is never agreed to in the list: a bill, a sum, a budget or an open question is opened first; hours and days off are answered here', () => {
    const box = new Box(memorySource(), sample()), one = { id: 'x', of: 'time', title: 'Days off', line: '4 – 5 Jan · Family' }
    for (const plain of [one, { ...one, title: 'A week of work', line: '21 – 27 Dec · 41:03', worth: Infinity }, { ...one, of: 'rota', line: 'Thu 7 Jan, 10:00 – 18:00' }]) expect(isMoney(box, plain as unknown as Need)).toBe(false)
    for (const paid of [{ ...one, of: 'yes', worth: 1_950_000 }, { ...one, of: 'agents', worth: Infinity }, { ...one, of: 'money', line: '$32,679.70' }, { ...one, of: 'money', whole: [['bill', {}]] as never }]) expect(isMoney(box, paid as unknown as Need)).toBe(true)
    const waits = askAll(box, every).yours.filter((each) => isMoney(box, each)).map((each) => each.id); expect(waits).toEqual(expect.arrayContaining(['y-fjord', 'y-lantern', 'y-app'])); expect(waits).not.toContain('off5')
  })
  it('of a colleague who is not here it says when they are back, and never what they do', () => {
    setLocale('en')
    const box = new Box(memorySource(), sample()), now = Date.UTC(2026, 2, 4, 12), t = { away: 'Away', awayTo: 'Away until {d}', backAt: 'Back at {d}', backOn: 'Back {d}', asleep: 'Asleep', over: 'Done for today' }
    const one = { id: 'new', name: 'New', role: 'Till', team: '', email: '', access: 'member' as const, zone: 'UTC' }
    expect(awaySaid(box, one, now, t)).toBe('Away'); expect(awaySaid(box, { ...one, presence: 'off' }, now, t)).toBe('Done for today')
    expect(awaySaid(box, { ...one, away: { until: '2026-03-06', cover: '' } }, now, t)).toBe('Away until 6 Mar')
    expect(awaySaid(box, { ...one, work: { days: [1, 2, 3], from: '08:00', until: '11:00' } }, now, t)).toMatch(/^Back (?!at)/); expect(awaySaid(box, { ...one, zone: 'Asia/Tokyo' }, Date.UTC(2026, 2, 4, 15), t)).toBe('Asleep')
  })
  it('where they were last, under the name it has today, and never what they may not open', () => {
    const box = new Box(memorySource(), sample()), me = box.one('person', box.me), order = (box.all('order') as { id: string }[])[0]!
    noteBeen(box, ['orders', order.id], 1); noteBeen(box, ['money'], 2); noteBeen(box, ['docs'], 3)
    const all = backTo(box, said(box), me, '#/home'); expect(all.map((one) => one.of)).toEqual(['docs', 'money', 'orders']); expect(all[2]!.title).not.toBe('')
    expect(backTo(box, said(box).filter((one) => one.id !== 'money'), me, '#/home').map((one) => one.of)).toEqual(['docs', 'orders'])
    expect(backTo(box, said(box), me, '#/docs').map((one) => one.of)).toEqual(['money', 'orders'])
  })
  it('an order in a state nobody here knows is found under its own word, and the search goes on', async () => {
    const box = new Box(memorySource(), sample()), one = box.all('order')[0]!; box.put('order', { ...one, id: 'odd', number: 'Z-1', who: 'Zelda Quill', state: 'posted' } as never)
    const see = await open(box, 'Zelda Quill'); expect(see.at.textContent).toContain('Zelda Quill'); expect(see.at.textContent).toContain('posted')
  })
  it('no example keeps an order in a state the app has no words for', async () => {
    for (const start of [sample(), await agency(), await shop()]) for (const one of new Box(memorySource(), start).all('order')) expect(['draft', 'confirmed', 'ready', 'over', 'cancelled'], one.id).toContain(one.state)
  })
  it('faces: who is here now stands first; nobody for one person alone', () => {
    const box = new Box(memorySource(), sample()), some = box.all('person').filter((one) => one.id !== box.me && !one.agent && !one.left).at(-1)!
    expect(whoFirst(box, [some.id])[0]!.id).toBe(some.id); expect(whoFirst(box, []).some((one) => one.agent || one.id === box.me)).toBe(false)
    const alone = new Box(memorySource(), sample()); for (const one of alone.all('person')) if (one.id !== alone.me && !one.agent) alone.patch('person', one.id, { left: 1 } as never)
    expect(whoFirst(alone, [])).toEqual([])
  })
  it('three starts, of three kinds of work, the places opened most first', () => {
    const box = new Box(memorySource(), sample()), starts = startsHere(box, said(box), ['money', 'orders'])
    expect(starts).toHaveLength(3); expect(starts.slice(0, 2).map((one) => one.label)).toEqual(['New invoice', 'New order'])
  })
  it('a business with nothing in it yet: its places as pictures, and what to start', async () => {
    const see = await open(new Box(memorySource(), { person: sample().person!.slice(0, 1), house: sample().house! } as never)); expect(see.groups()).not.toContain('People'); expect(see.groups()).toContain('Places')
  })
})

describe('for some words', () => {
  for (const [name, start] of [['the sample company', sample], ['the agency', agency]] as const) it(`order, in ${name}: the place, a new one, then the newest of them with sum and state`, async () => {
    const see = await open(new Box(memorySource(), start()), 'order'), rows = see.rows()
    expect(rows.slice(0, 2).map((one) => one.name)).toEqual(['Orders', 'New order'])
    const three = rows.slice(2).filter((one) => one.group === 'Orders').slice(0, 3); expect(three).toHaveLength(3); for (const one of three) expect(one.line).toMatch(/\d.* · \p{L}/u)
    expect(rows.findIndex((one) => one.group === 'Orders')).toBeLessThan(4)
  })
  const titles = (box: Box) => box.all('bill').map((one) => [one.who, one.number].filter(Boolean).join(' · '))
  it('invoice, in both languages and without accents: a new one, then the newest of them, though no place is called that', async () => {
    for (const [lang, words, starts] of [['en', 'invoice', 'New invoice'], ['vi', 'hoa don', 'Hoá đơn mới'], ['vi', 'hoá đơn', 'Hoá đơn mới']] as const) {
      const box = new Box(memorySource(), sample()); setLocale(lang); box.patch('house', 'house', { lang } as never)
      try {
        const rows = (await open(box, words, { modules: present(modulesFor(lang), box.one('house', 'house')!, OWN) })).rows(), at = rows.findIndex((one) => one.name === starts), sent = box.all('bill').filter((one) => one.way === 'in').map((one) => [one.who, one.number].filter(Boolean).join(' · ')), first = rows.findIndex((one) => titles(box).includes(one.name)), bills = rows.slice(first, first + 3); expect(at, words).toBeGreaterThanOrEqual(0); expect(at, words).toBeLessThan(3)
        // Before them only what is itself called that (an invoice that repeats, say), and they are seen without scrolling.
        const before = rows.slice(at + 1, first).map((one) => one.name); expect(first, words).toBeGreaterThan(at); expect(before.filter((name) => !fold(name).includes(fold(words))), words).toEqual([]); expect(first, words).toBeLessThan(6); expect(bills.filter((one) => !sent.includes(one.name)).map((one) => one.name), words).toEqual([]); expect(new Set(bills.map((one) => one.group)).size, words).toBe(1)
      } finally { setLocale('en') }
      await cleanup(); cleanup = async () => {}
    }
  })
  it('"new" is what many places start, so it brings the newest of none', async () => {
    const rows = (await open(new Box(memorySource(), sample()), 'new')).rows(), box = new Box(memorySource(), sample())
    expect(rows.some((one) => titles(box).includes(one.name))).toBe(false)
  })
  it('no line of a row is an address or the name of a file', async () => {
    const box = new Box(memorySource(), sample())
    for (const words of ['order', 'tea', 'coffee', 'shop']) { const see = await open(box, words); for (const one of see.rows()) expect(one.line).not.toMatch(/https?:\/\/|\.(webp|png|jpe?g|pdf)\b/i); await cleanup(); cleanup = async () => {} }
  })
  it('a row of a table shows the words it was found by', async () => {
    for (const words of ['order', 'tea', 'paper']) { const see = await open(new Box(memorySource(), sample()), words); for (const one of see.rows().filter((each) => each.group === 'Tables')) expect(`${one.name} ${one.line}`.toLowerCase()).toContain(words); await cleanup(); cleanup = async () => {} }
  })
  it('three letters do not find the middle of a word', async () => { const see = await open(new Box(memorySource(), sample()), 'ngu'); expect(see.names()[0]).toMatch(/^Ngu/); expect(see.rows().some((one) => /extinguish/.test(one.line))).toBe(false) })
  it('a number is that number, and a letter wrong is forgiven only where nothing is called that', async () => {
    const first = await open(new Box(memorySource(), sample()), '1033'), orders = first.rows().filter((one) => one.group === 'Orders').map((one) => one.name); expect(orders).toEqual([expect.stringContaining('1033')]); await cleanup()
    const hana = await open(new Box(memorySource(), sample()), 'Hana'); expect(hana.rows()[0]!.name).toMatch(/^Hana/); expect(hana.rows().filter((one) => one.group === 'Tables' && /Banana|Handbook/.test(one.name))).toEqual([]); await cleanup()
    const wrong = await open(new Box(memorySource(), sample()), 'ordrs'); expect(wrong.names()[0]).toBe('Orders')
  })
  it('a question finds what it is about', async () => { const see = await open(new Box(memorySource(), sample()), 'how do we take time off'); expect(see.rows().length).toBeGreaterThan(1) })
  it('a group of one has no heading, its name stands at the end of the row; but never under the heading of another', async () => {
    const see = await open(new Box(memorySource(), sample()), 'ngu'), heads = [...see.at.querySelectorAll('[class*=groupHeading]')].map((one) => one.textContent), rows = see.rows()
    let headed = false; for (const group of see.groups().filter(Boolean)) { headed ||= rows.filter((one) => one.group === group).length > 1; expect(heads.includes(group), group).toBe(headed) }
  })
  it('ends in Ask, which is handed the words', async () => {
    const run = vi.fn(), onClose = vi.fn(), see = await open(new Box(memorySource(), sample()), 'when is Hana away', { beside: [{ id: 'helper', label: 'Ask', icon: null, run }], onClose }), last = see.rows().at(-1)!
    expect(last.name).toBe('Ask “when is Hana away”'); await act(async () => { last.el.click() }); expect(run).toHaveBeenCalledExactlyOnceWith('when is Hana away'); expect(onClose).toHaveBeenCalled()
  })
})

describe('commands on results', () => {
  const key = async (at: HTMLElement, key: string, flags: KeyboardEventInit = {}) => act(async () => {
    at.querySelector('[role=combobox]')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...flags }))
  })
  const task = 'Van for the big table'
  const setup = () => { const held = sample(); return new Box(memorySource(held), held) }
  const wait = async () => act(async () => { await new Promise(done => setTimeout(done, 250)) })
  it('keeps local matches during a failed lookup, retries, and leaves a late better result below the selection', async () => {
    const box = setup()
    box.source.find = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([{ id: 'late', kind: 'person', title: 'Van', href: '#/people/late', group: 'People' }])
    const see = await open(box, 'Van')
    const before = see.names()
    await wait()
    expect(see.names()).toEqual(before)
    const retry = [...see.at.querySelectorAll('button')].find(one => one.textContent === 'Try again')!
    await act(async () => retry.click())
    await wait()
    expect(see.names()).toContain('Van')
    expect(see.names().slice(0, before.length)).toEqual(before)
    expect(see.at.textContent).not.toContain('Try again')
  })
  it('offers one retry after failure and a clear action only after a confirmed miss', async () => {
    const box = setup()
    box.source.find = vi.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce([])
    const see = await open(box, 'zzqqvvxx')
    const end = () => see.at.querySelector('[data-place="search"]')
    expect(end()).toBeNull()
    await wait()
    expect(end()?.getAttribute('data-state')).toBe('error')
    expect(end()?.closest('[role=listbox]')).toBeNull()
    expect(see.at.textContent).not.toContain('Nothing here')
    expect([...see.at.querySelectorAll('button')].filter(b => b.textContent === 'Try again')).toHaveLength(1)
    await act(async () => end()!.querySelector('button')!.click())
    expect(end()).toBeNull()
    await wait()
    expect(end()?.getAttribute('data-state')).toBe('miss')
    await act(async () => end()!.querySelector('button')!.click())
    expect(see.at.querySelector('input')!.value).toBe('')
    expect(end()).toBeNull()
  })
  it('does not report an empty list until a successful search, or reuse an old prefix', async () => {
    const box = setup()
    box.source.find = vi.fn().mockResolvedValueOnce([{ id: 'late', kind: 'person', title: 'zzqqvv', href: '#/people/late', group: 'People' }]).mockResolvedValueOnce([])
    const see = await open(box, 'zzqqvv')
    expect(see.at.textContent).not.toContain('Nothing here')
    await wait()
    expect(see.names()).toEqual(['zzqqvv'])
    const input = see.at.querySelector('input')!
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'zzqqvvxx'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(see.names()).toEqual([])
    await wait()
    expect(see.at.textContent).toContain('Nothing here')
  })
  it('ignores IME and repeated keys, takes exactly once, and refuses to undo over somebody else', async () => {
    const box = setup(), see = await open(box, task), owner = () => box.one('row', 't9')!.values.who
    await key(see.at, 'Enter', { ctrlKey: true, repeat: true })
    await key(see.at, 'Enter', { ctrlKey: true, isComposing: true })
    expect(owner()).toEqual([])
    await key(see.at, 'Enter', { metaKey: true })
    await act(async () => { await box.settled() })
    expect(see.at.textContent).toContain('Assigned to you')
    expect(owner()).toBe(box.me)
    expect(see.at.querySelector('input')!.value).toBe(task)
    await act(async () => { box.patch('row', 't9', { values: { ...box.one('row', 't9')!.values, who: 'leo' } }); await box.settled() })
    await act(async () => see.at.querySelector<HTMLButtonElement>('.ws-find-done button')!.click())
    expect(owner()).toBe('leo')
    expect(see.at.textContent).toContain('Task changed')
  })
  it('restores the task and the reason for a refused save, and leaves the query intact', async () => {
    const box = setup()
    box.source.write = async () => { throw Error('Assignment denied') }
    const see = await open(box, task)
    await key(see.at, 'Enter', { ctrlKey: true })
    expect(box.one('row', 't9')!.values.who).toEqual([])
    expect(see.at.textContent).toContain('Assignment denied')
    expect(see.at.querySelector('[data-yes]')?.textContent).toBe('Assign to me')
    expect(see.at.querySelector('input')!.value).toBe(task)
  })
  it('keeps a menu bound to the task as read, even when somebody else claims it', async () => {
    const box = setup(), see = await open(box, task)
    await key(see.at, 'k', { metaKey: true })
    const menu = () => see.at.querySelector('.ws-find-picker')!
    expect(menu().textContent).toContain('Change status')
    expect(menu().textContent).toContain('Due date')
    expect(menu().textContent).toContain('Copy link')
    // What it is now stands beside what can be changed.
    const table = box.one('table', box.one('row', 't9')!.table)!, state = table.fields.find((one) => one.type === 'choice' && one.options?.some((each) => each.tone === 'ok'))!
    expect(menu().textContent).toContain(`Change status${state.options!.find((one) => one.id === box.one('row', 't9')!.values[state.id])!.label}`)
    await act(async () => { box.patch('row', 't9', { values: { ...box.one('row', 't9')!.values, who: 'leo' } }); await box.settled() })
    await key(see.at, 'Enter')
    expect(box.one('row', 't9')!.values.who).toBe('leo')
    expect(see.at.textContent).toContain('Task changed')
  })
  it('offers no write offline, in history, on oneself, or on a departed colleague', async () => {
    const box = setup(), see = await open(box, task)
    await act(async () => { window.dispatchEvent(new Event('offline')) })
    expect(see.at.querySelector<HTMLButtonElement>('[data-yes]')?.disabled).toBe(true)
    await key(see.at, 'Enter', { ctrlKey: true })
    expect(box.one('row', 't9')!.values.who).toEqual([])
    const { personActions } = await import('../workspace/src/people/find.ts')
    const chat = (id: string) => personActions(box, box.one('person', id)!, 'en').some(one => one.primary)
    expect(chat(box.me)).toBe(false)
    expect(chat('leo')).toBe(true)
    await act(async () => { box.patch('person', 'leo', { left: Date.now() }); await box.settled() })
    expect(chat('leo')).toBe(false)
    box.still = () => {}
    await act(async () => { window.dispatchEvent(new Event('online')) })
    expect(see.at.querySelector('[data-yes]')).toBeNull()
  })
})

describe('the task owner supplies only available edits', () => {
  it('respects read-only columns and a switched-off Chat', async () => {
    const held = sample()
    const actor = held.person!.find(one => one.id === held.house![0]!.me)!
    actor.access = 'member'
    actor.roles = ['reader']
    held.role = [{ id: 'reader', name: 'Reader', icon: '', order: 0, opens: ['people', 'tables'], parts: {}, by: actor.id, at: 1,
      tables: { tasks: { sees: 'all', change: true, columns: { who: 'read', due: 'read' } } } }]
    const box = new Box(memorySource(held), held)
    const { taskActions } = await import('../workspace/src/mine/find.ts')
    const { personActions } = await import('../workspace/src/people/find.ts')
    expect(taskActions(box, box.one('row', 't9')!, box.one('table', 'tasks')!, 'en').map(one => one.id)).toEqual(['status', 'copy'])
    expect(personActions(box, box.one('person', 'leo')!, 'en').map(one => one.id)).toEqual(['copy'])
  })
  it('round-trips status, due date and a different assignee, preserving an unrelated edit', async () => {
    const held = sample(), box = new Box(memorySource(held), held)
    const { taskActions } = await import('../workspace/src/mine/find.ts')
    const row = () => box.one('row', 't9')!
    const commands = () => taskActions(box, row(), box.one('table', 'tasks')!, 'vi')
    expect(commands()[0]?.label).toBe('Nhận việc')
    for (const [action, field, value] of [['status', 'state', 'doing'], ['assign', 'who', 'leo'], ['due', 'due', '2031-05-14']] as const) {
      const was = row().values[field], command = commands().find(one => one.id === action)!
      const choice = command.choices ? command.choices().find(one => one.id === value)! : command
      const result = await choice.run!(value)
      expect(row().values[field]).toBe(value)
      box.patch('row', row().id, { values: { ...row().values, hours: 5 } })
      await box.settled()
      await result.undo!()
      expect(row().values[field]).toEqual(was)
      expect(row().values.hours).toBe(5)
    }
  })
})
