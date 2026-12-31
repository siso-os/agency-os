// origin: siso build. A logo as somebody hands it in, any kind of picture: read once here, kept as a small clear one, and what it
// says about itself (its colours, the ground it stands on) kept beside it.
import { readLogo, type Logo, type LogoSeen, type Pixels } from '@siso-blocks/bos'

/** The longest side it is read at, and the most it is kept at: sharp at three times the largest place it stands. */
const READ = 1200, KEEP = 720
const sheetOf = (width: number, height: number) => { const sheet = document.createElement('canvas'); sheet.width = Math.max(1, Math.round(width)); sheet.height = Math.max(1, Math.round(height)); return sheet }
/** A drawing may not say how large it is; then its own frame does. */
async function sized(file: Blob): Promise<Blob> {
  if (!file.type.includes('svg')) return file
  const page = new DOMParser().parseFromString(await file.text(), 'image/svg+xml'), root = page.documentElement, [, , w = 0, h = 0] = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
  if (root.nodeName !== 'svg') throw new Error('not a drawing')
  const wide = w || Number.parseFloat(root.getAttribute('width') ?? '') || 300, tall = h || Number.parseFloat(root.getAttribute('height') ?? '') || 150, by = READ / Math.max(wide, tall)
  if (!w) root.setAttribute('viewBox', `0 0 ${wide} ${tall}`)
  root.setAttribute('width', String(wide * by)); root.setAttribute('height', String(tall * by))
  return new Blob([new XMLSerializer().serializeToString(page)], { type: 'image/svg+xml' })
}
/** The picture as it is kept: sharp and clear where that is small, else a little pressed. */
function written({ data, width, height }: Pixels): string {
  const clean = sheetOf(width, height), small = Math.min(1, KEEP / width, KEEP / 2 / height), kept = sheetOf(width * small, height * small), out = kept.getContext('2d')!
  clean.getContext('2d')!.putImageData(new ImageData(Uint8ClampedArray.from(data), width, height), 0, 0)
  out.imageSmoothingQuality = 'high'; out.drawImage(clean, 0, 0, kept.width, kept.height)
  const sharp = kept.toDataURL('image/png')
  return sharp.length < 140_000 ? sharp : kept.toDataURL('image/webp', .9)
}
export async function takeLogo(file: Blob): Promise<{ logo: Logo; colours: string[] } | null> {
  const url = URL.createObjectURL(await sized(file)), picture = new Image()
  try {
    picture.src = url; await picture.decode()
    const by = Math.min(1, READ / Math.max(picture.naturalWidth, picture.naturalHeight)), sheet = sheetOf(picture.naturalWidth * by, picture.naturalHeight * by), ink = sheet.getContext('2d', { willReadFrequently: true })!
    ink.drawImage(picture, 0, 0, sheet.width, sheet.height)
    const seen = readLogo(ink.getImageData(0, 0, sheet.width, sheet.height)); if (!seen) return null
    const kept = ({ pixels, night, day, flat, about }: Omit<LogoSeen, 'symbol'>) => ({ ...about, url: written(pixels), ...(flat ? { flat: written(flat) } : {}), ...(night ? { night: written(night) } : {}), ...(day ? { day: written(day) } : {}) })
    return { colours: seen.colours, logo: { ...kept(seen), ...(seen.colours.length ? { colours: seen.colours } : {}), ...(seen.symbol ? { symbol: kept(seen.symbol) } : {}) } }
  } finally { URL.revokeObjectURL(url) }
}
