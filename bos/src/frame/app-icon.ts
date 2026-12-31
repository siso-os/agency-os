// uihub: siso:bos-app-icon
// The picture a business has on a phone's home screen, from what it has already: its logo's symbol on its own colour (in the logo's colours where they can be seen there), a logo that is
// a picture by itself out to the edges, or its first letter. Drawn on a canvas, square to the corners: every phone cuts its own shape.
import { actOf, hexFrom } from './own-look.ts'
import { seenOn, squareOf, type Logo } from './logo.ts'

export const AGENCY_ICON = new URL('./icon-32.svg', import.meta.url).href
/** An app nobody has named yet, or that goes by our own name, has the lion. A business has its own first letter until it has a logo. */
export const unnamed = ({ name, logo }: { name: string; logo?: Logo }) => !logo && /^(agency os)?$/i.test(name.trim())
export interface IconOf { name: string; logo?: Logo; look?: string; /** The letters of its headings, for one without a logo. */ letters?: string; /** The small drawing it goes by while it has no logo. */ mark?: string; /** The lines of that drawing, as the address of an SVG. */ lines?: (mark: string) => string }
/** `icon` stands on the home screen; `badge` is the small white shape Android puts at the top edge beside a notice. */
export type IconAs = 'icon' | 'badge'

const load = (url: string) => new Promise<HTMLImageElement>((done, fail) => { const one = new Image(); one.crossOrigin = 'anonymous'; one.onload = () => done(one); one.onerror = () => fail(new Error('no picture')); one.src = url })
/** The shape of a picture in one colour. */
function inOne(picture: CanvasImageSource, wide: number, tall: number, colour: string) {
  const own = Object.assign(document.createElement('canvas'), { width: Math.ceil(wide), height: Math.ceil(tall) }), pen = own.getContext('2d')!
  pen.drawImage(picture, 0, 0, wide, tall); pen.globalCompositeOperation = 'source-in'; pen.fillStyle = colour; pen.fillRect(0, 0, wide, tall)
  return own
}
/** The icon as a picture of `size` by `size`. A logo that cannot be read is passed over for the letter. */
export async function drawIcon({ name, logo, look, mark: small, lines }: IconOf, size: number, as: IconAs = 'icon'): Promise<HTMLCanvasElement> {
  const at = Object.assign(document.createElement('canvas'), { width: size, height: size }), pen = at.getContext('2d')!, { fill, on } = actOf(look), ground = hexFrom(fill), ink = as === 'badge' ? '#fff' : hexFrom(on), badge = as === 'badge', mark = squareOf(logo), own = !badge && mark ? seenOn(mark, look) : undefined
  const paint = (colour: string) => { if (!badge) { pen.fillStyle = colour; pen.fillRect(0, 0, size, size) } }
  if (!badge && unnamed({ name, logo })) try {
    const lion = await load(new URL('./icon-maskable.png', import.meta.url).href)
    pen.drawImage(lion, 0, 0, size, size)
    return at
  } catch { at.width = size }
  // As far as every phone's shape leaves whole: a circle of four fifths.
  const room = badge ? size * .94 : size * .56
  if (mark && !(badge && !mark.plain)) try {
    const drawn = await load(own ? mark[own] ?? mark.url : mark.plain ? mark.url : mark.day ?? mark.url), wide = drawn.naturalWidth || size, tall = drawn.naturalHeight || size
    if (mark.full && !badge) { const by = Math.max(size / wide, size / tall); paint(ground); pen.drawImage(drawn, (size - wide * by) / 2, (size - tall * by) / 2, wide * by, tall * by) }
    else { const by = Math.min(room / wide, room / tall), w = wide * by, h = tall * by; paint(own || mark.plain ? ground : '#ffffff'); pen.drawImage(!own && mark.plain ? inOne(drawn, w, h, ink) : drawn, (size - w) / 2, (size - h) / 2, w, h) }
    pen.getImageData(0, 0, 1, 1)
    return at
  } catch { at.width = size }
  else if (small && small !== 'Layers' && lines) try {
    await null
    const wide = size * (badge ? .98 : .66), drawn = inOne(await load(lines(small)), wide, wide, ink); paint(ground); pen.drawImage(drawn, (size - wide) / 2, (size - wide) / 2, wide, wide)
    return at
  } catch { at.width = size }
  const letter = [...name.trim()][0]?.toLocaleUpperCase() ?? '', font = `700 ${Math.round(size * (badge ? .92 : .58))}px ${getComputedStyle(document.documentElement).getPropertyValue('--sys-font-display').trim() || 'system-ui, sans-serif'}`
  await document.fonts?.load(font, letter).catch(() => [])
  paint(ground); pen.font = font; pen.fillStyle = ink; pen.textAlign = 'center'
  const box = pen.measureText(letter); pen.fillText(letter, size / 2 + (box.actualBoundingBoxLeft - box.actualBoundingBoxRight) / 2, (size + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2)
  return at
}
export const pictureOf = (at: HTMLCanvasElement) => new Promise<Blob>((done, fail) => at.toBlob((one) => (one ? done(one) : fail(new Error('no picture'))), 'image/png'))
/** Says whether an icon drawn before is still the right one. */
export const iconStamp = ({ name, logo, look, letters, mark: small }: IconOf): string => { const mark = squareOf(logo), said = `${unnamed({ name, logo }) ? 'agency-lion' : mark ? `${mark.url}${mark.plain ?? ''}${mark.full ?? ''}${seenOn(mark, look) ? 'own' : ''}` : (small !== 'Layers' && small) || `${[...name.trim()][0]} ${letters}`} ${look}`; let sum = 5381; for (let i = 0; i < said.length; i++) sum = (Math.imul(sum, 33) ^ said.charCodeAt(i)) >>> 0; return `${sum.toString(36)}${said.length.toString(36)}` }
