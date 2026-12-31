// origin: siso build. Coordinates are in hundredths of half a sheet. The waterline is y=0.
import { step } from '../base/sky/paint.ts'
import type { Hour } from '../base/sky/plates.ts'

type Ink = CanvasRenderingContext2D
type Point = [number, number]
const mix = (a: number, b: number, f: number) => a + (b - a) * f
function cut(c: Ink, colour: string | CanvasGradient, ...points: Point[]) {
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  c.closePath()
  c.fillStyle = colour
  c.fill()
}
function wash(c: Ink, x: number, y: number, dx: number, dy: number, ...colours: string[]) {
  const g = c.createLinearGradient(x, y, x + dx, y + dy)
  colours.forEach((colour, i) => g.addColorStop(i / (colours.length - 1), colour))
  return g
}
function oval(c: Ink, colour: string, x: number, y: number, w: number, h: number) {
  c.beginPath()
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  c.fillStyle = colour
  c.fill()
}
const night = (hour: Hour) => ['predawn', 'night', 'dusk'].includes(hour)
export interface Paper {
  hour: Hour
  flag: string
  air: boolean
  lookout: boolean
}
function passenger(c: Ink, dark: boolean, lookout: boolean) {
  if (lookout) {
    // The lookout is a field mouse with an unnecessarily long brass telescope.
    cut(c, '#79503f', [30, -20], [31, -57], [48, -49], [52, -21])
    oval(c, '#704538', 34, -64, 10, 10)
    oval(c, '#eea987', 34, -64, 7, 7)
    oval(c, '#ac7250', 42, -54, 13, 12)
    cut(c, '#d99767', [42, -63], [61, -52], [41, -44])
    oval(c, '#402534', 59, -52, 2, 2)
    oval(c, '#231d23', 47, -57, 2.2, 2.2)
    cut(c, '#c03d29', [30, -45], [49, -48], [48, -43], [28, -39])
  }
  if (!dark && lookout) {
    cut(c, '#593934', [49, -59], [80, -70], [82, -61], [50, -55])
    cut(c, '#efac46', [49, -60], [80, -71], [81, -67], [49, -57])
    cut(c, '#d88b39', [76, -72], [83, -74], [86, -61], [80, -59])
    oval(c, '#c18963', 59, -55, 4, 4)
  } else if (dark) {
    cut(c, '#69382b', [54, -58], [67, -65], [79, -58], [78, -36], [55, -36])
    cut(c, '#ff9c32', [56, -56], [76, -56], [75, -39], [57, -39])
    cut(c, '#fff6ab', [60, -55], [71, -55], [70, -40], [61, -40])
  }
}
function lantern(c: Ink, flag: string) {
  cut(c, '#9a422b', [-35, -113], [35, -113], [44, -80], [29, -18], [-29, -18], [-44, -80])
  cut(c, wash(c, 0, -110, 0, 90, '#d45429', '#ffae42', '#fff0a2'), [-32, -110], [31, -110], [37, -80], [24, -21], [-24, -21], [-39, -80])
  cut(c, '#fff4bd', [-16, -21], [0, -67], [15, -21])
  cut(c, flag, [-2, -19], [9, -19], [4, 0], [-6, -6])
}
function rig(c: Ink, { flag, hour, lookout }: Paper) {
  cut(c, '#603f36', [-3, -93], [-3, -133], [1, -133], [1, -92])
  cut(c, '#652f2a', [-2, -130], [-42, -124], [-5, -110])
  cut(c, flag, [-2, -133], [-45, -126], [-2, -114])
  cut(c, '#ffffff80', [-2, -133], [-45, -126], [-2, -130])
  c.save()
  c.translate(0, -10)
  c.scale(1.14, 1.14)
  passenger(c, night(hour), lookout)
  c.restore()
}
/** Rotate the two upper corners around their diagonal creases. A point at (-100,-100)
 * ends at (0,0). Its distance from the crease stays constant in 3D. */
