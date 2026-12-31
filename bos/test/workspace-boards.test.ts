// @vitest-environment jsdom
// Whiteboards: two people drawing on one, what is kept, the pictures of them, and the ready ones.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { findsIn } from '../workspace/src/finds.tsx'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Source } from '../workspace/src/base/model.ts'
import { binBoard, copyBoard, fetchBoard, handsOf, live, makeBoard } from '../workspace/src/boards/making.ts'
import { Mini } from '../workspace/src/boards/mini.tsx'
import { HUE, Pen } from '../workspace/src/boards/pen.ts'
import { READY, drawReady } from '../workspace/src/boards/ready.ts'
import { inOrder, reach, wordsOn, type Drawn, type Thing } from '../workspace/src/boards/shapes.ts'
import { Sync } from '../workspace/src/boards/sync.ts'
import { write } from '../workspace/src/docs/write.ts'
import { bare } from '../workspace/src/bare.ts'
import { sample } from '../workspace/src/sample.ts'

const DIR = resolve('node_modules/.cache', `boards-${process.pid}`)
let reconcile: (here: never, came: never, state: never) => unknown
beforeAll(async () => {
  // jsdom draws nothing; the engine only asks for these while it starts.
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  HTMLCanvasElement.prototype.getContext = (() => ({ filter: 'none' })) as never
  // The engine is written for a bundler and does not start without one, so its own way of joining two drawings goes through ours.
  const entry = 'entry', made = await (await import('vite')).build({ configFile: false, logLevel: 'silent', plugins: [{ name: entry, enforce: 'pre', resolveId: (id) => (id === entry ? id : null), load: (id) => (id === entry ? "export { reconcileElements } from '@excalidraw/excalidraw'" : null) }], build: { write: false, minify: false, rolldownOptions: { input: entry, preserveEntrySignatures: 'strict', output: { codeSplitting: false } } } }) as unknown as { output: { code: string }[] }
  mkdirSync(DIR, { recursive: true }); writeFileSync(join(DIR, 'engine.mjs'), made.output[0]!.code)
  reconcile = ((await import(/* @vite-ignore */ pathToFileURL(join(DIR, 'engine.mjs')).href)) as { reconcileElements: never }).reconcileElements
}, 60_000)
afterAll(() => rmSync(DIR, { recursive: true, force: true }))
beforeEach(() => setLocale('en'))

const wait = (ms = 5) => new Promise((ok) => setTimeout(ok, ms))
const two = () => { const pen = new Pen(); pen.box(0, 0, 100, 60); pen.box(200, 0, 100, 60); return pen.drawn }
/** One person at the board: a screen that changes its things in place, as the engine does. */
class Seat {
  things: Thing[]; held = new Set<string>(); shown = 0; box: Box; sync: Sync
  constructor(box: Box) {
    this.box = box; this.things = structuredClone(inOrder(box.one('board', 'b')!.drawn))
    this.sync = new Sync(box, 'b', { things: () => this.things, held: () => this.held, mix: (here, came) => reconcile(here as never, came as never, { editingTextElement: null, resizingElement: null, newElement: null } as never) as Thing[], show: (next) => { this.things = next; this.shown++ } })
    box.subscribe(() => { this.sync.take() })
  }
  one(id: string) { return this.things.find((one) => one.id === id)! }
  /** Changes one and does not keep it yet. */
  hold(id: string, part: Partial<Thing>) { const one = this.one(id); Object.assign(one, part, { version: one.version + 1, versionNonce: Math.floor(Math.random() * 1e9) }) }
  does(id: string, part: Partial<Thing>) { this.hold(id, part); this.sync.keep() }
  draws(id: string, x: number, index: string) { const pen = new Pen(); pen.box(x, 200, 80, 40); this.things = [...this.things, { ...inOrder(pen.drawn)[0]!, id, index }]; this.sync.keep() }
  get seen() { return this.things.filter((one) => !one.isDeleted).map(({ id, x, y, version }) => ({ id, x, y, version })) }
}
async function pair(drawn: Drawn = two()) {
  const inner = memorySource(), hears = new Set<{ who: object; hear: (step: Change[]) => void }>(), sent: Change[][] = []
  const seat = (): Source => { const who: Source = { read: () => inner.read(), write: async (step) => { sent.push(step); await inner.write(step); const said = structuredClone(step); queueMicrotask(() => { for (const one of hears) if (one.who !== who) one.hear(said) }) } }; return who }
  const first = () => ({ ...bare({ name: 'Test' }), board: [{ id: 'b', title: 'B', drawn, by: 'p1', at: 1, made: 1 }] })
  const [a, z] = [seat(), seat()], one = await Box.open(a, first), other = await Box.open(z, first)
  hears.add({ who: a, hear: (step) => one.hear(step) }); hears.add({ who: z, hear: (step) => other.hear(step) })
  await wait(); sent.length = 0
  return { ann: new Seat(one), bob: new Seat(other), sent, kept: async () => (await inner.read()).board![0]!.drawn }
}

