// origin: siso build. Uploaded products already have an accent and a cut-out.
// Older catalogue thumbnails can be measured locally once, with no second download.
import { useState } from 'react'
import { usePicture } from '../files/use-kept.ts'
import { pictureAtSize } from '../sample/common/pictures.ts'
import { useOne } from './box.ts'
import { cutWhite, pictureInk } from './thing-ink.ts'

interface Portrait { accent?: string; transparent?: string; tile?: boolean }
const previews = new Map<string, Promise<Portrait>>()
async function measure(img: HTMLImageElement, url: string): Promise<Portrait> {
  const cache = await window.caches?.open('catalogue-portraits-v3').catch(() => undefined)
  const known = await cache?.match(url).catch(() => undefined)
  if (known) return known.json()
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(640, img.naturalWidth); canvas.height = Math.round(canvas.width * img.naturalHeight / img.naturalWidth)
  const pen = canvas.getContext('2d')
  if (!pen || !canvas.width || !canvas.height) return {}
  pen.drawImage(img, 0, 0, canvas.width, canvas.height)
  const pixels = pen.getImageData(0, 0, canvas.width, canvas.height)
  const accent = pictureInk(pixels)
  const portrait: Portrait = accent ? { accent } : {}
  const { width, height, data } = pixels
  const white = (i: number) => Math.min(data[i]!, data[i + 1]!, data[i + 2]!) > 247
  if ([0, width - 1, width * (height - 1), width * height - 1].every(i => white(i * 4)) && cutWhite(pixels)) {
    let whiteInside = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255 && white(i)) whiteInside++
    if (whiteInside > width * height * .006) portrait.tile = true
    else {
      pen.putImageData(pixels, 0, 0)
      portrait.transparent = canvas.toDataURL('image/webp', .93)
    }
  }
  await cache?.put(url, new Response(JSON.stringify(portrait))).catch(() => undefined)
  return portrait
}

export function useThingSource(src: string | undefined, first: boolean) {
  const file = useOne('file', src?.startsWith('kept:') ? src.slice(5) : undefined)
  const url = usePicture(src), thumb = pictureAtSize(url ?? undefined, 800)
  const [past, setPast] = useState<{ url: string; result: Portrait }>()
  const [failed, fail] = useState<string>()
  if (!url || failed === url) return
  const result = past?.url === url ? past.result : undefined
  const sample = !file && !!thumb && /^(?:\/__see_media|https:\/\/media\.[a-z0-9.-]*\/shop\/home)\/[a-z0-9-]+-800\.webp$/.test(thumb)
  const cut = file?.look?.cut || result?.transparent
  return {
    src: result?.transparent ?? thumb ?? url,
    tile: result?.tile || undefined,
    scene: !cut && !sample || undefined,
    anonymous: sample && !result?.transparent,
    fail: () => fail(url),
    loaded(img: HTMLImageElement) {
      const panel = img.closest<HTMLElement>('.kit-thing')
      const tint = (accent?: string) => { if (first && panel && accent) {
        panel.style.setProperty('--thing-ink', accent)
        panel.style.setProperty('--thing-chroma', ['#908e8b', '#8b8e90'].includes(accent) ? '.007' : '.031')
      } }
      tint(file?.look?.accent ?? result?.accent)
      if (!sample || result) {
        if (first && !sample && !file?.look?.accent) {
          const tile = document.createElement('canvas')
          tile.width = tile.height = 32
          const ctx = tile.getContext('2d')
          try { ctx?.drawImage(img, 0, 0, 32, 32); if (ctx) tint(pictureInk(ctx.getImageData(0, 0, 32, 32))) } catch { /* A remote picture keeps the house tint. */ }
        }
        return
      }
      const key = img.src
      if (!previews.has(key)) {
        if (previews.size >= 96) previews.delete(previews.keys().next().value!)
        previews.set(key, measure(img, key).catch(() => ({})))
      }
      void previews.get(key)!.then(next => {
        if (img.src === key) { tint(next.accent); setPast({ url, result: next }) }
      })
    },
  }
}
