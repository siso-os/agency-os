// origin: siso build. Saves a room as a 1080px-wide PNG picture: the wall in its current light, each standing thing at its place and scale
// with a soft shadow, the shop's logo and name, the list of things with prices, the sum (never cut), and the day. The pure layout helpers live
// here and are unit-tested; `pictureLive` names nothing outside itself so `base/spoken.ts` can send it directly to the page.

export interface PicturePiece {
  id: string
  name: string
  brand?: string | null
  price: string
  /** Horizontal centre in % of the room width (0–100). */
  x: number
  /** Distance above the floor in % of the room height (0–100). */
  y?: number
  hangs?: boolean
  wall?: boolean
  /** A lamp: it shines when the lights are on. */
  glows?: boolean
  /** Width in cm of the wall. */
  wide: number
  /** Natural width / height aspect ratio of the photo or cutout. */
  shape?: number
  /** Crop region [left, top, w, h] in % when not using a transparent cutout. */
  cut?: [number, number, number, number]
  /** True when `src` is a transparent cutout of the thing alone. */
  alone?: boolean
  src?: string | null
}

export interface PictureData {
  id: string
  title: string
  shop: string
  logo?: string | null
  logoWide?: number
  across: number
  worktop?: boolean
  lang: string
  total: string
  totalLabel: string
  countLabel: string
  emptyLabel: string
  dateLabel: string
  items: PicturePiece[]
  wall?: { day?: string | null; evening?: string | null; night?: string | null }
}

export interface PlacedPiece {
  id: string
  name: string
  x: number
  y: number
  w: number
  h: number
  footX: number
  footY: number
  shadowHalf: number
  hangs: boolean
  wall: boolean
  glows: boolean
  crop: [number, number, number, number] | null
  alone: boolean
  src: string | null
}

export interface FittedRow {
  stacked: boolean
  labelLines: string[]
  valueText: string
}

export const PICTURE_W = 1080
export const PICTURE_ROOM_H = Math.round((PICTURE_W * 885) / 1440)
export const PICTURE_SIDE = 56

/** Compute where each piece lands on the 1080px canvas, matching desktop `.rm-scene` geometry. */
export function placePieces(
  items: readonly PicturePiece[],
  across: number,
  width = 1080,
  roomH = Math.round((width * 885) / 1440),
): PlacedPiece[] {
  const safeAcross = across > 0 ? across : 100
  const cm = width / safeAcross
  const hangTop = Math.round((60 * width) / 1440)
  return items.map((piece) => {
    const w = Math.max(0, piece.wide * cm)
    const shape = piece.shape && piece.shape > 0 ? piece.shape : 1
    const crop = !piece.alone && piece.cut && piece.cut[2] > 0 && piece.cut[3] > 0 ? piece.cut : null
    const aspect = crop ? (crop[2] * shape) / crop[3] : shape
    const h = aspect > 0 ? w / aspect : w
    const footX = (piece.x / 100) * width
    const x = footX - w / 2
    const hangs = !!piece.hangs
    const wall = !!(piece.wall || hangs)
    const footY = hangs ? hangTop : roomH * (1 - (piece.y ?? 0) / 100)
    const y = hangs ? hangTop : footY - h
    const shadowHalf = wall ? 0 : w * 0.56
    return {
      id: piece.id,
      name: piece.name,
      x,
      y,
      w,
      h,
      footX,
      footY,
      shadowHalf,
      hangs,
      wall,
      glows: !!piece.glows,
      crop,
      alone: !!piece.alone,
      src: piece.src ?? null,
    }
  })
}

/** Break text into lines that fit `maxWidth`, splitting a single overlong word only when it cannot fit on its own line. */
export function wrapLines(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const limit = Math.max(1, maxWidth)
  const words = clean.split(' ')
  const lines: string[] = []
  let line = ''

  const pushLong = (word: string) => {
    let chunk = ''
    for (const ch of Array.from(word)) {
      const next = chunk + ch
      if (chunk && measure(next) > limit) {
        lines.push(chunk)
        chunk = ch
      } else {
        chunk = next
      }
    }
    if (chunk) line = chunk
  }

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (measure(candidate) <= limit) {
      line = candidate
      continue
    }
    if (line) {
      lines.push(line)
      line = ''
    }
    if (measure(word) <= limit) line = word
    else pushLong(word)
  }
  if (line) lines.push(line)
  return lines
}

