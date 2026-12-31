// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { beforeEach, describe, expect, it } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { asksFor } from '../workspace/src/asks.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Ask } from '../workspace/src/modules.tsx'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { minor } from '../workspace/src/money/sums.ts'
import { sumOf, worthBack } from '../workspace/src/order-rules/api.ts'
import { sample } from '../workspace/src/sample.ts'
import { sumOfDeed } from '../workspace/src/today/board.ts'
import { turnSays } from '../workspace/src/yes/held.ts'
import { ALL, ifYes, isLong, linesIn, mayTogether, nextTo, queueOf, sift, tally } from '../workspace/src/yes/queue.ts'
import Yes from '../workspace/src/yes/yes.tsx'

beforeEach(() => { setLocale('en'); location.hash = '' })
const open = () => new Box(memorySource(), sample()), now = Date.now()
const every = (box: Box): (Ask & { of: string })[] => Object.entries(asksFor('en')).flatMap(([of, ask]) => ask(box).map((one) => ({ ...one, of })))
const queue = (box: Box) => queueOf(box, every(box), 'en', now)

describe('the queue', () => {
  it('holds every yes there is to say once, and apart from them what waits for somebody else', () => {
    const { mine, held } = queue(open()), ids = [...mine, ...held].map((one) => one.id); expect(mine.length).toBeGreaterThan(5); expect(new Set(ids).size).toBe(ids.length); expect(mine.every((one) => !!one.yes)).toBe(true); expect(held.every((one) => !one.yes)).toBe(true)
  })
  it('keeps a deed that waits for you, though no module has spoken for it yet', () => { const box = open(), of = (some: { id: string; deed?: { gates?: string[] } }[]) => some.filter((one) => one.deed?.gates).map((one) => one.id).sort(); expect(of(queueOf(box, [], 'en', now).mine)).toEqual(of(queue(box).mine)) })
  it('says the sum once: beside the words, neither in them nor under them', () => { const some = queue(open()).mine.filter((one) => one.sum); expect(some.length).toBeGreaterThan(0); for (const one of some) { expect(one.words).not.toContain(one.sum); expect(one.line ?? '').not.toContain(one.sum) } })
  it('finds without marks or capitals, by kind and by whoever asks', () => {
    const { mine } = queue(open()), one = mine.find((each) => each.who)!; expect(sift(mine, { ...ALL, text: one.who!.toUpperCase() })).toContain(one); expect(sift(mine, { ...ALL, text: 'zzzz' })).toEqual([]); expect(sift(mine, { ...ALL, of: one.of, by: one.by! }).every((each) => each.of === one.of && each.by === one.by)).toBe(true)
  })
  it('opens the next one after an answer, the one before after the last', () => { const some = ['a', 'b', 'c'].map((id) => ({ id })); expect([nextTo(some, 'a'), nextTo(some, 'c'), nextTo(some, 'gone'), nextTo([{ id: 'a' }], 'a'), nextTo([], 'a')]).toEqual(['b', 'b', 'a', undefined, undefined]) })
  it('calls it long after two days, or when tomorrow is too late', () => { const day = 86_400_000; expect([isLong({ at: now - day }, now), isLong({ at: now - 3 * day }, now), isLong({ at: now, until: now + 3_600_000 }, now), isLong({ at: now, until: now + 5 * day }, now)]).toEqual([false, true, true, false]) })
  it('never answers money, or what goes to a customer, by the dozen', () => { const { mine, held } = queue(open()); expect(mine.filter((one) => one.sum).some(mayTogether)).toBe(false); expect(held.some(mayTogether)).toBe(false); expect(mine.filter((one) => ifYes(open(), one, 'en')?.includes('cannot be called back')).some(mayTogether)).toBe(false); expect(mine.some(mayTogether)).toBe(true) })
  it('counts what went and what did not', () => { expect(tally([{ ok: true }, { ok: false }, { ok: true }])).toEqual({ went: 2, left: 1 }) })
})
describe('what is in it', () => {
  it('adds up to its total, line by line, whatever is taken off', () => {
    const box = open(), all = [...box.all('order').map((one) => `order ${one.id} ${one.state}`), ...box.all('bill').map((one) => one.id)]; expect(all.length).toBeGreaterThan(10)
    for (const id of all) { const { lines } = linesIn(box, id)!; expect(Math.abs(lines.lines.reduce((n, one) => n + one.cents, 0) - lines.off + lines.tax - lines.all), id).toBeLessThanOrEqual(1) }
    expect(linesIn(box, 'nothing')).toBeUndefined()
  })
  it('shows what comes back and its reason where a return waits, never the whole order', () => {
    const box = open(), was = box.all('order').find((one) => one.state === 'over' && !one.back?.length && one.lines.length > 0 && one.lines[0]!.count > 1)!, line = was.lines[0]!, lines = [{ line: line.id, count: 1 }]
    const deed = { ...box.all('deed').find((one) => one.gates && one.state === 'asks')!, id: 'gives-back', gates: ['reversal'], changes: [{ of: 'order' as const, item: was.id, was, now: { ...was, back: [{ id: 'b1', by: was.by, at: now, why: 'Scratched', lines }] } }] }
    box.put('deed', deed as never)
    const inside = linesIn(box, deed.id)!, worth = worthBack(was, lines)
    expect(worth).toBeGreaterThan(0); expect(worth).toBeLessThan(sumOf(was).all)
    expect(inside.lines).toMatchObject({ back: 'Scratched', all: worth, lines: [{ id: line.id, words: line.words, count: 1, cents: worth }] }); expect(inside.lines.lines).toHaveLength(1)
    expect(sumOfDeed(deed as never)).toEqual({ cents: worth, currency: was.currency })
    expect(turnSays(box, deed as never)).toBe(minor(worth, was.currency, was.currency === box.one('house', 'house')!.currency))
  })
  it('says what a yes does, and how many more it takes', () => { const box = open(), { mine } = queue(box), two = mine.find((one) => one.deed?.needs === 2)!; expect(ifYes(box, { ...two, deed: { ...two.deed!, yes: [] } }, 'en')).toBe('It is done once 1 more person has said yes.'); expect(ifYes(box, two, 'en')).not.toContain('more') })
})

