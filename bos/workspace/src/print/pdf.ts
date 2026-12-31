// origin: siso build. Writes a laid-out paper into a PDF: the letters it uses go along in it, so it looks the same everywhere, and the same paper
// always gives the same bytes. It needs no server and no browser, only this file: a page, a server and a worker at the edge all call it.
import { PDFDocument, PDFName, PDFString, PrintScaling, rgb, type PDFFont, type PDFImage } from '@cantoo/pdf-lib'
import * as fontkit from 'fontkit/core'
import { TTFFont } from 'fontkit/formats/TTFFont'
import { finishInBites } from '../base/bites.ts'
import type { Letters, Weight } from './face.ts'
import type { Laid, Page } from './flow.ts'

fontkit.registerFormat(TTFFont)

/** A picture as a file may hold it. An SVG is drawn in lines. */
export interface Picture { bytes: Uint8Array; type: 'image/png' | 'image/jpeg' | 'image/svg+xml' }
export interface About { title: string; by: string; lang: string; at: number
  /** A printer must not make it larger or smaller. */
  exact?: boolean
  /** Goes along inside the file, to be taken out and checked. */
  with?: { name: string; type: string; about: string; bytes: Uint8Array }[] }

const ink = (hex: string) => { const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255); return rgb(r ?? 0, g ?? 0, b ?? 0) }

export async function pdfOf(laid: Pick<Laid, 'pages'>, letters: Letters, about: About, pictures: ReadonlyMap<string, Picture> = new Map()): Promise<Uint8Array<ArrayBuffer>> {
  const file = await PDFDocument.create({ updateMetadata: false }), at = new Date(about.at)
  file.registerFontkit(fontkit as never)
  file.setTitle(about.title, { showInWindowTitleBar: true }); file.setAuthor(about.by); file.setLanguage(about.lang); file.setCreationDate(at); file.setModificationDate(at)
  if (about.exact) file.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None)
  const fonts = new Map<Weight, PDFFont>(), images = new Map<string, PDFImage>()
  const weights = new Set<Weight>(), urls = new Set<string>()
  await finishInBites(function* () {
    for (const page of laid.pages) {
      for (const op of page.ops) {
        if (op.t === 'text') weights.add(op.as)
        if (op.t === 'picture') urls.add(op.url)
      }
      yield
    }
  }())
  for (const as of weights) fonts.set(as, await file.embedFont(letters[as], { subset: true, features: { liga: false, kern: false } }))
  for (const url of urls) { const one = pictures.get(url); if (one && one.type !== 'image/svg+xml') images.set(url, await (one.type === 'image/png' ? file.embedPng(one.bytes) : file.embedJpg(one.bytes))) }
  await finishInBites(function* () {
    for (const page of laid.pages) yield* draw(file, page, fonts, images, pictures)
  }())
  for (const one of about.with ?? []) await file.attach(one.bytes, one.name, { mimeType: one.type, description: one.about, creationDate: at, modificationDate: at })
  return new Uint8Array(await file.save())
}
function* draw(file: PDFDocument, { wide, tall, ops }: Page, fonts: Map<Weight, PDFFont>, images: Map<string, PDFImage>, pictures: ReadonlyMap<string, Picture>) {
  const page = file.addPage([wide, tall]), links: ReturnType<typeof file.context.register>[] = []
  for (const [n, op] of ops.entries()) {
    if (n % 16 === 0) yield
    if (op.t === 'text') page.drawText(op.text, { x: op.x, y: tall - op.y, size: op.size, font: fonts.get(op.as)!, color: ink(op.ink) })
    else if (op.t === 'line') page.drawLine({ start: { x: op.x, y: tall - op.y }, end: { x: op.to, y: tall - op.y }, thickness: op.w, color: ink(op.ink) })
    else if (op.t === 'box') page.drawRectangle({ x: op.x, y: tall - op.y - op.tall, width: op.wide, height: op.tall, ...(op.ink ? { color: ink(op.ink) } : {}), ...(op.edge ? { borderColor: ink(op.edge), borderWidth: op.w ?? 1 } : {}) })
    else if (op.t === 'path') page.drawSvgPath(op.d, { x: op.x, y: tall - op.y, scale: op.by, ...(op.w ? { borderColor: ink(op.ink), borderWidth: op.w, borderLineCap: 1 } : { color: ink(op.ink) }) })
    else if (op.t === 'picture') { const image = images.get(op.url), one = pictures.get(op.url); if (image) page.drawImage(image, { x: op.x, y: tall - op.y - op.tall, width: op.wide, height: op.tall }); else if (one) page.drawSvg(new TextDecoder().decode(one.bytes), { x: op.x, y: tall - op.y, width: op.wide, height: op.tall }) }
    else links.push(file.context.register(file.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [op.x, tall - op.y - op.tall, op.x + op.wide, tall - op.y], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(op.href) } })))
  }
  if (links.length) page.node.set(PDFName.of('Annots'), file.context.obj(links))
}
