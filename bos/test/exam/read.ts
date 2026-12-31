// Another reader than the one that wrote it: what stands on each page of a file, where, and what goes along inside.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

export interface Word { text: string; x: number; y: number; wide: number; size: number }
export async function readPdf(bytes: Uint8Array) {
  const file = await getDocument({ data: bytes.slice(), useSystemFonts: false, verbosity: 0 }).promise, pages: Word[][] = [], links: string[] = []
  for (let n = 1; n <= file.numPages; n += 1) {
    const page = await file.getPage(n), { items } = await page.getTextContent({ disableNormalization: true })
    pages.push(items.flatMap((one) => ('str' in one && one.str.trim() ? [{ text: one.str, x: one.transform[4] as number, y: one.transform[5] as number, wide: one.width, size: one.transform[0] as number }] : [])))
    links.push(...(await page.getAnnotations()).flatMap((one: { url?: string }) => (one.url ? [one.url] : [])))
  }
  const about = (await file.getMetadata()).info as { Title?: string }, view = (await file.getPage(1)).view
  return { pages, links, title: about.Title, wide: view[2]!, tall: view[3]!, text: pages.map((page) => page.map((one) => one.text).join(' ')), beside: async (name: string) => { const [id] = [...(await file.getAttachments()) ?? []].find(([, one]) => one.filename === name) ?? []; return id === undefined ? undefined : (await file.getAttachmentContent(id)) as unknown as Uint8Array } }
}
