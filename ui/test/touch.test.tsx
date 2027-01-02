// @vitest-environment jsdom
// The press, the mark and the signs, as far as a page without a screen can say. That it is seen within 80 ms and drawn at 60 frames is filmed.
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { act, createElement, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import * as lucide from 'lucide-react'
import { Button } from '../src/button/button.tsx'
import { dentOf, pressable, springOf } from '../src/touch/press.ts'
import { follow, told, went, whose } from '../src/touch/answer.ts'
import { lean, SIGNS } from '../src/touch/signs.ts'
import { touch } from '../src/touch/touch.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')
// The icon set lives in bos: a partner may pin ui without bos, so load it only where bos is installed.
const ICONS_FILE = join(ROOT, 'bos/src/icons/index.ts')
const ours: Record<string, ComponentType> | null = existsSync(ICONS_FILE)
  ? ((await import(/* @vite-ignore */ pathToFileURL(ICONS_FILE).href)) as Record<string, ComponentType>)
  : null

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root, host: HTMLElement, moves: { el: Element; frames: unknown }[] = []
beforeEach(() => {
  moves = []
  Element.prototype.animate = function (this: Element, frames: never) { moves.push({ el: this, frames }); return { cancel() {}, reverse() {}, effect: { getComputedTiming: () => ({ progress: 1 }) }, set onfinish(done: () => void) { done() } } as unknown as Animation }
  Element.prototype.getClientRects = () => [new DOMRect(0, 0, 40, 16)] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 40, 16)
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 32 })
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  host = document.body.appendChild(document.createElement('div')); root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); touch()(); document.body.replaceChildren(); vi.useRealTimers(); vi.unstubAllGlobals(); Reflect.deleteProperty(HTMLElement.prototype, 'offsetHeight') })
const draw = (what: React.ReactNode) => { act(() => root.render(what)); return host.querySelector('button')! }
const tick = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }
const mark = () => host.querySelector('[data-touch-mark]')

