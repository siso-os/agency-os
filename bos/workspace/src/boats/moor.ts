// origin: siso build. Coordinates are fractions of the lake painting.
// The window and the broken reflection both belong to the painting itself.
import { print, cast } from './paper.ts'
import { pennant } from './water.ts'
import type { Boat } from './fleet.ts'

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))
function load(src: string) {
  const image = new Image()
  image.src = src
  return image.decode().then(() => image)
}
function unlit(dusk: HTMLImageElement) {
  const sheet = document.createElement('canvas')
  const w = (sheet.width = dusk.naturalWidth),
    h = (sheet.height = dusk.naturalHeight)
  const ink = sheet.getContext('2d')!
  ink.drawImage(dusk, 0, 0)
  const x = Math.floor(w * 0.903),
    y = Math.floor(h * 0.658)
  const area = ink.getImageData(x, y, Math.ceil(w * 0.06), Math.ceil(h * 0.23))
  for (let i = 0; i < area.data.length; i += 4) {
    const r = area.data[i]!,
      g = area.data[i + 1]!,
      b = area.data[i + 2]!
    const warmth = smooth((r - b + 10) / 48)
    const light = clamp((r + g + b) / 610)
    const shade = [9 + light * 22, 18 + light * 23, 38 + light * 27]
    for (let j = 0; j < 3; j++) area.data[i + j] = area.data[i + j]! * (1 - warmth) + shade[j]! * warmth
  }
  ink.putImageData(area, x, y)
  return sheet
}

export async function prepare(near: string, dusk: string, air: boolean, fleet: Boat[]) {
  const [sky, evening] = await Promise.all([load(near), load(dusk)])
  const dark = air ? evening : unlit(evening)
  const prints = new Map<string, HTMLCanvasElement>()
  const boats = fleet.map((b, i) => {
    const flag = pennant(b.who),
      lookout = i === 0,
      key = flag + lookout
    if (!prints.has(key)) prints.set(key, print({ hour: 'dusk', air, flag, lookout }))
    return prints.get(key)!
  })
  return (canvas: HTMLCanvasElement, title: HTMLElement, note: HTMLElement, ms: number) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, devicePixelRatio)
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    const c = canvas.getContext('2d')!
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    const scale = Math.max(w / evening.naturalWidth, h / evening.naturalHeight)
    const width = evening.naturalWidth * scale,
      height = evening.naturalHeight * scale
    const left = air ? (w - width) * 0.73 : Math.max(w - width, Math.min(0, w * 0.78 - width * 0.934))
    const top = (h - height) * 0.55
    const lightAt = boats.length ? 5190 : 2950
    const lamp = smooth((ms - lightAt) / 530)
    const twilight = smooth(ms / 1750)
    c.globalAlpha = 1
    if (twilight < 1) c.drawImage(sky, left, top, width, height)
    c.globalAlpha = twilight
    c.drawImage(dark, left, top, width, height)
    if (lamp && !air) {
      c.globalAlpha = lamp
      c.drawImage(evening, left, top, width, height)
      const x = left + width * 0.934,
        y = top + height * 0.696
      // The outer edge meets the eaves. Offset its centre downwards so
      // the light falls across the boards and fades before the sky.
      const gold = c.createRadialGradient(x, y, 0, x, y + height * 0.048, height * 0.076)
      gold.addColorStop(0, '#ffdb7980')
      gold.addColorStop(1, '#ff983200')
      c.fillStyle = gold
      c.fillRect(x - height * 0.08, y - height * 0.03, height * 0.16, height * 0.16)
    }
    c.globalAlpha = 1
    const shade = c.createLinearGradient(0, 0, 0, h * 0.58)
    shade.addColorStop(0, '#08162d70')
    shade.addColorStop(1, '#08162d00')
    c.fillStyle = shade
    c.fillRect(0, 0, w, h * 0.58)
    if (!air) {
      const pane = left + width * 0.934
      // Thin shifting highlights follow the window down the water.
      for (let i = 0; i < 24; i++) {
        const a = Math.sin(i * 8 + ms * 0.0023),
          y = top + height * (0.785 + i * 0.0038)
        c.fillStyle = 'rgba(255,208,124,' + lamp * (0.19 + 0.14 * a) + ')'
        c.fillRect(pane + (a * 0.016 - 0.012) * h, y, h * (0.025 + 0.014 * a), 1)
      }
    }
    const gap = Math.min(1100, 3350 / Math.max(1, boats.length - 1))
    const first = boats.length === 1 ? 1450 : 600
    const current = Math.floor((ms - first) / gap)
    const active = fleet[current]
    const label = active?.title ?? ''
    if (title.textContent !== label) {
      title.textContent = label
      title.style.fontSize = ''
      let size = parseFloat(getComputedStyle(title).fontSize)
      while (title.offsetHeight > size * 2.4 && size > 2) {
        size -= 1
        title.style.fontSize = size + 'px'
      }
    }
    const age = ms - first - current * gap
    title.style.opacity = String(active ? Math.min(smooth(age / 105), smooth((gap - age) / 150)) : 0)
    const spots = [
      [0.63, 0.795, 1],
      [0.43, 0.823, 0.83],
      [0.23, 0.79, 0.68],
      [0.7, 0.87, 0.74],
      [0.32, 0.887, 0.9],
      [0.135, 0.856, 0.54],
      [0.525, 0.91, 0.62],
    ] as const
    for (const [i, sprite] of boats.entries()) {
      const u = clamp((ms - first - i * gap) / 1190)
      if (!u) continue
      const phase = ms * 0.0024 + i * 17,
        ease = 1 - (1 - u) ** 2.35
      const [x, y, size] = spots[i]!
      const beam = Math.min(96, w * 0.22) * size
      const dock = left + width * 0.934
      const target = air ? w * (0.2 + ((i * 0.38) % 0.66)) : dock + (x - 0.78) * Math.min(w, h * 1.15)
      const waterline = air ? h * (0.58 + (i % 4) * 0.092) : top + height * y
      const px = air ? target + Math.sin(phase * 0.7) * 12 : -beam + (target + beam) * ease
      const py = waterline + (air ? -h * 0.56 * (1 - ease) : h * 0.032 * Math.sin(u * Math.PI)) + Math.sin(phase) * (air ? 4 : 1.6)
      c.save()
      c.translate(px, py)
      c.rotate((air ? 0.065 : 0.029) * Math.sin(phase))
      cast(c, sprite, beam, true, air)
      c.restore()
    }
    note.style.opacity = String(smooth((ms - lightAt - 100) / 520))
  }
}