const draw = (box: Box, ...path: string[]) => { const into = document.body.appendChild(document.createElement('div')), root = createRoot(into); act(() => root.render(createElement(ToastProvider, null, createElement(BoxContext, { value: box }, createElement(ModulesContext, { value: modulesFor('en') }, createElement(Yes, { path })))))); return { into, off: () => { act(() => root.unmount()); into.remove() } } }
const press = (into: HTMLElement, words: string) => { const button = [...into.querySelectorAll('button')].find((one) => one.textContent === words)!; act(() => button.click()) }
describe('the screen', () => {
  it('answers from the page of one, and the box has it', () => { const box = open(), one = queue(box).mine.find((each) => box.one('leave', each.id))!, { into, off } = draw(box, one.id); press(into, 'Yes'); expect(box.one('leave', one.id)!.state).toBe('yes'); off() })
  it('asks why before it says no to a deed, and passes the reason on', () => {
    const box = open(), one = queue(box).mine.find((each) => each.deed?.gates)!, { into, off } = draw(box, one.id); press(into, 'No'); expect(box.one('deed', one.id)!.state).toBe('asks')
    const why = into.querySelector('textarea')!, send = [...into.querySelectorAll('button')].find((each) => each.textContent === 'Say no')!; expect(send.disabled).toBe(true)
    act(() => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(why, 'Too dear'); why.dispatchEvent(new Event('input', { bubbles: true })) }); press(into, 'Say no'); expect(box.one('deed', one.id)).toMatchObject({ state: 'no', said: { words: 'Too dear' } }); off()
  })
})