/** Lay out a label + money value row so the value (price or sum) is NEVER cut. Stacks when space beside the value is too narrow. */
export function fitMoneyRow(
  label: string,
  value: string,
  maxWidth: number,
  gap: number,
  measureLabel: (s: string) => number,
  measureValue: (s: string) => number,
  wrap: typeof wrapLines = wrapLines,
): FittedRow {
  const valueW = measureValue(value)
  const roomForLabel = maxWidth - valueW - gap
  if (roomForLabel >= Math.max(160, maxWidth * 0.32)) {
    return { stacked: false, labelLines: wrap(label, roomForLabel, measureLabel), valueText: value }
  }
  return { stacked: true, labelLines: wrap(label, maxWidth, measureLabel), valueText: value }
}

/** Safe PNG file name for a saved room picture. */
export function pictureFileName(roomId: string): string {
  const slug = roomId.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
  return `${slug ? `room-${slug}` : 'room'}.png`
}

/**
 * Browser click handler for `[data-save]`. Serialized with `base/spoken.ts`, so it names nothing outside itself;
 * the pure helpers are passed in as arguments.
 */
export function pictureLive(
  place: typeof placePieces,
  wrap: typeof wrapLines,
  fitRow: typeof fitMoneyRow,
  nameOf: typeof pictureFileName,
): void {
  const W = 1080
  const ROOM_H = Math.round((W * 885) / 1440)
  const SIDE = 56
  const INNER = W - SIDE * 2
  const HEAD_H = 104
  const FOOT_H = 72
  const ITEM_LINE_H = 38
  const ITEM_GAP = 14
  const SUM_LABEL_H = 36
  const SUM_VALUE_H = 54

  const isCross = (src: string): boolean => {
    if (/^(data|blob):/i.test(src)) return false
    try {
      return new URL(src, location.href).origin !== location.origin
    } catch {
      return false
    }
  }

  const loadImg = (src: string | null | undefined, timeoutMs = 10_000): Promise<HTMLImageElement | null> => {
    if (!src) return Promise.resolve(null)
    return new Promise((resolve) => {
      const img = new Image()
      let settled = false
      const done = (out: HTMLImageElement | null) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(out)
      }
      const timer = setTimeout(() => done(null), timeoutMs)
      if (isCross(src)) img.crossOrigin = 'anonymous'
      img.onload = () => done(img.naturalWidth > 0 && img.naturalHeight > 0 ? img : null)
      img.onerror = () => done(null)
      img.src = src
    })
  }

  const num = (raw: string): number => {
    const v = parseFloat(raw)
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0
  }

  /** How far the day is gone on the page: in the photos, over the whole room, on the things (`shade`), and whether the lamps are lit. */
  const lightOf = (room: Element | null): { evening: number; night: number; dusk: number; shade: number; lit: boolean } => {
    const day = { evening: 0, night: 0, dusk: 0, shade: 0, lit: false }
    if (!room) return day
    const section = room.querySelector('section')
    const checked = !!room.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked
    if (room.hasAttribute('data-follows')) {
      if (checked) return section?.hasAttribute('data-late') ? day : { evening: 1, night: 1, dusk: 0, shade: 1, lit: true }
      const style = section ? getComputedStyle(section) : null
      const evening = style ? num(style.getPropertyValue('--evening')) : 0
      const night = style ? num(style.getPropertyValue('--night')) : 0
      return { evening, night, dusk: 0, shade: (evening + night) / 2, lit: false }
    }
    if (!checked) return day
    return room.hasAttribute('data-has-evening') ? { evening: 1, night: 0, dusk: 0.08, shade: 1, lit: true } : { evening: 0, night: 0, dusk: 0.62, shade: 1, lit: true }
  }

  const cssVar = (name: string, fallback: string): string => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    return v || fallback
  }

  const makeColorReader = () => {
    const probe = document.createElement('span')
    probe.style.cssText = 'position:fixed;width:0;height:0;visibility:hidden;pointer-events:none'
    document.body.append(probe)
    const read = (name: string, fallback: string): string => {
      probe.style.color = fallback
      probe.style.color = `var(${name}, ${fallback})`
      return getComputedStyle(probe).color || fallback
    }
    return { read, done: () => probe.remove() }
  }

  const roundRect = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    const rad = Math.min(r, w / 2, h / 2)
    g.beginPath()
    g.moveTo(x + rad, y)
    g.arcTo(x + w, y, x + w, y + h, rad)
    g.arcTo(x + w, y + h, x, y + h, rad)
    g.arcTo(x, y + h, x, y, rad)
    g.arcTo(x, y, x + w, y, rad)
    g.closePath()
  }

  const drawShade = (g: CanvasRenderingContext2D, x: number, y: number, half: number) => {
    if (half <= 0) return
    const soft = g.createRadialGradient(0, 0, 0, 0, 0, half)
    soft.addColorStop(0, 'black')
    soft.addColorStop(1, 'transparent')
    g.save()
    g.globalAlpha = 0.36
    g.translate(x, y - 2)
    g.scale(1, 0.16)
    g.fillStyle = soft
    g.fillRect(-half, -half, half * 2, half * 2)
    g.restore()
  }

  /** One thing by evening light, in its own shape: light is taken away and the colours keep their depth, less at the top where the lamps are. */
  const byEvening = (img: HTMLImageElement, cut: [number, number, number, number], w: number, h: number, shade: number): CanvasImageSource | null => {
    const sheet = document.createElement('canvas')
    sheet.width = Math.max(1, Math.round(w))
    sheet.height = Math.max(1, Math.round(h))
    const k = sheet.getContext('2d')
    if (!k) return null
    const whole = () => k.drawImage(img, ...cut, 0, 0, sheet.width, sheet.height)
    whole()
    const less = k.createLinearGradient(0, 0, 0, sheet.height)
    less.addColorStop(0, 'hsl(38 46% 82%)')
    less.addColorStop(1, 'hsl(28 18% 48%)')
    k.globalCompositeOperation = 'multiply'
    k.globalAlpha = 0.92 * shade
    k.fillStyle = less
    k.fillRect(0, 0, sheet.width, sheet.height)
    k.globalAlpha = 1
    k.globalCompositeOperation = 'destination-in'
    whole()
    return sheet
  }

  /** The light of a lamp, round its own head: a standing one at its top, a hanging one in its lower half. */
  const drawLight = (g: CanvasRenderingContext2D, p: PlacedPiece) => {
    const reach = p.w * (p.hangs ? 1.3 : 1.7)
    const y = p.hangs ? p.y + p.h * 0.62 : p.y + p.w / 2
    const light = g.createRadialGradient(p.footX, y, 0, p.footX, y, reach)
    const strong = p.hangs ? [0.5, 0.42, 0.22, 0.1] : [0.94, 0.9, 0.42, 0.18]
    for (const [i, at] of [0, 0.18, 0.31, 0.58].entries()) light.addColorStop(at, `hsl(${48 - i * 3} 92% ${90 - i * 5}% / ${strong[i]})`)
    light.addColorStop(1, 'hsl(39 92% 75% / 0)')
    g.save()
    g.fillStyle = light
    g.fillRect(p.footX - reach, y - reach, reach * 2, reach * 2)
    g.restore()
  }

  const drawNameBadge = (g: CanvasRenderingContext2D, p: PlacedPiece, font: string, surface: string, ink: string, line: string) => {
    const bw = Math.min(Math.max(p.w, 128), 260)
    const cx = Math.min(Math.max(p.footX, bw / 2 + 12), W - bw / 2 - 12)
    g.save()
    g.font = `600 20px ${font}`
    const allLines = wrap(p.name, bw - 24, (s) => g.measureText(s).width)
    const lines = allLines.slice(0, 2)
    if (allLines.length > 2 && lines.length === 2) {
      let last = lines[1]!.replace(/[\s·,–—-]+$/g, '')
      while (last && g.measureText(`${last}…`).width > bw - 24) last = last.slice(0, -1).replace(/[\s·,–—-]+$/g, '')
      lines[1] = `${last}…`
    }
    const bh = lines.length * 26 + 20
    const bx = cx - bw / 2
    const by = Math.min(Math.max(p.y + (p.h - bh) / 2, 12), ROOM_H - bh - 12)
    roundRect(g, bx, by, bw, bh, 10)
    g.globalAlpha = 0.94
    g.fillStyle = surface
    g.fill()
    g.globalAlpha = 1
    g.strokeStyle = line
    g.lineWidth = 2
    g.stroke()
    g.fillStyle = ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    lines.forEach((ln, i) => {
      g.fillText(ln, cx, by + 10 + i * 26 + 13)
    })
    g.restore()
  }

  const render = async (btn: HTMLElement): Promise<File> => {
    const data = JSON.parse(btn.dataset.save!) as PictureData
    const room = btn.closest('[data-room]')
    const light = lightOf(room)
    const colors = makeColorReader()
    const surface = colors.read('--sys-surface', 'white')
    const well = colors.read('--shop-well', 'white')
    const canvasGround = colors.read('--sys-canvas', 'white')
    const ink = colors.read('--sys-ink', 'black')
    const mute = colors.read('--sys-ink-muted', 'black')
    const line = colors.read('--sys-line', 'black')
    const brand = colors.read('--sys-action', 'black')
    const brandInk = colors.read('--sys-action-ink', brand)
    const onBrand = colors.read('--sys-ink-on-action', 'white')
    colors.done()
    const bodyFont = cssVar('--sys-font-body', 'system-ui, -apple-system, sans-serif')
    const displayFont = cssVar('--sys-font-display', bodyFont)

    // A weight the page has not used yet is not fetched by itself: ask for each one, so no line falls back to another face.
    const faces = [`400 28px ${bodyFont}`, `500 28px ${bodyFont}`, `600 28px ${bodyFont}`, `700 44px ${displayFont}`]
    const letters = [data.title, data.shop, data.totalLabel, data.total, data.countLabel, data.dateLabel, ...data.items.map((item) => `${item.name}${item.brand ?? ''}${item.price}`)].join('')
    await Promise.race([Promise.all(faces.map((face) => document.fonts?.load(face, letters))), new Promise((done) => setTimeout(done, 2500))]).catch(() => undefined)

    const placed = place(data.items, data.across, W, ROOM_H)

    // Load images in parallel: prefer live cut-out blob URLs for standing things so transparent cuts are reused cleanly.
    const liveSrc = (id: string): string | null => {
      const img = room?.querySelector<HTMLImageElement>(`[data-spot="${CSS.escape(id)}"] .rm-shape img`)
      if (img && img.dataset.cut === 'yes' && img.currentSrc.startsWith('blob:')) return img.currentSrc
      return null
    }
    const [dayImg, eveningImg, nightImg, logoImg, pieceImgs] = await Promise.all([
      loadImg(data.wall?.day),
      light.evening > 0 ? loadImg(data.wall?.evening) : Promise.resolve(null),
      light.night > 0 ? loadImg(data.wall?.night) : Promise.resolve(null),
      data.logo ? loadImg(data.logo) : Promise.resolve(null),
      Promise.all(
        placed.map((p) => loadImg(liveSrc(p.id) ?? p.src)),
      ),
    ])

    // Measure text layout using an offscreen context before allocating final canvas height.
    const meter = document.createElement('canvas').getContext('2d')
    if (!meter) throw new Error('no canvas')
    const rows = data.items.map((item) => {
      const title = item.brand ? `${item.brand} · ${item.name}` : item.name
      const fitted = fitRow(
        title,
        item.price,
        INNER,
        32,
        (s) => { meter.font = `400 28px ${bodyFont}`; return meter.measureText(s).width },
        (s) => { meter.font = `600 28px ${bodyFont}`; return meter.measureText(s).width },
        wrap,
      )
      const h = (fitted.stacked ? fitted.labelLines.length * ITEM_LINE_H + ITEM_LINE_H : Math.max(1, fitted.labelLines.length) * ITEM_LINE_H) + ITEM_GAP
      return { item, fitted, h }
    })

    const sumFit = fitRow(
      data.totalLabel,
      data.total,
      INNER,
      36,
      (s) => { meter.font = `500 28px ${bodyFont}`; return meter.measureText(s).width },
      (s) => { meter.font = `700 44px ${displayFont}`; return meter.measureText(s).width },
      wrap,
    )
    const listH = rows.length ? rows.reduce((sum, r) => sum + r.h, 0) : 52
    const sumH = sumFit.stacked ? sumFit.labelLines.length * SUM_LABEL_H + SUM_VALUE_H + 10 : Math.max(SUM_VALUE_H, sumFit.labelLines.length * SUM_LABEL_H)
    const totalH = HEAD_H + ROOM_H + 38 + 64 + listH + 26 + 2 + 26 + sumH + 24 + FOOT_H

    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = Math.ceil(totalH)
    const g = canvas.getContext('2d')
    if (!g) throw new Error('no canvas')

    // Paper ground.
    g.fillStyle = surface
    g.fillRect(0, 0, W, canvas.height)

    // Header: shop logo (or monogram), shop name (only when logo is not already a wide wordmark), and room count.
    let nameX = SIDE
    const logoH = 44
    let isWordmark = false
    if (logoImg) {
      const ratio = data.logoWide && data.logoWide > 0 ? data.logoWide : logoImg.naturalWidth / logoImg.naturalHeight
      isWordmark = ratio > 1.75
      const drawW = Math.min(Math.round(logoH * ratio), 260)
      const drawH = Math.round(drawW / ratio)
      g.drawImage(logoImg, SIDE, Math.round((HEAD_H - drawH) / 2), drawW, drawH)
      nameX = SIDE + drawW + 18
    } else {
      roundRect(g, SIDE, Math.round((HEAD_H - logoH) / 2), logoH, logoH, 10)
      g.fillStyle = brand
      g.fill()
      g.fillStyle = onBrand
      g.font = `700 24px ${displayFont}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText((data.shop.trim().slice(0, 1) || 'S').toUpperCase(), SIDE + logoH / 2, HEAD_H / 2 + 1)
      nameX = SIDE + logoH + 16
    }
    g.textBaseline = 'alphabetic'
    g.textAlign = 'right'
    g.fillStyle = mute
    g.font = `600 22px ${bodyFont}`
    const countW = g.measureText(data.countLabel).width
    g.fillText(data.countLabel, W - SIDE, HEAD_H / 2 + 8)
    if (!isWordmark) {
      g.textAlign = 'left'
      g.fillStyle = ink
      g.font = `700 30px ${displayFont}`
      const shopLine = wrap(data.shop, W - SIDE - countW - 28 - nameX, (s) => g.measureText(s).width)[0] ?? data.shop
      g.fillText(shopLine, nameX, HEAD_H / 2 + 10)
    }

    // Room area.
    g.save()
    g.translate(0, HEAD_H)
    g.beginPath()
    g.rect(0, 0, W, ROOM_H)
    g.clip()

    if (dayImg) {
      // Cover-crop wall photo into W x ROOM_H.
      const drawCover = (img: HTMLImageElement, alpha: number) => {
        if (alpha <= 0) return
        const sRatio = img.naturalWidth / img.naturalHeight
        const dRatio = W / ROOM_H
        let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight
        if (sRatio > dRatio) {
          sw = Math.round(sh * dRatio)
          sx = Math.round((img.naturalWidth - sw) / 2)
        } else {
          sh = Math.round(sw / dRatio)
          sy = Math.round((img.naturalHeight - sh) / 2)
        }
        g.save()
        g.globalAlpha = alpha
        g.drawImage(img, sx, sy, sw, sh, 0, 0, W, ROOM_H)
        g.restore()
      }
      drawCover(dayImg, 1)
      if (eveningImg) drawCover(eveningImg, light.evening)
      if (nightImg) drawCover(nightImg, light.night * 0.86)
    } else {
      // Neutral painted wall and floor when no room photo can be loaded.
      g.fillStyle = well
      g.fillRect(0, 0, W, Math.round(ROOM_H * 0.72))
      g.fillStyle = line
      g.fillRect(0, Math.round(ROOM_H * 0.72), W, Math.round(ROOM_H * 0.02))
      g.fillStyle = canvasGround
      g.fillRect(0, Math.round(ROOM_H * 0.74), W, ROOM_H)
    }

    if (light.dusk > 0) {
      g.save()
      g.globalAlpha = light.dusk
      g.fillStyle = 'black'
      g.fillRect(0, 0, W, ROOM_H)
      g.restore()
    }

    // Standing pieces (in declared DOM order: rugs/wall items first, foreground last).
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i]!
      const img = pieceImgs[i]!
      if (p.hangs) {
        g.save()
        g.globalAlpha = 0.55
        g.strokeStyle = 'black'
        g.lineWidth = 3
        g.beginPath()
        g.moveTo(p.footX, 0)
        g.lineTo(p.footX, p.y)
        g.stroke()
        g.restore()
      }
      if (!img) {
        drawNameBadge(g, p, bodyFont, surface, ink, line)
        continue
      }
      if (p.shadowHalf > 0) drawShade(g, p.footX, p.footY, p.shadowHalf)
      // A photo and what was cut out of it have the same frame: the thing is a part of it, unless it was pictured alone.
      const part: [number, number, number, number] = !p.crop
        ? [0, 0, img.naturalWidth, img.naturalHeight]
        : [(p.crop[0] / 100) * img.naturalWidth, (p.crop[1] / 100) * img.naturalHeight, (p.crop[2] / 100) * img.naturalWidth, (p.crop[3] / 100) * img.naturalHeight]
      // A lamp that hangs is lit from inside; everything else gives light away to the evening.
      const shade = light.lit && p.glows && p.hangs ? 0 : p.alone || light.lit ? light.shade : 0
      const late = shade > 0 ? byEvening(img, part, p.w, p.h, shade) : null
      if (late) g.drawImage(late, p.x, p.y, p.w, p.h)
      else g.drawImage(img, ...part, p.x, p.y, p.w, p.h)
      if (light.lit && p.glows) drawLight(g, p)
    }
    g.restore()

    // Section title for the list.
    let y = HEAD_H + ROOM_H + 58
    g.fillStyle = ink
    g.font = `700 32px ${displayFont}`
    g.textAlign = 'left'
    g.fillText(data.title, SIDE, y)
    y += 56

    // List of standing pieces with prices (never cut).
    if (!rows.length) {
      g.fillStyle = mute
      g.font = `400 28px ${bodyFont}`
      g.fillText(data.emptyLabel, SIDE, y + 8)
      y += listH
    } else {
      for (const { fitted, h } of rows) {
        g.fillStyle = ink
        g.font = `400 28px ${bodyFont}`
        g.textAlign = 'left'
        fitted.labelLines.forEach((ln, idx) => {
          g.fillText(ln, SIDE, y + idx * ITEM_LINE_H)
        })
        g.font = `600 28px ${bodyFont}`
        g.textAlign = 'right'
        const valY = fitted.stacked ? y + fitted.labelLines.length * ITEM_LINE_H : y
        g.fillText(fitted.valueText, W - SIDE, valY)
        y += h
      }
    }

    // Divider.
    y += 14
    g.fillStyle = line
    g.fillRect(SIDE, y, INNER, 2)
    y += 40

    // Sum row: the sum is NEVER cut.
    g.textAlign = 'left'
    g.fillStyle = mute
    g.font = `500 28px ${bodyFont}`
    sumFit.labelLines.forEach((ln, idx) => {
      g.fillText(ln, SIDE, y + idx * SUM_LABEL_H)
    })
    g.textAlign = 'right'
    g.fillStyle = brandInk
    g.font = `700 44px ${displayFont}`
    const sumY = sumFit.stacked ? y + sumFit.labelLines.length * SUM_LABEL_H + 12 : y + 6
    g.fillText(sumFit.valueText, W - SIDE, sumY)

    // Footer: host/path and date.
    const footY = canvas.height - 30
    g.fillStyle = mute
    g.font = `400 22px ${bodyFont}`
    g.textAlign = 'left'
    g.fillText(`${location.host}${location.pathname}`, SIDE, footY)
    g.textAlign = 'right'
    g.fillText(data.dateLabel, W - SIDE, footY)

    const blob = await new Promise<Blob | null>((done) => {
      try {
        canvas.toBlob(done, 'image/png')
      } catch {
        done(null)
      }
    })
    if (!blob) throw new Error('picture failed')
    return new File([blob], nameOf(data.id), { type: 'image/png' })
  }

  const tell = (btn: HTMLElement, text?: string) => {
    const prev = btn.dataset.done
    if (text) btn.dataset.done = text
    btn.setAttribute('data-told', '')
    setTimeout(() => {
      btn.removeAttribute('data-told')
      if (text && prev !== undefined) btn.dataset.done = prev
    }, 2400)
  }

  const download = (file: File) => {
    const a = document.createElement('a')
    const url = URL.createObjectURL(file)
    a.href = url
    a.download = file.name
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-save]') : null
    if (!target || target.getAttribute('aria-busy') === 'true') return
    event.preventDefault()
    target.setAttribute('aria-busy', 'true')
    void render(target)
      .then(async (file) => {
        if (navigator.share && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: file.name })
            tell(target)
            return
          } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') return
          }
        }
        download(file)
        tell(target)
      })
      .catch(() => {
        tell(target, target.dataset.fail)
      })
      .finally(() => {
        target.removeAttribute('aria-busy')
      })
  })
}