function corner(c: Ink, side: number, angle: number, front: HTMLCanvasElement) {
  const z = Math.sin(angle) * 70.71,
    a = -50 - 50 * Math.cos(angle)
  const p = 360 / (360 - z),
    tip: Point = [-side * a * p, a * p - z * 0.36]
  const hinge: Point = [100 * side, 0],
    peak: Point = [0, -100]
  if (angle > 0) {
    cut(c, '#4d261635', peak, hinge, [tip[0] + z * 0.09, tip[1] + z * 0.27])
  }
  c.save()
  cut(c, side < 0 ? '#e3b67e' : '#ad6949', peak, hinge, tip)
  c.clip()
  if (angle < Math.PI / 2) {
    // Affine texture coordinates for the rotating triangle. The checkmark
    // and ink printed across the crease turn away with that corner.
    c.translate(0, -100)
    const ax = tip[0] / (100 * side),
      ay = (tip[1] + 100) / (100 * side)
    c.transform(ax, ay, side * (1 - ax), 1 - side * ay, 0, 0)
    c.drawImage(front, -100, 0, 200, 148)
    c.fillStyle = 'rgba(99,57,34,' + Math.sin(angle) * 0.24 + ')'
    c.fillRect(-100, 0, 200, 148)
  } else {
    c.fillStyle = wash(c, 0, -98, side * 69, 62, side < 0 ? '#fff0cc' : '#ad714d', side < 0 ? '#e5b77e' : '#ebc993')
    c.fillRect(-120, -120, 240, 200)
  }
  c.restore()
  cut(c, '#fffae598', peak, hinge, [hinge[0] - 1.2 * side, 0])
}
function stock(label: string, from: Start) {
  const canvas = document.createElement('canvas')
  canvas.width = from.w * 2
  canvas.height = from.h * 2
  const c = canvas.getContext('2d')!
  c.scale(2, 2)
  c.fillStyle = wash(c, 0, 0, from.w, from.h, '#fffcf1', '#fff2d9', '#fff9e9')
  c.fillRect(0, 0, from.w, from.h)
  const y = from.h / 2
  c.fillStyle = '#302b28'
  c.font = from.font ?? getComputedStyle(document.body).font
  if (from.spacing && from.spacing !== 'normal') c.letterSpacing = from.spacing
  c.textBaseline = 'middle'
  const start = Math.min(from.w / 3, Math.max(32, from.indent ?? 40))
  let text = label
  while (text.length && c.measureText(text).width > from.w - start - 16) text = text.slice(0, -1)
  c.fillText(text === label ? text : text + '…', start, y)
  oval(c, '#367156', 19, y, 10, 10)
  c.strokeStyle = '#fff8d8'
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(14, y)
  c.lineTo(18, y + 4)
  c.lineTo(24, y - 4)
  c.stroke()
  return canvas
}
/** The third hinge lies along the bottom. The two lips open apart at the bow. */
function sheet(c: Ink, progress: number, front: HTMLCanvasElement) {
  const a = step(0, 0.43, progress),
    b = step(0.24, 0.69, progress),
    d = step(0.58, 1, progress)
  const y = Math.cos(d * Math.PI) * 48,
    z = Math.sin(d * Math.PI) * 48
  c.save()
  cut(c, '#fff4dc', [-100, 0], [0, -100], [100, 0])
  c.clip()
  c.drawImage(front, -100, -100, 200, 148)
  c.restore()
  corner(c, -1, a * Math.PI, front)
  corner(c, 1, b * Math.PI, front)
  const end = 100 + z * 0.35
  cut(
    c,
    wash(c, 0, 0, 0, y || 1, d < 0.5 ? '#f9ebce' : '#c79462', d < 0.5 ? '#fff8e9' : '#fff1ce'),
    [-100 + 42 * d, 0],
    [100 - 42 * d, 0],
    [end, y - z * 0.24],
    [0, y + 24 * d],
    [-end, y - z * 0.24],
  )
  if (d > 0.5) cut(c, '#fff1d5', [-end, y - z * 0.24], [0, y + 24 * d], [37, 0], [-63, 0])
}
function hull(c: Ink, paper: Paper) {
  const dark = night(paper.hour),
    warm = ['sunset', 'sunrise', 'afternoon'].includes(paper.hour)
  const lit = dark ? '#ffdd94' : '#fff9df',
    shade = dark ? '#706585' : warm ? '#bc7451' : '#9e887a'
  rig(c, paper)
  cut(c, '#794335', [-100, -48], [0, -39], [100, -48], [55, 0], [-58, 0])
  cut(c, wash(c, -40, -76, 10, 60, lit, dark ? '#bd8062' : '#e6bf91'), [-75, -22], [-2, -101], [8, -19])
  cut(c, wash(c, 2, -70, 36, 34, shade, dark ? '#e69746' : '#edc395'), [-2, -101], [66, -25], [0, -16])
  cut(c, '#fff7d2', [-3, -100], [1, -20], [-5, -40])
  cut(c, '#482b2a70', [-92, -43], [0, -30], [94, -45], [49, -1], [-55, -1])
  cut(c, wash(c, -3, -34, 8, 38, lit, dark ? '#b17855' : '#d5ac84'), [-100, -48], [8, -24], [60, 0], [-57, 0])
  cut(c, '#653b3266', [-39, -2], [0, -24], [60, 0])
  cut(c, wash(c, 20, -33, 10, 32, dark ? '#fac26d' : '#fff3d0', shade), [-27, 0], [5, -25], [100, -48], [56, 0])
  cut(c, lit, [-100, -48], [4, -25], [-92, -43])
  cut(c, lit, [0, -22], [100, -48], [94, -43])
  if (!paper.lookout) {
    // A thin second layer of dyed stock along the gunwale.
    c.globalAlpha = 0.64
    cut(c, paper.flag, [-94, -43], [-12, -24], [-20, -21], [-88, -37])
    cut(c, paper.flag, [4, -21], [94, -43], [87, -36], [0, -18])
    c.globalAlpha = 1
  }
  cut(c, '#623b3477', [-58, -4], [57, -2], [56, 0], [-57, 0])
}
/** Printed once at high resolution. A little tooth to the stock, fixed to the paper as it moves. */
export function print(paper: Paper) {
  const canvas = document.createElement('canvas')
  canvas.width = 400
  canvas.height = 280
  const c = canvas.getContext('2d')!
  c.setTransform(2, 0, 0, 2, 200, 280)
  if (paper.air) lantern(c, paper.flag)
  else hull(c, paper)
  const pixels = c.getImageData(0, 0, 400, 280),
    data = pixels.data
  let seed = 1
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647
    const grain = (seed / 2147483647 - 0.5) * 50
    for (let j = i; j < i + 3; j++) data[j] = data[j]! + grain
  }
  c.putImageData(pixels, 0, 0)
  return canvas
}

