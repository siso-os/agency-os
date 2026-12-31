// origin: siso build. Drawing a board from code: `const pen = new Pen()`, then boxes, words and arrows by their place, and `pen.drawn`
// is what a board keeps. Real things of the engine's, so they can be moved and written in, and the engine is not needed to make them.
import { stripDiacritics } from '../base/fold.ts'
import type { Drawn, Point } from './shapes.ts'

/** Excalidraw's own palette: a pale ground, a full one and the ink that reads on both. */
export const HUE = { ink: ['#f8f9fa', '#e9ecef', '#1e1e1e'], blue: ['#e7f5ff', '#a5d8ff', '#1971c2'], green: ['#ebfbee', '#b2f2bb', '#2f9e44'], yellow: ['#fff9db', '#ffec99', '#f08c00'], red: ['#fff5f5', '#ffc9c9', '#e03131'], violet: ['#f3f0ff', '#d0bfff', '#6741d9'], teal: ['#e6fcf5', '#96f2d7', '#099268'], orange: ['#fff4e6', '#ffd8a8', '#e8590c'] } as const
export type Hue = keyof typeof HUE
const INK = '#1e1e1e', NONE = 'transparent', LINE = 1.35, DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
/** How wide each letter of the board's face is, in hundredths of its size. A letter with marks is as wide as without. */
const WIDE: Record<string, number> = Object.fromEntries(Object.entries({ 22: "'", 24: '!,.:;ij·’', 26: ' I|', 28: '/\\', 30: 'l', 32: '()[]', 34: 'Jf', 36: '`rt{}', 40: '"“”', 42: '-', 44: '?', 46: '*cz', 48: 's', 50: '_k–', 52: 'vxy', 54: 'Lae', 56: 'Fouơư', 58: 'Ebdghnpqđ', 60: '#$+0123456789<=>TYZ^~×', 62: 'S', 64: 'KP', 66: 'X', 68: 'BCR', 70: '&V…', 72: 'G', 74: 'ADNUĐƯ', 76: 'H', 78: 'OQƠ', 84: 'w', 86: 'Mm', 94: '%@', 100: '→', 110: 'W' }).flatMap(([wide, letters]) => [...letters].map((one) => [one, Number(wide)])))
const plain = (one: string) => (one in WIDE ? one : stripDiacritics(one).normalize('NFC'))
export const wideOf = (words: string, size: number) => [...words].reduce((sum, one) => sum + (WIDE[one] ?? WIDE[plain(one)] ?? 60), 0) * size / 100
const broken = (line: string, size: number, most: number): string[] => line.split(' ').reduce<string[]>((out, word) => { const last = out.at(-1); if (last !== undefined && wideOf(`${last} ${word}`, size) <= most) out[out.length - 1] = `${last} ${word}`; else out.push(word); return out }, [])
/** Words in lines that fit, each about as long as the others, so no word is left alone on the last. A line break written in them stays. */
export const fit = (words: string, size: number, most: number): string => words.split('\n').map((line) => { let best = broken(line, size, most); const many = best.length; for (let room = most - size / 4; many > 1 && room > 0; room -= size / 4) { const next = broken(line, size, room); if (next.length > many || next.some((one) => wideOf(one, size) > room)) break; best = next } return best.join('\n') }).join('\n')
/** The place of the nth thing in the order things lie on each other. */
export const placeOf = (n: number) => (n < 62 ? `a${DIGITS[n]}` : `b${DIGITS[Math.floor((n - 62) / 62)]}${DIGITS[(n - 62) % 62]}`)

