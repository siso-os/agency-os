// @vitest-environment jsdom
// A page arrives whole: whatever in it would fade in from nothing is there at once, also what comes a moment later, and later entrances stay.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { arrive, pictured, whole } from '../workspace/src/base/arrival.ts'
import { writeHashQuery } from '../workspace/src/base/url-state.ts'
import { STANDS_MS } from '../workspace/src/base/outline.ts'

const clock = {} as DocumentTimeline
const moves = (from: Record<string, string>, more: { ends?: number; timeline?: unknown } = {}) => ({
  finish: vi.fn(), timeline: 'timeline' in more ? more.timeline : clock, effect: { getKeyframes: () => [from, {}], getComputedTiming: () => ({ endTime: more.ends ?? 700 }) },
})
let main: HTMLElement, running: ReturnType<typeof moves>[]
beforeEach(() => {
  vi.useFakeTimers()
  Object.defineProperty(document, 'timeline', { value: clock, configurable: true })
  main = document.body.appendChild(document.createElement('div')); running = []
  main.getAnimations = () => running as unknown as Animation[]
})
afterEach(() => { main.remove(); vi.useRealTimers() })
const adds = async () => { main.append(document.createElement('p')); await vi.advanceTimersByTimeAsync(0) }

it('puts what fades in from nothing at full strength before the first frame', () => {
  const card = moves({ opacity: '0', translate: '0 8px' }); running = [card]
  whole(main)
  expect(card.finish).toHaveBeenCalledOnce()
})
it('leaves the move of the page, a light that never ends, and what follows the scroll', () => {
  const page = moves({ translate: '0 6px' }), breath = moves({ opacity: '0.2' }, { ends: Infinity }), scrolled = moves({ opacity: '0' }, { timeline: {} })
  running = [page, breath, scrolled]
  whole(main)
  for (const one of running) expect(one.finish).not.toHaveBeenCalled()
})
it('takes in a piece that comes just after, and lets a later one make its entrance', async () => {
  whole(main)
  const soon = moves({ opacity: '0' }); running = [soon]; await adds()
  expect(soon.finish).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(300)
  const late = moves({ opacity: '0' }); running = [late]; await adds()
  expect(late.finish).not.toHaveBeenCalled()
})
it('ends with the page it was for, and does nothing where a browser cannot say what moves', async () => {
  const end = whole(main); end()
  const next = moves({ opacity: '0' }); running = [next]; await adds()
  expect(next.finish).not.toHaveBeenCalled()
  Reflect.deleteProperty(main, 'getAnimations')
  expect(() => whole(document.createElement('div'))()).not.toThrow()
})

describe('the picture at the head of a page', () => {
  const decode = (how: () => Promise<void>) => { Object.defineProperty(Image.prototype, 'decode', { configurable: true, value: how }) }
  afterEach(() => { arrive('here'); Reflect.deleteProperty(Image.prototype, 'decode'); vi.useRealTimers() })
  it('is waited for while the page before stands, once, and never when the page is there', async () => {
    let done = () => {}
    decode(() => new Promise<void>((ok) => { done = ok }))
    expect(pictured('a.webp')).toBeUndefined()
    arrive('waits')
    const wait = pictured('a.webp')
    expect(wait).toBeInstanceOf(Promise); expect(pictured('a.webp')).toBe(wait)
    done(); await wait
    expect(pictured('a.webp')).toBe(wait)
    arrive('here')
    expect(pictured('a.webp')).toBeUndefined()
  })
  it('that is slow or broken holds the page less long than its outline takes to come', async () => {
    vi.useFakeTimers(); decode(() => new Promise(() => {})); arrive('waits')
    const wait = pictured('slow.webp')!
    let free = false; void wait.then(() => { free = true })
    await vi.advanceTimersByTimeAsync(STANDS_MS - 1)
    expect(free).toBe(true); expect(pictured('slow.webp')).toBe(wait); expect(pictured('another.webp')).toBeUndefined()
    arrive('here'); arrive('waits'); decode(() => Promise.reject(new Error('gone')))
    await expect(pictured('gone.webp')).resolves.toBeUndefined()
  })
})

it('what flashes up and goes again is left to play', () => {
  const flash = { ...moves({ opacity: '0' }), effect: { getKeyframes: () => [{ opacity: '0' }, { opacity: '1' }, { opacity: '0' }], getComputedTiming: () => ({ endTime: 700 }) } }
  running = [flash as never]; whole(main)()
  expect(flash.finish).not.toHaveBeenCalled()
})
it('a page that is being left writes nothing into the address of the next', () => {
  location.hash = '#/orders'; arrive('waits'); writeHashQuery({ stage: 'hot' })
  expect(location.hash).toBe('#/orders')
  arrive('here'); writeHashQuery({ stage: 'hot' })
  expect(location.hash).toBe('#/orders?stage=hot')
})
