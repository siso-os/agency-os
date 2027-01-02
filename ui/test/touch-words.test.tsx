// @vitest-environment jsdom
// Figures that roll and words that change, as far as a page without a screen can say.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { slotsOf, stripOf } from '../src/touch/roll.ts'
import { closeUp } from '../src/touch/arrive.ts'
import { change, isFigure } from '../src/touch/words.ts'
import { Live } from '../src/touch/live.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root, host: HTMLElement, still = false, ends: (() => void)[] = []
beforeEach(() => {
  still = false; ends = []
  Element.prototype.animate = function () { const one = { cancel() {}, onfinish: undefined as undefined | (() => void) }; ends.push(() => one.onfinish?.()); return one as unknown as Animation }
  Element.prototype.getClientRects = () => [new DOMRect(0, 0, 80, 20)] as unknown as DOMRectList
  Element.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 80, 20)
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: still, media: query, addEventListener() {}, removeEventListener() {} }))
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); vi.unstubAllGlobals() })
const rolls = (was: string, now: string) => slotsOf(was, now).filter((one) => one.rolls).map((one) => `${one.was ?? '+'}${one.now}`)
const show = async (...all: string[]) => { await act(async () => { root.render(h('p', null, ...all.map((one, n) => h(Live, { key: n, children: one })))) }) }
const plain = () => [...host.querySelectorAll('[data-live]')].map((one) => [...one.childNodes].filter((node) => node instanceof Text).map((node) => node.textContent).join(''))
/** A page with a title and so many rows under each other. */
const pageOf = (many: number) => { const page = document.body.appendChild(document.createElement('main')); page.innerHTML = `<h1>Orders</h1><ul>${Array.from({ length: many }, (_, n) => `<li>row ${n}</li>`).join('')}</ul>`; page.querySelectorAll('li').forEach((row, n) => { row.getBoundingClientRect = () => new DOMRect(0, 40 + n * 30, 80, 30) }); return page }

