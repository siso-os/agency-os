// A logo dresses the app (workspace/src/dress): which of its colours it acts with, that words read whatever the logo brings, and that
// what is tried on stands on this screen alone until somebody keeps it.
import { describe, expect, it } from 'vitest'
import { contrast, hexFrom, lchOf, readLogo, type Lch } from '../src/frame/index.ts'
import { ownLook } from '../src/frame/own-look.ts'
import { reachOf } from '../src/moments/wave.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { dressed, hearTried, triedOn, tryOn } from '../workspace/src/base/trying.ts'
import { INK, choices, wearsOf } from '../workspace/src/dress/colours.ts'
import { sample } from '../workspace/src/sample.ts'

/** A logo as pixels: bars of these colours on this ground, or on none. */
const logo = (colours: string[], ground?: string) => {
  const width = 120, height = 60, data = new Uint8ClampedArray(width * height * 4), put = (at: number, hex: string) => { for (const n of [0, 1, 2]) data[at * 4 + n] = parseInt(hex.slice(1 + n * 2, 3 + n * 2), 16); data[at * 4 + 3] = 255 }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const at = y * width + x, inside = x >= 12 && x < 108 && y >= 12 && y < 48; if (inside) put(at, colours[Math.floor(((x - 12) / 96) * colours.length)]!); else if (ground) put(at, ground) }
  return readLogo({ data, width, height })!.colours
}
const near = (a: string, b: string) => { const x = lchOf(a), y = lchOf(b); return Math.abs(x.l - y.l) < .05 && Math.abs(x.c - y.c) < .05 }

describe('what a logo puts on the app', () => {
  it('acts in the one colour of a logo that has one, on paper or on nothing', () => {
    for (const ground of [undefined, '#ffffff', '#000000']) { const { look, second } = wearsOf(logo(['#6b2fb3'], ground)); expect(near(look, '#6b2fb3'), `${ground} ${look}`).toBe(true); expect(second).toBeUndefined() }
  })
  it('takes a second colour beside the first when the logo has two, and none that is nearly the same', () => {
    const two = wearsOf(logo(['#0b7a4b', '#0b7a4b', '#f6c445'], '#ffffff')); expect([two.look, two.second].some((one) => near(one!, '#0b7a4b'))).toBe(true); expect(two.second).toBeTruthy()
    expect(wearsOf(['#0b7a4b', '#2a9465']).second).toBeUndefined()
  })
  it('goes black and white with a black logo, and with a white one that says no colour at all', () => {
    expect(wearsOf(logo(['#0a0a0a'], '#ffffff')).look).toBe(INK); expect(wearsOf(logo(['#ffffff'])).look).toBe(INK); expect(wearsOf([]).look).toBe(INK)
  })
  it('lets a small colour win over a big black word', () => { expect(near(wearsOf(logo(['#111111', '#111111', '#111111', '#111111', '#e4572e'], '#ffffff')).look, '#e4572e')).toBe(true) })
  it('wears the one somebody picks among them, and the other beside it', () => {
    const colours = ['#e4572e', '#17a398', '#2b2118']; expect(wearsOf(colours)).toEqual({ look: '#e4572e', second: '#17a398' }); expect(wearsOf(colours, '#17a398')).toEqual({ look: '#17a398', second: '#e4572e' })
    expect(choices(['#111111', '#222222', '#e4572e'])).toEqual([INK, '#e4572e']); expect(wearsOf(['#111111', '#e4572e'], INK)).toEqual({ look: INK, second: '#e4572e' })
  })
  it('always writes words that read: on the button, and in its colour on the page', () => {
    const page: Lch = { l: 1, c: 0, h: 0 }, n = (look: Record<string, string>, name: string) => Number(look[name])
    // Every hue, from nearly white to nearly black, faint and loud: nobody chooses what colour their logo is.
    for (let h = 0; h < 360; h += 24) for (const l of [.12, .3, .5, .7, .85, .97]) for (const c of [0, .06, .14, .28]) {
      const hex = hexFrom({ l, c, h }), own = ownLook(wearsOf([hex]).look), ah = n(own, '--look-ah'), fill = { l: n(own, '--look-al'), c: n(own, '--look-ac'), h: ah }
      expect(contrast(fill, { l: n(own, '--look-on'), c: n(own, '--look-onc'), h: ah }), `button ${hex}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast({ l: n(own, '--look-at'), c: n(own, '--look-atc'), h: ah }, page), `words ${hex}`).toBeGreaterThanOrEqual(4.5)
    }
  })
})
describe('trying a look on', () => {
  it('lies over the house on this screen, changes nothing kept, and comes off whole', async () => {
    const box = await Box.open(memorySource(), () => sample({})), house = box.one('house', 'house')!, other = {}; let heard = 0; const off = hearTried(() => { heard++ })
    expect(dressed(house, triedOn(box))).toBe(house)
    tryOn(box, { look: '#e4572e' }); const seen = dressed(house, triedOn(box))
    expect(seen.look).toBe('#e4572e'); expect(seen.name).toBe(house.name); expect(dressed(house, triedOn(box))).toBe(seen)
    expect(box.one('house', 'house')).toBe(house); expect(triedOn(other)).toBeUndefined()
    tryOn(box, null); expect(dressed(house, triedOn(box))).toBe(house); expect(heard).toBe(2); off()
  })
})
describe('the wave', () => {
  it('reaches past the furthest corner from wherever it starts', () => {
    for (const from of [{ x: 0, y: 0 }, { x: 1440, y: 900 }, { x: 700, y: 40 }]) for (const [x, y] of [[0, 0], [1440, 0], [0, 900], [1440, 900]] as const) expect(reachOf(from, 1440, 900)).toBeGreaterThan(Math.hypot(x - from.x, y - from.y))
  })
})
