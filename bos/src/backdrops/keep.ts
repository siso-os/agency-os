// origin: siso build. Keeping a ground: a small plain object a server or a browser can store, and the way back.
// One of the kit's own pictures is kept by name (its address changes with every build), and a picture somebody puts in is
// made small first, so a business needs no file store for it.
import { GROUNDS } from '../pictures/index.ts'
import { isDrawnGround, type BackdropCommon, type BackdropSide, type BackdropValue } from './types.ts'

export type KeptBackdrop = BackdropCommon & (
  | { kind: 'plain' }
  | { kind: 'drawn'; name: string }
  | { kind: 'kit'; name: string }
  | { kind: 'own'; url: string; side: BackdropSide; focus?: [number, number] }
)

const settings = ({ tone, dim, blur, moving }: BackdropCommon): BackdropCommon => Object.fromEntries(Object.entries({ tone, dim, blur, moving }).filter(([, value]) => value !== undefined))

export function keepBackdrop(value: BackdropValue): KeptBackdrop {
  if (value.kind !== 'picture') return value.kind === 'drawn' ? { kind: 'drawn', name: value.name, ...settings(value) } : { kind: 'plain', ...settings(value) }
  const known = GROUNDS.find((ground) => ground.url === value.url)
  if (known) return { kind: 'kit', name: known.name, ...settings(value) }
  return { kind: 'own', url: value.url, side: value.side ?? 'dark', ...(value.focus ? { focus: value.focus } : {}), ...settings(value) }
}

/** The ground a kept one stands for, or null when it names something this version no longer has. */
export function openBackdrop(kept: KeptBackdrop | null | undefined): BackdropValue | null {
  if (!kept) return null
  if (kept.kind === 'plain') return { ...settings(kept), kind: 'plain' }
  if (kept.kind === 'drawn') return isDrawnGround(kept.name) ? { ...settings(kept), kind: 'drawn', name: kept.name } : null
  if (kept.kind === 'own') return { ...settings(kept), kind: 'picture', url: kept.url, side: kept.side, focus: kept.focus }
  const known = GROUNDS.find((ground) => ground.name === kept.name)
  return known ? { ...settings(kept), kind: 'picture', url: known.url, side: known.side } : null
}

/**
 * A picture made small enough to keep as text: at most `side` pixels on its long edge and `limit` letters long, trying a
 * lower quality and then a smaller size until it fits. Phones hand over 12-megapixel photos; this turns one into about
 * 150 KB. Drawing it again also drops the place and time a camera writes into the file.
 */
export async function shrinkPicture(file: Blob, { side = 1600, limit = 380_000 }: { side?: number; limit?: number } = {}): Promise<string> {
  const image = await createImageBitmap(file)
  try {
    for (let edge = side; edge >= 160; edge = Math.round(edge * 0.75)) {
      const scale = Math.min(1, edge / Math.max(image.width, image.height)), canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale))
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.82, 0.68, 0.5]) {
        // A browser that cannot write WebP answers with PNG, which has no quality: JPEG is the one to shrink then.
        let url = canvas.toDataURL('image/webp', quality)
        if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', quality)
        if (url.length <= limit) return url
      }
    }
  } finally { image.close() }
  throw new Error('This picture could not be made small enough.')
}