describe('two people on one board', () => {
  it('keeps what both did, on both screens and in the store', async () => {
    const { ann, bob, kept } = await pair()
    ann.does('t0', { x: 40 }); bob.does('t1', { y: 90 }); ann.draws('new', 0, 'a5'); await wait()
    expect(ann.seen).toEqual(bob.seen); expect(ann.seen).toMatchObject([{ id: 't0', x: 40 }, { id: 't1', y: 90 }, { id: 'new' }])
    expect(inOrder(await kept()).map((one) => [one.id, one.x, one.y])).toEqual(ann.seen.map((one) => [one.id, one.x, one.y]))
  })
  it('says nothing back: one edit is one write, however often both sides look', async () => {
    const { ann, bob, sent } = await pair()
    ann.does('t0', { x: 40 }); await wait()
    for (let n = 0; n < 5; n++) { for (const seat of [ann, bob]) { seat.sync.take(); expect(seat.sync.keep()).toBe(false) } await wait(1) }
    expect(sent).toHaveLength(1); expect([ann.shown, bob.shown]).toEqual([0, 1])
    bob.does('t0', { x: 60 }); await wait(); expect(sent).toHaveLength(2); expect(ann.one('t0').x).toBe(60); expect(ann.sync.keep()).toBe(false)
  })
  it('ends on one drawing when both change the same thing at once, and then is quiet', async () => {
    const { ann, bob, sent, kept } = await pair()
    ann.hold('t0', { x: 40 }); bob.hold('t0', { x: 70 }); ann.sync.keep(); bob.sync.keep()
    for (let n = 0; n < 6; n++) { await wait(); ann.sync.keep(); bob.sync.keep() }
    expect(ann.seen).toEqual(bob.seen); expect((await kept()).t0).toMatchObject({ x: ann.one('t0').x })
    const many = sent.length; expect(many).toBeLessThan(5); await wait(); ann.sync.keep(); bob.sync.keep(); await wait(); expect(sent).toHaveLength(many)
  })
  it('never makes one thing out of two versions of it', async () => {
    for (const low of [true, false]) {
      const { ann, bob, kept } = await pair()
      ann.hold('t0', { x: 40 }); bob.hold('t0', { strokeColor: '#e03131' }); Object.assign(ann.one('t0'), { versionNonce: low ? 1 : 9 }); Object.assign(bob.one('t0'), { versionNonce: 5 })
      ann.sync.keep(); bob.sync.keep(); for (let n = 0; n < 6; n++) { await wait(); ann.sync.keep(); bob.sync.keep() }
      expect(ann.one('t0')).toEqual(bob.one('t0')); expect((await kept()).t0).toEqual(ann.one('t0')); expect([ann.one('t0').x, ann.one('t0').strokeColor]).toEqual(low ? [40, '#1e1e1e'] : [0, '#e03131'])
    }
  })
  it('does not move what somebody has in hand, and shows it when they let go', async () => {
    const { ann, bob } = await pair()
    bob.held.add('t0'); ann.does('t0', { x: 40 }); ann.does('t1', { x: 300 }); await wait()
    expect([bob.one('t0').x, bob.one('t1').x, bob.sync.waits]).toEqual([0, 300, true])
    bob.held.clear(); bob.sync.take(); expect([bob.one('t0').x, bob.sync.waits]).toEqual([40, false])
  })
  it('takes the key away with what is thrown away, for both, and leaves what the other changed meanwhile', async () => {
    const { ann, bob, kept } = await pair()
    ann.does('t0', { isDeleted: true }); await wait(); expect(Object.keys(await kept())).toEqual(['t1']); expect(bob.seen.map((one) => one.id)).toEqual(['t1']); expect(bob.sync.keep()).toBe(false)
    bob.hold('t1', { x: 500 }); ann.does('t1', { isDeleted: true }); await wait(); bob.sync.keep(); await wait(); ann.sync.keep(); await wait()
    expect(Object.keys(await kept())).toEqual(['t1']); expect(ann.seen).toMatchObject([{ id: 't1', x: 500 }])
  })
  it('keeps the order of what lies on what', async () => {
    const { ann, bob, kept } = await pair(), last = ann.one('t1').index!
    ann.does('t0', { index: `${last}V` }); await wait()
    expect(bob.seen.map((one) => one.id)).toEqual(['t1', 't0']); expect(inOrder(await kept()).map((one) => one.id)).toEqual(['t1', 't0'])
  })
  it('is not the step the workspace takes back, does not keep a thing that is only a click, and says whose hands were on it', async () => {
    const { ann, bob } = await pair()
    ann.does('t0', { x: 40 }); expect(ann.box.undo()).toBeNull(); expect(ann.one('t0').x).toBe(40)
    ann.things = [...ann.things, { ...structuredClone(ann.one('t0')), id: 'dot', width: 0, height: 0 }]; expect(ann.sync.keep()).toBe(false)
    await wait(); expect(handsOf(bob.box.one('board', 'b')!)).toEqual([ann.box.me])
    // What is kept is not the thing the engine goes on changing.
    ann.hold('t0', { x: 999 }); expect(ann.box.one('board', 'b')!.drawn.t0).toMatchObject({ x: 40 })
  })
})

