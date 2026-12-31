// origin: siso build. The living lake on one canvas. It is painted when the page opens, when the minute turns and when the size or the look
// changes, and stands still in between. The app keeps this one canvas: Home puts it in its place and it is there with its picture in the
// same frame. No React here, so a plain page can run it too.
import { skyOf, type Sky } from './hour.ts'
import { dayAt, labOf, lampsAt, lightAt, besideWords, moonAlong, narrowIn, seenIn, spotIn, sunAlong, type Seen } from './paint.ts'
import type { Rgb } from './by-clock.ts'
import { mixOf, sheetsOf, type Mix } from './plates.ts'
import { FRAG, VERT, WORDS } from './shader.ts'
import type { World } from './worlds.ts'

export interface Wearing { zone: string; /** Red, green, blue of the house's first colour, worn as `HOUSE_IN_PICTURE` says; left out, the painting keeps its own. */ brand?: Rgb; dark: boolean }
/** Left, top, right and bottom of some words on the picture, each of 0 to 1. `box`: no words, but it hides the sun: the search with all under it, and the bar at the top. */
export type Said = readonly [left: number, top: number, right: number, bottom: number, box?: true]
export interface Shown extends Wearing { at: number; world: World; /** `object-position` of the picture, 0 to 1. */ spot: readonly [number, number]; /** Where words stand on it now. The picture is kept dark under them. Left out, nothing is written on it and it is shown as it is painted. */ words?: () => readonly Said[] }
const DENSE = 2, MINUTE = 60_000, LAMPS = 3
/** On the first open of the day the sun comes from where it stood so long ago. */
const GLIDE = 80 * MINUTE

/** Pictures on their way and pictures that are here, by address. */
const held = new Map<string, HTMLImageElement | Promise<void>>()
function fetchOf(url: string, told: () => void): HTMLImageElement | undefined {
  const had = held.get(url)
  if (had instanceof HTMLImageElement) return had
  if (had) { void had.then(told); return }
  const picture = new Image(); picture.decoding = 'async'; picture.src = url
  const wait = picture.decode().then(() => { held.set(url, picture) }, () => { held.delete(url) })
  held.set(url, wait); void wait.then(told)
}

export class Lake {
  readonly canvas = document.createElement('canvas')
  private g: WebGLRenderingContext; private program!: WebGLProgram; private places = new Map<string, WebGLUniformLocation | null>()
  private sheets = new Map<string, WebGLTexture>(); private shown?: Shown; private frame = 0
  private size = new ResizeObserver(() => this.paint())
  /** Told each time there is a new picture, or that it is gone. `foot`: its colours in a row, left to right, at the height where the tab of the page ends. */
  told?: (painted: boolean, foot?: string) => void
  painted = false

