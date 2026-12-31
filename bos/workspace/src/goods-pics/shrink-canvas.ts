// origin: a partner's rules, taken over as code and set on the box.
// The half of `shrink.ts` that needs a browser: opens the picture the right way up and draws each try on one canvas. A canvas keeps nothing of the camera,
// so neither its name nor the place it was taken goes up.
import { cutWhite, pictureInk } from '../base/thing-ink.ts'
import { GRID, SHOWN, lookOf, whiten, type Look } from '../goods/look.ts'
import { NoPicture, fitTo, smallest, type Small } from './shrink.ts'

interface Opened { source: CanvasImageSource; wide: number; high: number; shut: () => void }
async function openUp(file: Blob): Promise<Opened> {
  const bits = typeof createImageBitmap === 'function' ? await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null) : null
  if (bits) return { source: bits, wide: bits.width, high: bits.height, shut: () => bits.close() }
  // Some browsers show in a page what they do not open by itself.
  const url = URL.createObjectURL(file), shut = () => URL.revokeObjectURL(url), shown = new Image()
  try { shown.src = url; await shown.decode(); return { source: shown, wide: shown.naturalWidth, high: shown.naturalHeight, shut } } catch { shut(); throw new NoPicture('unread') }
}
/** Keep white-ground products as transparent WebP and scenes as JPEG. `looks`: it is of a product, so it is looked at, and a white that came out grey is put right. */
export async function shrink(file: Blob, looks = false): Promise<Small & { look?: Look }> {
  const one = await openUp(file), sheet = document.createElement('canvas'), on = sheet.getContext('2d', looks ? { willReadFrequently: true } : undefined)
  const draw = (wide: number, high: number) => {
    // What one can see through turns black in a JPEG.
    sheet.width = wide; sheet.height = high; on!.fillStyle = 'white'; on!.fillRect(0, 0, wide, high); on!.imageSmoothingQuality = 'high'; on!.drawImage(one.source, 0, 0, wide, high)
  }
  const dots = (side: number) => { const { wide, high } = fitTo(one.wide, one.high, side); draw(wide, high); return on!.getImageData(0, 0, wide, high) }
  try {
    if (!one.wide || !one.high) throw new NoPicture('unread')
    if (!on) throw new NoPicture('big')
    const grid = looks ? dots(GRID) : undefined, seen = grid ? lookOf(grid, dots(SHOWN)) : undefined
    const accent = grid && pictureInk(grid)
    let cut = !!seen?.look.plain && /^#f[c-f]f[c-f]f[c-f]$/i.test(seen.look.ground)
    let drawn = ''
    const small = await smallest(one.wide, one.high, (wide, high, good) => {
      if (drawn !== `${wide}x${high}`) { draw(wide, high); drawn = `${wide}x${high}`; if (seen?.white || cut) {
        const all = on.getImageData(0, 0, wide, high)
        if (seen?.white) whiten(all, seen.white)
        if (cut) cut = cutWhite(all)
        on.putImageData(all, 0, 0)
      } }
      return new Promise((done) => sheet.toBlob(done, cut ? 'image/webp' : 'image/jpeg', good))
    })
    return { ...small, ...(seen ? { look: { ...seen.look, ...(accent ? { accent } : {}), ...(cut ? { cut: true as const } : {}) } } : {}) }
  } finally { sheet.width = 0; sheet.height = 0; one.shut() }
}
/** How large a picture is, and whether it is a scene, for one that is kept as it was brought. Nothing: it does not open here. */
export async function lookAt(file: Blob): Promise<{ wide: number; high: number; look?: Look } | undefined> {
  const one = await openUp(file).catch(() => undefined); if (!one) return undefined
  const sheet = document.createElement('canvas'), on = sheet.getContext('2d', { willReadFrequently: true })
  const dots = (side: number) => { const { wide, high } = fitTo(one.wide, one.high, side); sheet.width = wide; sheet.height = high; on!.drawImage(one.source, 0, 0, wide, high); return on!.getImageData(0, 0, wide, high) }
  try { const { look } = on && one.wide && one.high ? lookOf(dots(GRID), dots(SHOWN)) : {}; return { wide: one.wide, high: one.high, ...(look && !look.plain ? { look } : {}) } } finally { sheet.width = 0; sheet.height = 0; one.shut() }
}
