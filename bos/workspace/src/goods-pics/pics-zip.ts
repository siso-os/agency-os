// origin: siso build. Pure ZIP naming and packing helpers for downloading all photos of one product
// or a chosen list of products as one archive with clear, collision-free file names.
import { fold } from '../base/fold.ts'
import type { Kept } from '../base/model.ts'
import { apart, zipOf } from '../print/door.ts'
import { shelfOf, takeName } from './pics.ts'

export interface ZipProduct {
  id: string
  code: string
  name: string
  colour?: string
  pictures: string[]
}

export interface PlannedPhoto {
  ref: string
  file?: Kept
  thingId: string
  entryName: string
}

const slug = (text: string) => fold(text).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

function fallbackFileMeta(ref: string, n: number): Pick<Kept, 'name' | 'type' | 'version'> {
  const cleanUrl = ref.split('?')[0]?.split('#')[0] ?? ''
  const extMatch = /\.([a-z0-9]{1,5})$/i.exec(cleanUrl)
  const ext = extMatch ? extMatch[1]!.toLowerCase() : 'jpg'
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : ext === 'avif' ? 'image/avif' : ext === 'svg' ? 'image/svg+xml' : 'image/jpeg'
  return { name: `photo-${n}.${ext}`, type }
}

/** Append colour when neither name nor code already contains that exact colour word (preserving accents so "Đèn" != "Đen"). */
function withMissingColour(thing: Pick<ZipProduct, 'code' | 'name' | 'colour'>): string {
  const colour = thing.colour?.trim()
  if (!colour) return thing.name
  const esc = colour.toLowerCase().normalize('NFC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'u')
  const hasInName = re.test(thing.name.toLowerCase().normalize('NFC'))
  const hasInCode = fold(thing.code).split(/[^a-z0-9]+/).includes(fold(colour))
  return hasInName || hasInCode ? thing.name : `${thing.name} ${colour}`
}

/** Clear folder name for a product inside a multi-product ZIP. */
export function productFolderName(thing: Pick<ZipProduct, 'code' | 'name' | 'colour'>): string {
  return [slug(thing.code), slug(withMissingColour(thing)).slice(0, 60)].filter(Boolean).join('-') || 'product'
}

/** Clear archive filename for downloading one or many products' photos. */
export function picsZipName(things: readonly Pick<ZipProduct, 'code' | 'name' | 'colour'>[]): string {
  if (things.length === 1) return `${productFolderName(things[0]!)}-photos.zip`
  return `product-photos-${things.length}.zip`
}

/**
 * Plan every product photo to include in one ZIP archive.
 * Single product: flat clear filenames (`<code>-<name>-1.jpg`).
 * Multiple products: grouped in per-product folders (`<code>-<name>/<code>-<name>-1.jpg`).
 * Every entry name is deduplicated via `print/zip.ts` `apart()`.
 */
export function collectPicsForZip(
  things: readonly ZipProduct[],
  files: readonly Kept[],
): PlannedPhoto[] {
  const grouped = things.length > 1
  const raw: PlannedPhoto[] = []
  for (const thing of things) {
    const { on } = shelfOf(thing, files)
    const folder = grouped ? productFolderName(thing) : ''
    const named = { ...thing, name: withMissingColour(thing) }
    on.forEach(({ ref, file }, index) => {
      const n = index + 1
      const baseName = takeName(file ?? fallbackFileMeta(ref, n), named, n)
      raw.push({
        ref,
        ...(file ? { file } : {}),
        thingId: thing.id,
        entryName: folder ? `${folder}/${baseName}` : baseName,
      })
    })
  }
  const uniqueNames = apart(raw.map((one) => one.entryName))
  return raw.map((one, i) => ({ ...one, entryName: uniqueNames[i]! }))
}

/** Build a valid uncompressed ZIP (UTF-8 filenames) from fetched photo bytes, deduplicating entry names. */
export function buildPicsZip(entries: readonly { name: string; bytes: Uint8Array }[], at = Date.now()): Uint8Array<ArrayBuffer> {
  return zipOf(entries.map((one) => ({ name: one.name, bytes: one.bytes })), at)
}
