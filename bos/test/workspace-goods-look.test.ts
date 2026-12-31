// origin: siso build. How a picture of a product looks when it is brought: its ground, its white, a logo in the corner, sharpness, and the one line said of it.
import { describe, expect, it } from 'vitest'
import type { Dots, Ink } from '../workspace/src/found/ink.ts'
import { lay, sheetOf } from '../workspace/src/found/ink.ts'
import { edgeOf, lookOf, markIn, needOf, whiteOf, whiten } from '../workspace/src/goods/look.ts'
import { bestFirst, picLack } from '../workspace/src/goods-pics/pics.ts'

const BLUE: Ink = [40, 60, 160], put = (on: Dots, x: number, y: number, w: number, h: number, ink: Ink = BLUE) => { lay(on, sheetOf(w, h, ink), x, y); return on }
/** A thing in the middle of a ground; `soft`: every line of it runs out over a dozen dots. */
const shot = (side: number, ground: Ink, soft = false) => {
  const on = put(sheetOf(side, side, ground), Math.round(side * .3), Math.round(side * .2), Math.round(side * .4), Math.round(side * .6)); if (!soft) return on
  const from = Math.round(side * .3) - 12; for (let y = 0; y < side; y += 1) for (let n = 0; n < 24; n += 1) for (const x of [from + n, side - 1 - from - n]) for (let c = 0; c < 3; c += 1) on.data[(y * side + x) * 4 + c] = ground[c as 0] + (BLUE[c as 0] - ground[c as 0]) * (.5 - .5 * Math.cos(Math.PI * n / 24))
  return on
}
describe('how a picture looks', () => {
  it('knows one plain ground from a scene, and lets the thing touch the edge a little', () => {
    expect(edgeOf(shot(96, [240, 238, 234]))).toEqual({ ink: [240, 238, 234], plain: true })
    expect(edgeOf(put(shot(96, [255, 255, 255]), 40, 90, 12, 6)).plain).toBe(true); expect(edgeOf(put(shot(96, [255, 255, 255]), 0, 60, 96, 36)).plain).toBe(false)
  })
  it('sees a logo in a corner, and not a part of the thing itself', () => {
    const white: Ink = [255, 255, 255]; expect(markIn(shot(96, white), white)).toBe(false); expect(markIn(put(shot(96, white), 4, 4, 14, 9), white)).toBe(true)
    // Beside the thing, in the middle of an edge, or as large as another thing: no logo.
    expect(markIn(put(sheetOf(96, 96, white), 20, 4, 70, 80), white)).toBe(false); expect(markIn(put(put(sheetOf(96, 96, white), 20, 20, 60, 60), 12, 20, 7, 8), white)).toBe(false); expect(markIn(put(shot(96, white), 42, 3, 12, 6), white)).toBe(false); expect(markIn(put(shot(96, white), 0, 0, 25, 28), white)).toBe(false)
  })
  it('puts right a white that came out grey, and leaves a colour that was chosen', () => {
    const by = whiteOf([236, 234, 228], true)!, dots = shot(20, [236, 234, 228]); whiten(dots, by); expect([...dots.data.slice(0, 4)]).toEqual([255, 255, 255, 255])
    expect(whiteOf([236, 234, 228], false)).toBeUndefined(); expect(whiteOf([200, 220, 240], true)).toBeUndefined(); expect(whiteOf([254, 255, 253], true)).toBeUndefined()
    expect(lookOf(shot(96, [236, 234, 228]), shot(300, [236, 234, 228])).look).toEqual({ ground: '#ffffff', plain: true, white: true }); expect(lookOf(shot(96, [200, 180, 150]), shot(300, [200, 180, 150]))).toEqual({ look: { ground: '#c8b496', plain: true } })
  })
  it('tells a blurred one from a sharp one, and says nothing where there is nothing to see', () => {
    const white: Ink = [255, 255, 255], soft = (one: Dots) => lookOf(shot(96, white), one).look.soft; expect(soft(shot(560, white))).toBeUndefined(); expect(soft(shot(560, white, true))).toBe(true); expect(soft(sheetOf(560, 560, white))).toBeUndefined()
  })
  it('says one thing of it, the worst first', () => {
    const big = { wide: 1200, high: 1200 }, clean = { look: { ground: '#ffffff', plain: true as const } }
    expect(needOf({ wide: 1200, high: 700, look: { ground: '#fff', mark: true } })).toBe('small'); expect(needOf({ ...big, look: { ground: '#fff', mark: true, soft: true } })).toBe('mark'); expect(needOf({ ...big, look: { ground: '#fff', soft: true, white: true } })).toBe('soft')
    expect(needOf({ ...big, look: { ground: '#665544' } }, [clean])).toBe('scene'); expect(needOf({ ...big, look: { ground: '#665544' } })).toBeUndefined(); expect(needOf({ ...big, look: { ground: '#fff', plain: true, white: true } }, [clean])).toBe('white'); expect(needOf(big)).toBeUndefined(); expect(needOf(undefined)).toBeUndefined()
  })
  it('puts a clean one before one with a logo, and a product with a blurred first one is on the list', () => {
    const pic = (id: string, look?: object) => ({ id, wide: 1000, high: 1000, at: 1, look: { ground: '#ffffff', ...look } })
    expect(bestFirst([pic('a', { mark: true }), pic('b', { soft: true }), pic('c')]).map((one) => one.id)).toEqual(['c', 'b', 'a'])
    const file = { ...pic('f', { soft: true }), name: 'f.jpg', type: 'image/jpeg', size: 1, folder: null, by: 'me' }, thing = { pictures: ['kept:f'], table: { sell: {} } } as unknown as Parameters<typeof picLack>[0]
    expect(picLack(thing, new Map([['kept:f', file]]))).toBe('soft'); expect(picLack(thing, new Map([['kept:f', { ...file, look: { ground: '#ffffff' } }]]))).toBeNull()
  })
})
