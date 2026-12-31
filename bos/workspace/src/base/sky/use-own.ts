// origin: siso build. How much shade a client's own picture needs for white words to be read on it, and the colours it gives the tab of Home: read from
// the picture as it is seen, under each piece of words, under the light of the hour.
import { useLayoutEffect, useState, type RefObject } from 'react'
import type { Rgb } from './by-clock.ts'
import type { Said } from './draw.ts'
import { wordsMove, wordsOn } from './said.ts'
import { dropFoot, frameOf, untilPast, wearFoot } from './tab.ts'

const SHADE: Rgb = [8, 14, 28], WIDE = 96
/** Enough for white words on a white wall: what a picture gets that may not be read. */
export const MOST = .62
const LEAST = .2, UNDER = .17
const flat = (v: number) => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }
export const lightness = ([r, g, b]: Rgb) => .2126 * flat(r) + .7152 * flat(g) + .0722 * flat(b)
export const shaded = (c: Rgb, much: number): Rgb => [0, 1, 2].map((i) => c[i]! + (SHADE[i]! - c[i]!) * much) as unknown as Rgb
/** How much shade the brightest of these needs for white words to be read on it. */
export function shadeFor(colours: readonly Rgb[], least = LEAST): number {
  let much = least
  for (const one of colours) while (much < MOST && lightness(shaded(one, much)) > UNDER) much = Math.min(MOST, much + .02)
  return +much.toFixed(2)
}
/** How much shade white words need on a tab in these colours, as a picture wrote them for it. By night none. */
export const shadeOn = (foot: string): number => shadeFor([...foot.matchAll(/rgb\((\d+) (\d+) (\d+)\)/g)].map(([, r, g, b]) => [Number(r), Number(g), Number(b)] as Rgb), 0)
const lit = (c: Rgb, [top, low]: readonly [Rgb, Rgb], down: number): Rgb => [0, 1, 2].map((i) => c[i]! * (top[i]! + (low[i]! - top[i]!) * down) / 255) as unknown as Rgb

interface Read { shade: number; upto: number; foot?: string }
/** Reads the picture small, as it is seen, under each piece of words and along the line where the tab of the page ends. */
function readOwn(picture: HTMLImageElement, over: readonly [Rgb, Rgb], words: readonly Said[]): Read {
  const { width, height } = picture.getBoundingClientRect(), upto = Math.min(.92, Math.max(.3, ...words.map(([, , right]) => right)))
  try {
    const high = Math.max(8, Math.round(WIDE * height / width)), sheet = document.createElement('canvas'), g = (sheet.width = WIDE, sheet.height = high, sheet.getContext('2d', { willReadFrequently: true })!)
    const grow = Math.max(WIDE / picture.naturalWidth, high / picture.naturalHeight), w = picture.naturalWidth * grow, h = picture.naturalHeight * grow
    // The page may show another part of it on a narrow screen, so it is asked and not assumed.
    const [along = .5, down = .5] = getComputedStyle(picture).objectPosition.split(' ').map((one) => (one.endsWith('%') ? parseFloat(one) / 100 : .5))
    g.drawImage(picture, (WIDE - w) * along, (high - h) * down, w, h)
    const { data } = g.getImageData(0, 0, WIDE, high), dot = (x: number, y: number): Rgb => { const n = (y * WIDE + x) * 4; return lit([data[n]!, data[n + 1]!, data[n + 2]!], over, y / high) }
    const inside = (v: number, most: number) => Math.min(most - 1, Math.max(0, Math.floor(v * most))), under: Rgb[] = []
    for (const [left, top, right, foot] of words) for (let y = inside(top, high); y <= inside(foot, high); y++) for (let x = inside(left, WIDE); x <= inside(right, WIDE); x++) under.push(dot(x, y))
    const shade = shadeFor(under), row = inside(37 / height, high), reach = upto + .3
    const foot = Array.from({ length: 16 }, (_, n) => { const x = (n + .5) / 16, much = x <= upto ? shade : shade * Math.max(0, x < reach ? 1 - .72 * (x - upto) / .3 : .28 * (1 - x) / Math.max(.01, 1 - reach)); return `rgb(${shaded(dot(inside(x, WIDE), row), much).map(Math.round).join(' ')}) ${(x * 100).toFixed(1)}%` })
    return { shade, upto, foot: `linear-gradient(90deg, ${foot.join(', ')})` }
  } catch { return { shade: MOST, upto } }
}

/** It is read again when the picture, its light or the words change. `turned`: what else moves it, as one word. */
export function useOwnShade(host: RefObject<HTMLElement | null>, picture: RefObject<HTMLImageElement | null>, over: readonly [Rgb, Rgb], turned: string): Read {
  const [read, setRead] = useState<Read>({ shade: MOST, upto: .5 })
  useLayoutEffect(() => {
    const look = () => { if (host.current && picture.current?.naturalWidth) setRead(readOwn(picture.current, over, wordsOn(host.current))) }
    look(); return wordsMove(host.current!, look)
  }, [turned, over.flat().join()])
  useLayoutEffect(() => {
    const frame = frameOf(host.current), foot = read.foot ?? `linear-gradient(rgb(${SHADE.join(' ')}) 0 0)`
    if (!frame) return
    wearFoot(frame, foot, shadeOn(foot))
    const here = untilPast(host.current!, frame)
    return () => { here(); dropFoot(frame, foot) }
  }, [read.foot])
  return read
}
