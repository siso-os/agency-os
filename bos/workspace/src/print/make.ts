// origin: siso build. From a paper to its file. The page and the server call the same, and only how a picture is fetched differs.
import { finishInBites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import type { Letter } from '../base/model.ts'
import { layInBites, type Laid } from './flow.ts'
import { proofOf } from './letters.ts'
import { sizeOf } from './pictures.ts'
import type { About, Picture } from './pdf.ts'
import { canonical, picturesOf, type Sheet } from './sheet.ts'

/** Fetches a picture by its address, or nothing when there is none that paper takes. */
export type Load = (url: string) => Promise<Picture | undefined>
export interface Drawn { laid: Laid; pictures: ReadonlyMap<string, Picture> }
/** Lays a paper out, with its pictures at hand. */
export async function draw(sheet: Sheet, load: Load): Promise<Drawn> {
  const { faces } = await import('./ttf.ts'), urls = [...new Set(picturesOf(sheet))]
  const pictures = new Map((await Promise.all(urls.map(async (url) => [url, await load(url).catch(() => undefined)] as const))).flatMap(([url, one]) => (one ? [[url, one] as const] : [])))
  return { laid: await finishInBites(layInBites(sheet, faces, (url) => { const one = pictures.get(url); return one && sizeOf(one) })), pictures }
}
async function write({ laid, pictures }: Drawn, about: About) { const [{ pdfOf }, { letters }] = await Promise.all([import('./pdf.ts'), import('./ttf.ts')]); return pdfOf(laid, letters, about, pictures) }
export const fileFor = async (sheet: Sheet, by: string, at: number, load: Load) => write(await draw(sheet, load), { title: sheet.title, by, lang: sheet.lang, at })
/** What was sent, as it was sent. Once it is signed, the page that proves it stands behind, and the paper goes along as data. */
export async function letterFile(box: Pick<Box, 'one'>, letter: Letter, load: Load) {
  const { sheet, signed } = letter, proof = proofOf(box, letter), first = await draw(sheet, load), last = proof && (await draw(proof, load))
  return write({ laid: { pages: [...first.laid.pages, ...(last?.laid.pages ?? [])], lost: first.laid.lost }, pictures: new Map([...first.pictures, ...(last?.pictures ?? [])]) }, { title: sheet.title, by: sheet.head?.name ?? '', lang: sheet.lang, at: signed?.at ?? letter.at, ...(signed ? { with: [{ name: 'paper.json', type: 'application/json', about: `SHA-256 ${letter.hash}`, bytes: new TextEncoder().encode(canonical(sheet)) }] } : {}) })
}