export interface Look { fill?: string; stroke?: string; wide?: 1 | 2 | 4; dash?: 'dashed' | 'dotted'; round?: boolean; size?: number; ink?: string; align?: 'left' | 'center' | 'right'; top?: boolean; most?: number; turn?: number }
export interface Spot { id: string; x: number; y: number; w: number; h: number }
export class Pen {
  drawn: Drawn = {}
  private many = 0
  private name: string
  /** What the shapes are called by, where `t0` could be the name of something else there. */
  constructor(name = 't') { this.name = name }
  private add(type: string, x: number, y: number, width: number, height: number, look: Look, more: Record<string, unknown>): string {
    const n = this.many++, id = `${this.name}${n}`
    this.drawn[id] = { id, type, x, y, width, height, angle: look.turn ?? 0, strokeColor: look.stroke ?? INK, backgroundColor: look.fill ?? NONE, fillStyle: 'solid', strokeWidth: look.wide ?? 2, strokeStyle: look.dash ?? 'solid', roughness: 0, opacity: 100, groupIds: [], frameId: null, index: placeOf(n), roundness: null, seed: n + 1, version: 1, versionNonce: n + 1, isDeleted: false, boundElements: null, updated: 1, link: null, locked: false, ...more }
    return id
  }
  private tie(to: string, id: string, type: string) { const one = this.drawn[to]!; one.boundElements = [...((one.boundElements as unknown[] | null) ?? []), { id, type }] }
  words(x: number, y: number, words: string, look: Look = {}, within: string | null = null): Spot {
    const size = look.size ?? 20, text = look.most ? fit(words, size, look.most) : words, lines = text.split('\n'), w = Math.max(...lines.map((line) => wideOf(line, size))), h = lines.length * size * LINE, align = look.align ?? 'left', left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
    const id = this.add('text', left, y, w, h, { turn: look.turn, stroke: look.ink }, { text, originalText: words, fontSize: size, fontFamily: 6, textAlign: align, verticalAlign: within && !look.top ? 'middle' : 'top', containerId: within, autoResize: true, lineHeight: LINE })
    return { id, x: left, y, w, h }
  }
  private shape(type: string, x: number, y: number, w: number, h: number, words: string, look: Look, room: number): Spot {
    const id = this.add(type, x, y, w, h, look, { roundness: look.round === false || type === 'ellipse' ? null : { type: type === 'diamond' ? 2 : 3 } })
    if (words) {
      const size = look.size ?? 20, tall = fit(words, size, room).split('\n').length * size * LINE, align = look.align ?? 'center'
      const text = this.words(align === 'left' ? x + 18 : x + w / 2, look.top ? y + 14 : y + (h - tall) / 2, words, { ...look, size, align, most: room }, id)
      this.tie(id, text.id, 'text')
    }
    return { id, x, y, w, h }
  }
  box(x: number, y: number, w: number, h: number, words = '', look: Look = {}) { return this.shape('rectangle', x, y, w, h, words, look, w - 32) }
  round(x: number, y: number, w: number, h: number, words = '', look: Look = {}) { return this.shape('ellipse', x, y, w, h, words, look, w * .72) }
  diamond(x: number, y: number, w: number, h: number, words = '', look: Look = {}) { return this.shape('diamond', x, y, w, h, words, look, w * .56) }
  /** A note stuck on: a colour, no line around it. */
  note(x: number, y: number, words: string, hue: Hue, look: Look & { w?: number; h?: number } = {}) { return this.box(x, y, look.w ?? 200, look.h ?? 92, words, { fill: HUE[hue][1], stroke: NONE, size: 18, align: 'left', ...look }) }
  line(points: Point[], look: Look = {}, type: 'line' | 'arrow' | 'freedraw' = 'line', more: Record<string, unknown> = {}): string {
    const [x, y] = points[0]!, own = points.map(([a, b]): Point => [a - x, b - y]), xs = own.map(([a]) => a), ys = own.map(([, b]) => b)
    return this.add(type, x, y, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), look, { points: own, lastCommittedPoint: null, roundness: look.round ? { type: 2 } : null, ...(type === 'freedraw' ? { pressures: [], simulatePressure: true } : { startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: type === 'arrow' ? 'arrow' : null }), ...(type === 'arrow' ? { elbowed: false } : {}), ...more })
  }
  /** From one thing to another, tied to both, so it follows when they are moved. `by` are points on the way. */
  arrow(from: Spot, to: Spot, words = '', look: Look & { by?: Point[]; plain?: boolean } = {}): string {
    const middle = (one: Spot): Point => [one.x + one.w / 2, one.y + one.h / 2], by = look.by ?? [], gap = 8
    const edge = (one: Spot, aim: Point): Point => { const [cx, cy] = middle(one), dx = aim[0] - cx, dy = aim[1] - cy, kind = this.drawn[one.id]!.type, a = one.w / 2, b = one.h / 2, part = kind === 'ellipse' ? 1 / Math.hypot(dx / a, dy / b) : kind === 'diamond' ? 1 / (Math.abs(dx) / a + Math.abs(dy) / b) : 1 / Math.max(Math.abs(dx) / a, Math.abs(dy) / b), long = Math.hypot(dx, dy); return [cx + dx * (part + gap / long), cy + dy * (part + gap / long)] }
    const start = edge(from, by[0] ?? middle(to)), end = edge(to, by.at(-1) ?? middle(from)), points = [start, ...by, end]
    const id = this.line(points, { round: by.length > 0, ...look }, look.plain ? 'line' : 'arrow', { startBinding: { elementId: from.id, focus: 0, gap }, endBinding: { elementId: to.id, focus: 0, gap } })
    if (!look.plain) { this.tie(from.id, id, 'arrow'); this.tie(to.id, id, 'arrow') }
    if (words) { const [mx, my] = by.length ? by[Math.floor(by.length / 2)]! : [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2], size = look.size ?? 18, text = this.words(mx, my - size * LINE / 2, words, { size, align: 'center', ink: look.ink ?? look.stroke }, id); this.tie(id, text.id, 'text') }
    return id
  }
}
