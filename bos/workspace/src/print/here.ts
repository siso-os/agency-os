// origin: siso build. Papers in the browser: fetches the pictures, saves the file, hands it to the printer. A picture paper does not take
// (WebP, a photo a phone laid on its side) is drawn anew, and what goes out as a link has its pictures kept under the name of what is in them.
import type { Box } from '../base/box.ts'
import type { Letter } from '../base/model.ts'
import { fits, inAddress, sizeOf } from './pictures.ts'
import { sha256 } from './letters.ts'
import { draw, fileFor, letterFile, type Drawn, type Load } from './make.ts'
import type { How, Label, Stuff } from './labels.ts'
import type { Kept } from './kept.ts'
import { agreedPage } from './older.ts'
import type { Picture } from './pdf.ts'
import { fileOf, type Sheet } from './sheet.ts'
import { zipOf } from './zip.ts'

const LARGE = 1_600
async function blobOf(box: Box, url: string): Promise<Blob | undefined> {
  const own = inAddress(url); if (own) return new Blob([own.bytes], { type: own.type })
  if (url.startsWith('kept:')) { const id = url.slice(5), kept = await box.source.openFile?.(id); if (kept) return kept; const at = box.one('file', id)?.url; return at ? blobOf(box, at) : undefined }
  if (!/^(https?:|blob:|\/|\.)/.test(url)) return undefined
  const got = await fetch(url, { signal: AbortSignal.timeout(20_000) }); return got.ok ? got.blob() : undefined
}
async function redrawn(blob: Blob, clear: boolean): Promise<Picture | undefined> {
  const url = URL.createObjectURL(blob), one = new Image()
  try {
    one.src = url; await one.decode()
    const by = Math.min(1, LARGE / Math.max(one.naturalWidth, one.naturalHeight)), sheet = document.createElement('canvas'), ink = sheet.getContext('2d')!
    sheet.width = Math.max(1, Math.round(one.naturalWidth * by)); sheet.height = Math.max(1, Math.round(one.naturalHeight * by))
    if (!clear) { ink.fillStyle = '#fff'; ink.fillRect(0, 0, sheet.width, sheet.height) }
    ink.imageSmoothingQuality = 'high'; ink.drawImage(one, 0, 0, sheet.width, sheet.height)
    const type = clear ? 'image/png' : 'image/jpeg', out = await new Promise<Blob | null>((done) => sheet.toBlob(done, type, 0.88))
    return out ? { bytes: new Uint8Array(await out.arrayBuffer()), type } : undefined
  } catch { return undefined } finally { URL.revokeObjectURL(url) }
}
const turned = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes.subarray(0, 64)).includes('Exif')
export const loadIn = (box: Box): Load => async (url) => {
  const blob = await blobOf(box, url)
  if (!blob) return undefined
  const type = blob.type.split(';')[0]!, own = fits({ bytes: new Uint8Array(await blob.arrayBuffer()), type }), size = own && sizeOf(own)
  return own && (type === 'image/svg+xml' || (Math.max(size!.wide, size!.tall) <= LARGE && !(type === 'image/jpeg' && turned(own.bytes)))) ? own : redrawn(blob, !/jpeg/.test(type) && blob.size < 400_000)
}
/** Before it goes out: each picture is what stands on the paper today, and is found again by what is in it. A server can draw it too. */
export async function settled(box: Box, sheet: Sheet): Promise<Sheet> {
  const load = loadIn(box), keep = async (url: string) => { const one = await load(url); if (!one || !box.source.keepFile) return url; const id = `paper-${sha256(one.bytes).slice(0, 40)}`; await box.source.keepFile(id, new Blob([one.bytes as Uint8Array<ArrayBuffer>], { type: one.type })).catch(() => undefined); return `kept:${id}` }
  const { head } = sheet
  return { ...sheet, ...(head?.logo ? { head: { ...head, logo: { ...head.logo, url: await keep(head.logo.url) } } } : {}), blocks: await Promise.all(sheet.blocks.map(async (one) => (one.is === 'picture' ? { ...one, url: await keep(one.url), from: one.url } : one))) }
}

export const preview = (box: Box, sheet: Sheet): Promise<Drawn> => draw(sheet, loadIn(box))
export function saveAs(bytes: Uint8Array<ArrayBuffer>, name: string, type = 'application/pdf') {
  const link = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type })); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
const by = (box: Box) => box.one('house', 'house')?.name ?? ''
export const savePaper = async (box: Box, sheet: Sheet, at = Date.now()) => saveAs(await fileFor(sheet, by(box), at, loadIn(box)), fileOf(sheet))
/** What somebody signed, each with the page that proves it, in one file. */
export async function saveSigned(box: Box, papers: Kept[], name: string) {
  const load = loadIn(box), files: { name: string; bytes: Uint8Array }[] = []
  for (const one of papers) files.push({ name: fileOf(one), bytes: 'letter' in one ? await letterFile(box, one.letter, load) : await fileFor(agreedPage(box, one.paper), by(box), one.at, load) })
  saveAs(zipOf(files, Date.now()), fileOf({ title: name }, 'zip'), 'application/zip')
}
export const saveLetter = async (box: Box, letter: Letter) => saveAs(await letterFile(box, letter, loadIn(box)), fileOf(letter.sheet))
/** Straight to the printer: the file itself is printed, so what comes out is what was shown. */
export async function printBytes(bytes: Uint8Array<ArrayBuffer>) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), frame = document.createElement('iframe')
  frame.style.cssText = 'position:fixed;inline-size:0;block-size:0;border:0;inset-inline-end:0;inset-block-end:0'; frame.src = url
  frame.onload = () => { try { frame.contentWindow!.focus(); frame.contentWindow!.print() } catch { window.open(url, '_blank') } }
  document.body.append(frame); setTimeout(() => { frame.remove(); URL.revokeObjectURL(url) }, 10 * 60_000)
}
export const printLetter = async (box: Box, letter: Letter) => printBytes(await letterFile(box, letter, loadIn(box)))
export const printPaper = async (box: Box, sheet: Sheet) => printBytes(await fileFor(sheet, by(box), Date.now(), loadIn(box)))

let there: Promise<void> | undefined
/** The letters of the paper, for the preview: the same the file is written with. */
export const lettersHere = (): Promise<void> => (there ??= import('./ttf.ts').then(async ({ letters }) => { for (const [as, weight, style] of [['plain', '400', 'normal'], ['bold', '600', 'normal'], ['slant', '400', 'italic']] as const) { const face = new FontFace('ws-paper', letters[as] as Uint8Array<ArrayBuffer>, { weight, style }); document.fonts.add(await face.load()) } }))
/** A file of labels. The printer is told to leave the size as it is, or they miss the sheet. */
export async function labelsOut(labels: Label[], stuff: Stuff, how: How, about: { title: string; by: string; lang: string }, as: 'save' | 'print') {
  const [{ layLabels }, { pdfOf }, { faces, letters }] = await Promise.all([import('./labels.ts'), import('./pdf.ts'), import('./ttf.ts')])
  const bytes = await pdfOf(layLabels(labels, stuff, faces, how), letters, { ...about, at: Date.now(), exact: true })
  return as === 'save' ? saveAs(bytes, fileOf(about)) : printBytes(bytes)
}
