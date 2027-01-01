// origin: siso build. Brings pictures from this device onto a product's shelf: told apart by what is in them, made small here, kept, and only then written down.
import type { Box } from '../base/box.ts'
import { newId, type Kept, type Row } from '../base/model.ts'
import { bringBack, putAgain, putNew, putVersion, refOf, twinOf, type Parcel, type Put } from './pics.ts'
import { buildPicsZip, type PlannedPhoto } from './pics-zip.ts'
import { shrink } from './shrink-canvas.ts'

/** Before it is opened at all: more than any camera makes. */
export const MOST_RAW = 60_000_000
/** What is in it, as SHA-256. A page that is not served safely cannot tell, and keeps it twice then. */
export async function printOf(file: Blob): Promise<string | undefined> { return globalThis.crypto?.subtle ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map((one) => one.toString(16).padStart(2, '0')).join('') : undefined }
async function pack(box: Box, file: File, print: string | undefined): Promise<Parcel> {
  const { blob, wide, high, look } = await shrink(file, true), id = newId(); await box.source.keepFile!(id, blob)
  return { id, name: `${file.name.replace(/\.\w{1,5}$/, '')}.${blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg'}`, type: blob.type, size: blob.size, wide, high, ...(look ? { look } : {}), ...(print ? { print } : {}) }
}
export async function bringPic(box: Box, file: File, thing: string): Promise<Put> {
  const print = await printOf(file), twin = twinOf(box.all('file'), print)
  return twin ? putAgain(box, twin, thing) : putNew(box, await pack(box, file, print), thing)
}
export async function bringVersion(box: Box, was: Kept, file: File, may: (row: Row, field: string) => boolean): Promise<Put> {
  const print = await printOf(file), twin = twinOf(box.all('file'), print), same = twin && (twin.version?.of ?? twin.id) === (was.version?.of ?? was.id) ? twin : undefined
  if (same) { if (same.version?.old) bringBack(box, same, may); return { file: same, how: same.version?.old ? 'version' : 'there' } }
  return putVersion(box, was, await pack(box, file, print), may)
}
/** Onto somebody's own machine, under a name of its own. */
export async function takeHome(box: Box, file: Kept, name: string): Promise<boolean> {
  const blob = file.url ? await fetch(refOf(file), { signal: AbortSignal.timeout(30_000) }).then((got) => (got.ok ? got.blob() : null), () => null) : await box.source.openFile?.(file.id) ?? null; if (!blob) return false
  const link = document.createElement('a'), url = URL.createObjectURL(blob); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000); return true
}
/** Fetch all planned photos and save them onto this machine as one uncompressed ZIP file with clear names. */
export async function fetchPicBytes(box: Box, item: Pick<PlannedPhoto, 'ref' | 'file'>): Promise<Uint8Array | null> {
  const url = item.file?.url ? refOf(item.file) : (!item.ref.startsWith('kept:') ? item.ref : undefined)
  const blob = url
    ? await fetch(url, { signal: AbortSignal.timeout(30_000) }).then((got) => (got.ok ? got.blob() : null), () => null)
    : await box.source.openFile?.(item.file?.id ?? item.ref.slice(5)) ?? null
  if (!blob) return null
  return new Uint8Array(await blob.arrayBuffer())
}
export async function downloadPicsZip(box: Box, items: readonly PlannedPhoto[], zipName: string): Promise<{ count: number; skipped: number }> {
  const entries: { name: string; bytes: Uint8Array }[] = []
  let skipped = 0
  for (const item of items) {
    const bytes = await fetchPicBytes(box, item)
    if (!bytes) { skipped += 1; continue }
    entries.push({ name: item.entryName, bytes })
  }
  if (!entries.length) return { count: 0, skipped }
  const zip = buildPicsZip(entries)
  const link = document.createElement('a'), url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }))
  link.href = url; link.download = zipName; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return { count: entries.length, skipped }
}