test('only the digits that are others roll, units under units, whatever stands before and behind them', () => {
  expect(rolls('$1,204', '$1,250')).toEqual(['05', '40'])
  expect(rolls('$980', '$1,020')).toEqual(['+1', '90', '82'])
  expect(rolls('1.250.000 ₫', '1.310.000 ₫')).toEqual(['23', '51'])
  expect(rolls('−$40.50', '−$41.50')).toEqual(['01'])
  expect(rolls('12%', '9%')).toEqual(['29'])
  expect(rolls('$1,204', '$1,204')).toEqual([])
})
test('figures of two kinds have no places in common: every digit comes in new', () => {
  expect(rolls('$940', '$1.2k')).toEqual(['+1', '+2'])
  expect(rolls('$12', '$12.50')).toEqual(['+1', '+2', '+5', '+0'])
})
test('a digit takes the way the figure takes, and passes only what lies between', () => {
  expect(stripOf('8', '1', true)).toEqual(['8', '9', '0', '1'])
  expect(stripOf('1', '8', false)).toEqual(['8', '9', '0', '1'])
  expect(stripOf('4', '4', true)).toEqual(['4'])
})
test('which words are a figure', () => {
  for (const [a, b] of [['3 to do', '2 to do'], ['$9', '$10'], ['5', '6 %']] as const) expect(isFigure(a, b)).toBe(true)
  for (const [a, b] of [['Sent', 'Paid'], ['Paid on 3 May', 'Sent on 4 June'], ['Draft', '3 left']] as const) expect(isFigure(a, b)).toBe(false)
})
test('nothing moves when it is first there; the words are the new ones from the first moment they changed, and nothing is left behind', async () => {
  await show('$1,204', 'Sent'); expect(host.querySelector('[data-touch-roll], [data-touch-cross]')).toBeNull()
  await show('$1,250', 'Paid')
  expect(plain()).toEqual(['$1,250', 'Paid']); expect(host.querySelectorAll('[data-touch-roll]')).toHaveLength(1); expect(host.querySelectorAll('[data-touch-cross]')).toHaveLength(1)
  for (const one of host.querySelectorAll('[data-touch-roll], [data-touch-cross]')) expect(one.getAttribute('aria-hidden')).toBe('true')
  expect(host.querySelectorAll('[data-inkless] > :is([data-touch-roll], [data-touch-cross])')).toHaveLength(2)
  for (const end of ends) end()
  expect(host.textContent).toBe('$1,250Paid'); expect(host.querySelector('[data-inkless]')).toBeNull()
})
test('a figure that is read a moment later, or held back, stands there at once: a dash is no figure', async () => {
  await show('—', '$940', '…'); await show('$940', '—', '12 to do')
  expect(plain()).toEqual(['$940', '—', '12 to do']); expect(host.querySelector('[data-touch-roll], [data-touch-cross]')).toBeNull()
})
test('the letters under what moves are hidden by a name an animation knows: one with a browser\'s mark is dropped, and nothing says so', () => {
  const home = join(dirname(fileURLToPath(import.meta.url)), '../src/touch'), from = (file: string) => readFileSync(join(home, file), 'utf8')
  expect(from('touch.css')).toMatch(/\[data-inkless\] \{ -webkit-text-fill-color: var\(--touch-ink, transparent\) !important; \}/)
  expect(from('touch.css')).toMatch(/@property --touch-ink \{ syntax: '<color>'/)
  for (const file of readdirSync(home).filter((one) => /\.tsx?$/.test(one))) expect(from(file), file).not.toMatch(/[wW]ebkit[A-Z]/)
})
test('it changes again while it moves: the last words stand, once', async () => {
  await show('Sent'); await show('Paid'); await show('Sent back')
  expect(plain()).toEqual(['Sent back']); expect(host.querySelectorAll('[data-touch-cross]')).toHaveLength(1)
  for (const end of ends) end()
  expect(host.textContent).toBe('Sent back')
})
test('another page is not twenty events: when many change in one stroke they stand there', async () => {
  const many = (of: string) => Array.from({ length: 9 }, (_, n) => `${of} ${n}`)
  await show(...many('a')); await show(...many('b'))
  expect(plain()).toEqual(many('b')); expect(host.querySelector('[data-touch-cross], [data-touch-roll]')).toBeNull()
})
test('what it was the last time somebody looked rolls once when they are back', async () => {
  await act(async () => { root.render(h(Live, { from: '$90', children: '$120' })) })
  expect(plain()).toEqual(['$120']); expect(host.querySelectorAll('[data-touch-roll]')).toHaveLength(1)
})
test('less motion: everything stands there at once', async () => {
  still = true; await show('$1,204', 'Sent'); await show('$1,250', 'Paid')
  expect(host.textContent).toBe('$1,250Paid'); expect(ends).toHaveLength(0)
  closeUp(pageOf(4)); change(host, 'x')?.(); expect(ends).toHaveLength(0)
})
test('the title and the rows of a page only lift: whoever opens it reads them from the first frame', () => {
  const page = pageOf(12), moved: [Element, Keyframe[] | PropertyIndexedKeyframes | null, number][] = [], was = Element.prototype.animate
  Element.prototype.animate = function (steps, how) { moved.push([this, steps, Number((how as KeyframeAnimationOptions).delay ?? 0) + Number((how as KeyframeAnimationOptions).duration)]); return was.call(this, steps, how) }
  closeUp(page)
  expect(moved.map(([el]) => el.textContent)).toEqual(['Orders', ...Array.from({ length: 8 }, (_, n) => `row ${n}`)])
  for (const [, steps, ends] of moved) { expect(Object.keys(steps!)).toEqual(['translate']); expect(ends).toBeLessThanOrEqual(260) }
})
test('several that change in one stroke are all looked at before the first is written: a look after a change makes the browser work out the page again', async () => {
  await show('$1,204', 'Sent', '3 to do')
  const did: string[] = [], look = Element.prototype.getBoundingClientRect, looks = Element.prototype.getClientRects, add = Element.prototype.append, sets = Element.prototype.setAttribute
  const live = (el: Element) => el.hasAttribute('data-live')
  Element.prototype.getBoundingClientRect = function () { if (live(this)) did.push('look'); return look.call(this) }; Element.prototype.getClientRects = function () { if (live(this)) did.push('look'); return looks.call(this) }
  Element.prototype.append = function (...all) { if (live(this)) did.push('write'); return add.apply(this, all) }; Element.prototype.setAttribute = function (name, value) { if (live(this)) did.push('write'); return sets.call(this, name, value) }
  try { await show('$1,250', 'Paid', '2 to do') } finally { Element.prototype.append = add; Element.prototype.setAttribute = sets }
  expect(host.querySelectorAll('[data-touch-roll], [data-touch-cross]')).toHaveLength(3); expect(did.filter((one) => one === 'look')).toHaveLength(3)
  expect(did.lastIndexOf('look')).toBeLessThan(did.indexOf('write'))
})
test('nobody else has a name that this sheet dresses: a roll of labels is no rolling figure', () => {
  const kit = join(dirname(fileURLToPath(import.meta.url)), '../..'), sheet = readFileSync(join(kit, 'ui/src/touch/touch.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  // Asked for by whoever writes them, so others do have them: what is live, what is read, a button that waits. A press writes `data-down` with a word of its own.
  const names = [...new Set([...sheet.matchAll(/\[(data-[a-z-]+)/g)].map((one) => one[1]!))].filter((one) => !['data-live', 'data-touch-reads', 'data-waits', 'data-down', 'data-touch'].includes(one))
  expect(names).toEqual(expect.arrayContaining(['data-touch-roll', 'data-touch-cross', 'data-inkless'])); expect(sheet).not.toMatch(/\[data-down(=''|="")?\]/)
  const wanted = ['ui/src', 'bos/src', 'bos/workspace/src']
  const dirs = wanted.filter((from) => existsSync(join(kit, from)))
  if (existsSync(join(kit, 'bos', 'package.json'))) expect(dirs).toEqual(wanted)
  const taken: string[] = [], any = new RegExp(`(?:${names.join('|')})(?![a-z-])`)
  for (const from of dirs) for (const file of readdirSync(join(kit, from), { recursive: true, encoding: 'utf8' })) if (/\.(tsx?|css)$/.test(file) && !file.startsWith('touch/')) { const had = readFileSync(join(kit, from, file), 'utf8').match(any); if (had) taken.push(`${from}/${file}: ${had[0]}`) }
  expect(taken).toEqual([])
}, 30_000)