  constructor() {
    const g = this.canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: true })
    if (!g || (g.getShaderPrecisionFormat(g.FRAGMENT_SHADER, g.HIGH_FLOAT)?.precision ?? 0) < 20) throw new Error('no webgl')
    this.g = g; this.set()
    this.canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); this.sheets.clear(); this.painted = false; this.told?.(false) })
    this.canvas.addEventListener('webglcontextrestored', () => { this.set(); this.paint() })
    this.size.observe(this.canvas)
  }
  private set() {
    const { g } = this, program = g.createProgram()!
    for (const [kind, source] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]] as const) { const one = g.createShader(kind)!; g.shaderSource(one, source); g.compileShader(one); g.attachShader(program, one); g.deleteShader(one) }
    g.bindAttribLocation(program, 0, 'a'); g.linkProgram(program)
    if (!g.getProgramParameter(program, g.LINK_STATUS)) throw new Error(`sky: ${g.getProgramInfoLog(program)}`)
    g.useProgram(program); this.program = program; this.places.clear()
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW)
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0)
    ;(['u_near', 'u_far', 'u_land', 'u_lamps'] as const).forEach((name, unit) => g.uniform1i(this.u(name), unit))
  }
  private u(name: string) { let one = this.places.get(name); if (one === undefined) this.places.set(name, one = this.g.getUniformLocation(this.program, name)); return one }
  private put(url: string, unit: number): boolean {
    const { g } = this, had = this.sheets.get(url)
    if (had) { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, had); return true }
    const picture = fetchOf(url, () => this.paint())
    if (!picture) return false
    const texture = g.createTexture()!; this.sheets.set(url, texture)
    g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, texture)
    for (const [what, how] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]] as const) g.texParameteri(g.TEXTURE_2D, what, how)
    g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, unit === LAMPS)
    const form = unit === LAMPS ? g.RGBA : g.RGB; g.texImage2D(g.TEXTURE_2D, 0, form, form, g.UNSIGNED_BYTE, picture)
    return true
  }
  /** Shows this from now on. With `glide`, and once its paintings are here, the sun travels to its place. */
  show(next: Shown, glide = false) { this.shown = next; if (glide) this.glide(); else this.paint() }
  /** The words moved, and nothing else did. */
  again() { if (this.painted) this.paint() }
  private glide() {
    cancelAnimationFrame(this.frame); let began = 0
    const go = (now: number) => {
      const here = this.paint(began ? 1 - (now - began) / 1200 : 1)
      if (here && !began) began = now
      this.frame = !began || now - began < 1200 ? requestAnimationFrame(go) : 0
      if (!this.frame) this.paint()
    }
    this.frame = requestAnimationFrame(go)
  }
  /** `away`: how much of the way of the sun is still to go, 1 to 0. Says whether there was all it needs. */
  private paint(away = 0): boolean {
    const { shown, canvas, g } = this, { clientWidth: wide, clientHeight: high } = canvas
    if (!shown || !wide || !high || g.isContextLost() || (this.frame && !away)) return false
    const sky = skyOf(shown.at, shown.zone), mix = mixOf(sky, shown.at), { needs, lamps } = sheetsOf(shown.world, mix, lampsAt(sky.sun.height) > 0)
    // All three are asked for at once, and the picture before stays until they are here.
    const ready = needs.map((url, unit) => this.put(url, unit)).every(Boolean)
    if (!ready) return false
    // The lamps are not waited for: they go on when their sheet is here.
    const on = !!lamps && this.put(lamps, LAMPS), kept: readonly (string | undefined)[] = [...needs, lamps]
    const dense = Math.min(devicePixelRatio || 1, DENSE), w = Math.round(wide * dense), h = Math.round(high * dense)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; g.viewport(0, 0, w, h) }
    const left = Math.min(1, Math.max(0, away)) ** 3
    this.lay(seenIn(wide, high, shown.spot), sky, mix, shown, left, on)
    // A day has eight paintings. The chip keeps the two that are shown and the mask.
    for (const [url, texture] of this.sheets) if (!kept.includes(url)) { g.deleteTexture(texture); this.sheets.delete(url) }
    // It is seen from its first frame, so the way of the sun is too. The tab needs its colours once.
    if (!this.painted || !away) this.told?.(true, this.foot(dense))
    this.painted = true
    return true
  }
  private lay(seen: Seen, sky: Sky, mix: Mix, { at, zone, brand, dark, world, words }: Shown, left: number, lamps: boolean) {
    const { g } = this, then = at - left * GLIDE, body = left ? skyOf(then, zone) : sky, light = lightAt(body), lab = brand && labOf(brand), narrow = narrowIn(seen), all = words?.() ?? [], said = all.filter((one) => !one[4]).slice(0, WORDS)
    const f = (name: string, ...v: number[]) => { const to = this.u(name); if (v.length === 1) g.uniform1f(to, v[0]!); else if (v.length === 2) g.uniform2f(to, v[0]!, v[1]!); else if (v.length === 3) g.uniform3f(to, v[0]!, v[1]!, v[2]!); else g.uniform4f(to, v[0]!, v[1]!, v[2]!, v[3]!) }
    const turn = sky.phase * Math.PI * 2, side = sky.north ? -1 : 1
    f('u_seen', seen.x, seen.y, seen.w, seen.h); f('u_px', seen.w / this.canvas.width, seen.h / this.canvas.height); f('u_share', mix.share); f('u_dew', (mix.near === 'morning' ? 1 - mix.share : 0) + (mix.far === 'morning' ? mix.share : 0))
    f('u_brand', ...(lab ?? [0, 0, 0]))
    const clear = Math.max(0, ...said.map(([, , end]) => end)), spot = (along: number, height: number) => { const at = spotIn(seen, along, height, world.ridge, clear); return height > 0 ? besideWords(at, seen, all) : at }
    f('u_sun', ...spot(sunAlong(body, then), body.sun.height)); f('u_moon', ...spot(moonAlong(body), body.moon.height)); f('u_sunny', ...light.sun)
    f('u_up', light.up); f('u_low', light.low); f('u_moonly', light.moon); f('u_stars', light.stars); f('u_dark', dark ? 1 : 0); f('u_narrow', narrow ? 1 : 0); f('u_said', words ? 1 : 0); f('u_day', dayAt(body, then))
    f('u_phase', Math.sin(turn) * side, -Math.cos(turn), Math.sqrt(sky.lit), .9075)
    f('u_lit', lamps ? lampsAt(sky.sun.height) : 0); f('u_shore', world.shore ?? 2); f('u_ridge', world.ridge); f('u_hard', world.near); f('u_shape', this.canvas.width / this.canvas.height)
    g.uniform4fv(this.u('u_words'), new Float32Array(Array.from({ length: WORDS }, (_, n) => { const [left, top, right, foot] = said[n] ?? [9, 9, 9, 9]; return [left, top, right, foot] }).flat()))
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4)
  }
  /** The picture 37 px down, where the tab of the page ends, as one line of colour from left to right. */
  private foot(dense: number): string {
    const { g, canvas } = this, wide = canvas.width, row = new Uint8Array(wide * 4), many = 16, part = Math.floor(wide / many)
    g.readPixels(0, Math.max(0, canvas.height - Math.round(37 * dense)), wide, 1, g.RGBA, g.UNSIGNED_BYTE, row)
    const at = (n: number) => { const sum = [0, 0, 0]; for (let x = n * part; x < (n + 1) * part; x++) for (const c of [0, 1, 2]) sum[c]! += row[x * 4 + c]!; return `rgb(${sum.map((v) => Math.round(v / part)).join(' ')}) ${((n + .5) / many * 100).toFixed(1)}%` }
    return `linear-gradient(90deg, ${Array.from({ length: many }, (_, n) => at(n)).join(', ')})`
  }
}

let kept: Lake | null | undefined
/** The one canvas of this window. Nothing where the browser cannot draw it. */
export function lakeOf(): Lake | null {
  if (kept === undefined) try { kept = new Lake() } catch { kept = null }
  return kept
}
/** Tests begin with none. */
export const forgetLake = () => { kept = undefined }