test('the point that is touched stays where it is, and no edge moves further than three pixels', () => {
  for (const [width, height] of [[32, 32], [120, 36], [360, 48], [1300, 52]] as const) for (const at of [0, .2, .5, 1]) {
    const box = { left: 100, top: 50, width, height }, x = 100 + width * at, y = 50 + height * at, { scale, ...by } = dentOf(box, x, y)
    const lies = (edge: number, middle: number, off: number) => middle + (edge - middle) * scale + off
    expect(lies(x, 100 + width / 2, by.x)).toBeCloseTo(x, 6); expect(lies(y, 50 + height / 2, by.y)).toBeCloseTo(y + 1, 6)
    for (const edge of [100, 100 + width]) expect(Math.abs(lies(edge, 100 + width / 2, by.x) - edge)).toBeLessThanOrEqual(3.0001)
    expect(scale).toBeGreaterThanOrEqual(.96); expect(scale).toBeLessThan(1)
  }
})
test('the spring starts at rest, swings a little over and ends at home', () => {
  const at = springOf(.46).slice(7, -1).split(', ').map(Number)
  expect(at[0]).toBe(0); expect(at.at(-1)).toBe(1); expect(Math.max(...at)).toBeGreaterThan(1.1); expect(Math.max(...at)).toBeLessThan(1.25)
})
test('what answers: the control, the row that opens, the card a link lies over; never a field, a word in a line or what is switched off', () => {
  document.body.innerHTML = `<table><tbody><tr id="row" style="cursor: pointer"><td id="cell">a</td><td><button id="in">b</button></td></tr><tr id="still"><td id="dead">c</td></tr></tbody></table>
    <article id="card"><a id="over" href="#" style="display: block">d</a></article><button id="off" disabled>e</button><p>so <a id="word" href="#">word</a></p><label><input id="tick" type="checkbox"></label>`
  const el = (id: string) => document.getElementById(id)!, at = (id: string, x = 0, y = 0) => pressable(el(id), x, y)?.id
  expect([at('cell'), at('in'), at('dead'), at('over'), at('off'), at('word'), at('tick')]).toEqual(['row', 'in', undefined, 'over', undefined, undefined, undefined])
  expect(at('over', 200, 90)).toBe('card')
})
test('a message is the answer to the one button that was pressed, and to none when two still wait', () => {
  const a = document.createElement('button'), b = document.createElement('button')
  expect(whose(1_000, [{ el: a, when: 500 }])).toBe(a)
  expect(whose(9_000, [{ el: a, when: 500 }])).toBeUndefined()
  expect(whose(1_000, [{ el: a, when: 100 }, { el: b, when: 500 }])).toBeUndefined()
  expect(whose(1_000, [{ el: a, when: 100 }, { el: b, when: 960 }])).toBe(b)
})
test('a button that works turns its ring only when it takes a while, then ticks, and is itself again', async () => {
  let done!: (how: boolean) => void
  const button = draw(<Button act={() => new Promise<boolean>((ok) => { done = ok })}>Save</Button>)
  act(() => button.click()); await tick(100)
  expect(button.getAttribute('aria-busy')).toBe('true'); expect(mark()).toBeNull()
  await tick(100); expect(mark()).not.toBeNull(); expect(button.textContent).toBe('Save'); expect(button.hasAttribute('data-inkless')).toBe(true)
  done(true); await tick(500); expect(button.hasAttribute('aria-busy')).toBe(false); expect(mark()?.querySelector('path')?.style.opacity).toBe('1')
  await tick(1_000); expect(mark()).toBeNull(); expect(button.hasAttribute('data-inkless')).toBe(false)
})
test('refused, it shakes and says why, in words that are read out', async () => {
  const button = draw(<Button act={() => 'Nobody is signed in there.'}>Save</Button>)
  act(() => button.click()); await tick(10)
  expect(moves.some((one) => one.el === button && JSON.stringify(one.frames).includes('-4px'))).toBe(true)
  expect(document.querySelector('[role=alert]')?.textContent).toBe('Nobody is signed in there.')
  await tick(6_000); expect(document.querySelector('[role=alert]')).toBeNull()
})
test('an onClick that returns a promise turns the ring and claims nothing; what fails is still heard of', async () => {
  let ends = () => {}; const button = draw(<Button onClick={(() => new Promise<void>((ok) => { ends = ok })) as never}>Go</Button>)
  act(() => button.click()); await tick(300); expect(mark()).not.toBeNull()
  await tick(400); ends(); await tick(800); expect(mark()).toBeNull()
  await expect(follow(button, Promise.reject(new Error('no line')))).rejects.toThrow('no line')
})
test('busy keeps the focus and takes no second press', async () => {
  const pressed = vi.fn(), button = draw(<Button busy onClick={pressed}>Save</Button>)
  await tick(200); act(() => button.click())
  expect(pressed).not.toHaveBeenCalled(); expect(button.disabled).toBe(false); expect(button.getAttribute('aria-disabled')).toBe('true'); expect(mark()).not.toBeNull()
  act(() => root.render(<Button onClick={pressed}>Save</Button>)); await tick(700)
  expect(mark()).toBeNull(); act(() => button.click()); expect(pressed).toHaveBeenCalledOnce()
})
test('of two that wait for the same work, the ring turns in the one that was pressed', async () => {
  touch(); const both = (busy: boolean) => <><Button busy={busy}>Yes</Button><Button busy={busy} variant="outline">No</Button></>
  draw(both(false)); const [yes, no] = [...host.querySelectorAll('button')] as unknown as [HTMLElement, HTMLElement]
  act(() => no.click()); act(() => root.render(both(true))); await tick(200)
  expect(no.getAttribute('aria-busy')).toBe('true'); expect(no.querySelector('[data-touch-mark]')).not.toBeNull()
  expect(yes.hasAttribute('aria-busy')).toBe(false); expect(yes.querySelector('[data-touch-mark]')).toBeNull(); expect(yes.getAttribute('aria-disabled')).toBe('true')
})
test('words that change while it works take the mark away: it is put back', async () => {
  const button = draw(<Button busy>Save</Button>); await tick(200)
  act(() => root.render(<Button busy>Saving</Button>)); await tick(50)
  expect(button.textContent).toBe('Saving'); expect(mark()).not.toBeNull()
})
test('a page that draws its own tick there is left alone', async () => {
  const button = draw(<Button><lucide.Check />Copied</Button>); went(button, 'done'); await tick(300)
  expect(mark()).toBeNull()
})
test('a message finds the button by itself', async () => {
  touch(); const button = draw(<Button>Save</Button>); act(() => button.click()); told('done'); await tick(200)
  expect(mark()).not.toBeNull()
})
test.skipIf(!ours)('the strokes of the signs are still the ones that move', () => {
  const icons = ours!
  const icon: Record<string, string> = { 'trash-2': 'Trash2', send: 'Send', 'send-horizontal': 'SendHorizontal', copy: 'Copy', archive: 'Archive', star: 'Star', heart: 'Heart', bookmark: 'Bookmark', pin: 'Pin', download: 'Download', save: 'Save', 'rotate-ccw': 'RotateCcw' }
  const drawn = (name: string) => { act(() => root.render(createElement(icons[icon[name]!]!))); return [...host.querySelectorAll('path')].map((one) => one.getAttribute('d')!) }
  for (const [name, { parts }] of Object.entries(SIGNS)) for (const { n } of parts) if (n !== 'all') expect(drawn(name)[n], `${name} ${n}`).toBeTruthy()
  expect(drawn('trash-2')[2]).toMatch(/^M3 6\.75H21/); expect(drawn('copy')[0]).toMatch(/^M10\.5 8\.25/); expect(drawn('download')[1]).toMatch(/^M12 3/)
})
test('the monorepo and a full release hold the bos icon set, so the stroke check is never skipped there', () => {
  if (existsSync(join(ROOT, 'bos', 'package.json'))) expect(ours).not.toBeNull()
})
test('a sign moves only on its own button, and only when it is one of ours', () => {
  host.innerHTML = '<div role="button" id="card"><button id="bin"><svg data-icon="trash-2"><path/><path/><path/></svg></button></div><button id="other"><svg class="lucide-trash-2"><path/><path/><path/></svg></button>'
  const of = (id: string) => { moves = []; lean(document.getElementById(id)!); return moves.length }
  expect([of('bin'), of('card'), of('other')]).toEqual([1, 0, 0])
})
const point = (el: Element, type: string, x = 10, more: object = {}) => el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 10, button: 0 }), { pointerId: 1, pointerType: 'mouse', isPrimary: true, ...more }))
test('a row whose own sheet has no ground still lies in the shade, and one that may scroll waits for the finger', () => {
  const size = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 80, 32)); onTestFinished(() => size.mockRestore())
  touch(); document.body.insertAdjacentHTML('beforeend', `<ul><li><button id="bare" style="background-image: none; box-shadow: none; border-radius: 0px; border-style: none; padding-left: 0px">a</button></li><li><button id="room" style="background-image: none; padding-left: 12px">b</button></li></ul>`)
  const bare = document.getElementById('bare')!, room = document.getElementById('room')!
  point(bare, 'pointerdown'); expect(bare.getAttribute('data-down')).toBe('round'); point(bare, 'pointercancel')
  point(room, 'pointerdown'); expect(room.getAttribute('data-down')).toBe('over'); point(room, 'pointercancel'); expect(room.hasAttribute('data-down')).toBe(false)
  document.body.insertAdjacentHTML('beforeend', '<table><tbody><tr id="cells" style="cursor: pointer"><td>c</td></tr></tbody></table>'); const cells = document.getElementById('cells')!
  point(cells.firstElementChild!, 'pointerdown'); expect(cells.getAttribute('data-down')).toBe('cells'); point(cells, 'pointercancel')
  Object.defineProperty(room, 'offsetWidth', { value: innerWidth })
  point(room, 'pointerdown', 10, { pointerType: 'touch' }); expect(room.hasAttribute('data-down')).toBe(false); vi.advanceTimersByTime(60); expect(room.hasAttribute('data-down')).toBe(true)
})
/** A kit button with a size, in a page that wants its motion or not. */
const pressed = (still = false) => {
  const size = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 80, 32)); onTestFinished(() => size.mockRestore())
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: still, media: query, addEventListener() {}, removeEventListener() {} }))
  const button = draw(<Button>Save</Button>); moves = []; return button
}
test('a button of the kit answers by itself: down at once, up when it is let go, and a quick tap is still seen', () => {
  const button = pressed()
  point(button, 'pointerdown'); expect(button.hasAttribute('data-down')).toBe(true); expect(moves.map((one) => one.el)).toContain(button)
  point(button, 'pointerup'); expect(button.hasAttribute('data-down')).toBe(true)
  vi.advanceTimersByTime(120); expect(button.hasAttribute('data-down')).toBe(false)
})
test('a finger that slides away scrolls: nothing stays pressed', () => {
  const button = pressed(), finger = { pointerType: 'touch' }
  point(button, 'pointerdown', 10, finger); expect(button.hasAttribute('data-down')).toBe(true); point(button, 'pointermove', 30, finger)
  vi.advanceTimersByTime(120); expect(button.hasAttribute('data-down')).toBe(false)
})
test('less motion: it is shaded and does not move', () => {
  const button = pressed(true)
  point(button, 'pointerdown'); expect(button.hasAttribute('data-down')).toBe(true); expect(moves).toEqual([])
})