export function cast(c: Ink, sprite: HTMLCanvasElement, width: number, dark: boolean, air: boolean) {
  const h = width * 0.7
  if (!air) {
    // A broken reflection, displaced a little more with each strip.
    for (let i = 0; i < 14; i++) {
      c.globalAlpha = (0.42 - i * 0.029) * (i % 3 === 1 ? 0.46 : 1)
      c.drawImage(sprite, 0, 260 - 20 * i, 400, 20, -width / 2 + Math.sin(i * 5) * i * 0.23, (i * h) / 24, width, h / 24)
    }
    c.globalAlpha = 1
    oval(c, '#1515288c', 0, 1, width * 0.39, 2)
    for (const s of [-1, 1]) oval(c, '#ffefc5b8', s * width * 0.37, 1, width * 0.12, 0.58)
    if (dark) for (let i = 0; i < Math.min(7, width / 7); i++) oval(c, '#ffc555b8', width * 0.31 + Math.sin(i * 4) * 2, 3 + i * 2, 4 - i * 0.53, 0.68)
  }
  c.drawImage(sprite, -width / 2, -h, width, h)
}

export interface Start {
  font?: string
  indent?: number
  spacing?: string
  x: number
  y: number
  w: number
  h: number
}
/** A small moving canvas sits over the page only during the crossing. Reversing the
 * same timeline on Undo returns the words to the very same creases. */
export function fly(from: Start, to: Start, sprite: HTMLCanvasElement, label: string, reverse: boolean, done: () => void) {
  const canvas = document.createElement('canvas'),
    c = canvas.getContext('2d')!
  const size = Math.ceil(from.w * 1.3 + 44),
    front = stock(label, from)
  canvas.width = canvas.height = size * 2
  canvas.style.cssText = 'position:fixed;top:0;left:0;z-index:100;pointer-events:none;width:' + size + 'px;height:' + size + 'px'
  canvas.ariaHidden = 'true'
  document.body.append(canvas)
  const start = performance.now()
  let frame = 0
  function move(now: number) {
    const t = Math.max(0, Math.min(1, (now - start) / 940)),
      p = reverse ? 1 - t : t
    const fold = Math.min(1, p / 0.65),
      sail = step(0.51, 1, p),
      lift = step(0.05, 0.56, p)
    const x = mix(from.x, to.x, sail) + Math.sin(p * Math.PI) * 18
    const y = mix(from.y, to.y, sail) - Math.sin(p * Math.PI) * Math.min(76, Math.abs(from.y - to.y) * 0.27)
    canvas.style.transform = 'translate3d(' + (x - size / 2) + 'px,' + (y - size / 2) + 'px,0)'
    c.resetTransform()
    c.globalAlpha = 1
    c.clearRect(0, 0, size * 2, size * 2)
    c.translate(size, size)
    c.scale(2, 2)
    const w = mix(mix(from.w, 153, lift), to.w, sail),
      h = mix(from.h, 112, lift)
    c.rotate(-0.13 * Math.sin(2 * Math.PI * p))
    c.scale(w / 200, mix(h / 148, to.w / 200, sail))
    c.translate(0, 26 * (1 - lift))
    // Cast the silhouette of the turning corners, too.
    c.save()
    c.translate(2, 8)
    c.globalAlpha = 0.15 * (1 - sail)
    const left = step(0, 0.43, fold),
      right = step(0.24, 0.69, fold),
      tuck = step(0.58, 1, fold)
    cut(
      c,
      '#36201c',
      [0, -100],
      [100, -100 + 100 * right],
      [100, 0],
      [100 - 42 * tuck, 48 * (1 - tuck)],
      [-100 + 42 * tuck, 48 * (1 - tuck)],
      [-100, 0],
      [-100, -100 + 100 * left],
    )
    c.restore()
    const printed = step(0.85, 1, fold)
    if (printed < 1) sheet(c, fold, front)
    c.globalAlpha = printed
    c.drawImage(sprite, -100, -140, 200, 140)
    if (t < 1) frame = requestAnimationFrame(move)
    else {
      canvas.remove()
      done()
    }
  }
  frame = requestAnimationFrame(move)
  return () => {
    cancelAnimationFrame(frame)
    canvas.remove()
  }
}