describe('making them', () => {
  it('copies, throws away and puts back', () => {
    const box = new Box(memorySource(), bare({ name: 'Test' })), one = makeBoard(box, { title: 'One', drawn: two() }), copy = copyBoard(box, one, 'Copy of One')
    expect(copy.drawn).toEqual(one.drawn); expect(copy.drawn.t0).not.toBe(one.drawn.t0)
    binBoard(box, one.id); expect(live(box.all('board')).map((other) => other.title)).toEqual(['Copy of One']); fetchBoard(box, one.id); expect(live(box.all('board'))).toHaveLength(2)
    box.patch('board', one.id, { star: true, at: 1 }); expect(live(box.all('board'))[0]!.title).toBe('One')
  })
  it('is found by its name and by what is written on it, and not when it is thrown away', () => {
    const box = new Box(memorySource(), sample()), find = (...words: string[]) => findsIn('en').boards!(box, words)
    const word = wordsOn(box.one('board', 'harbour')!.drawn).split('\n').at(-1)!.toLowerCase().split(' ')[0]!
    expect(find('harbour')).toMatchObject([{ id: 'harbour', worth: 9 }]); expect(find(word)).toMatchObject([{ id: 'harbour' }]); expect(find('submarine')).toEqual([])
    binBoard(box, 'harbour'); expect(find('harbour')).toEqual([])
  })
  it('is a line in a page', () => { expect(JSON.stringify(write('One\n\n::board harbour'))).toMatch(/"type":"board".*harbour/) })
})

describe('the picture of a board', () => {
  const picture = (drawn: Drawn, more: object = {}) => renderToStaticMarkup(createElement(BoxContext, { value: new Box(memorySource(), bare({ name: 'Test' })) }, createElement(Mini, { drawn, ...more })))
  it('draws every kind of thing, in order, turned and faded', () => {
    const pen = new Pen(); const a = pen.box(0, 0, 100, 60, 'Box'), b = pen.round(200, 0, 100, 60), c = pen.diamond(400, 0, 100, 60); pen.arrow(a, b, 'then'); pen.line([[0, 0], [50, 80], [90, 0]], { round: true }); pen.words(0, 200, 'A & <b>')
    const base = pen.drawn[c.id] as object, more = { free: { ...base, id: 'free', type: 'freedraw', points: [[0, 0], [5, 5], [9, 2]], index: 'b1' }, frame: { ...base, id: 'frame', type: 'frame', name: 'Part', index: 'b2' }, photo: { ...base, id: 'photo', type: 'image', fileId: 'f', index: 'b3', angle: Math.PI / 2, opacity: 40 }, gone: { ...base, id: 'gone', isDeleted: true, strokeColor: '#123456' } }
    const svg = picture({ ...pen.drawn, ...more } as Drawn, { label: 'Plan' })
    for (const said of ['<ellipse', '<path', '<rect', '<text', '<mask', 'Part', 'A &amp; &lt;b&gt;', 'rotate(90', 'opacity="0.4"', 'aria-label="Plan"']) expect(svg).toContain(said)
    expect(svg).not.toContain('#123456'); expect(svg).not.toMatch(/NaN|undefined|Infinity/); expect(picture({})).toContain('ws-sketch')
  })
  it.each(READY.flatMap((one) => (['en', 'vi'] as const).map((lang) => [one.id, lang, one] as const)))('ready board %s in %s stands, and is only the palette', (_, lang, one) => {
    const drawn = drawReady(one, lang), things = inOrder(drawn), all = reach(things)!, colours = new Set([...Object.values(HUE).flat(), 'transparent', '#1e1e1e', '#ffffff', '#868e96', '#ced4da', '#e9ecef', '#f8f9fa'])
    expect(things.length).toBeGreaterThan(8); expect(all.width).toBeGreaterThan(all.height * .8); expect(picture(drawn)).not.toMatch(/NaN|undefined|Infinity/)
    for (const thing of things) { expect(colours).toContain(thing.strokeColor); expect(colours).toContain(thing.backgroundColor); if (thing.containerId) expect((drawn[thing.containerId] as unknown as Thing).boundElements).toContainEqual({ id: thing.id, type: 'text' }) }
    // Words stay inside what holds them.
    for (const text of things) { const holder = drawn[text.containerId ?? ''] as unknown as Thing | undefined; if (holder && !holder.points) { expect(text.width, text.text).toBeLessThanOrEqual(holder.width); expect(text.height, text.text).toBeLessThanOrEqual(holder.height) } }
    expect(new Set(things.map((thing) => thing.index)).size).toBe(things.length)
  })
  it('says something else in the other language', () => { for (const one of READY) expect(wordsOn(drawReady(one, 'vi'))).not.toBe(wordsOn(drawReady(one, 'en'))) })
})
