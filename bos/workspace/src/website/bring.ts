// origin: siso build. A website read for its business: the page and its styles, then every picture that could be the logo, looked at like
// one somebody dropped in, then the photos. What is found is told as it is found, so there is something to see from the first second.
import type { Logo } from '@siso-blocks/bos'
import type { Reached } from '../base/model.ts'
import { readPicture } from '../base/parts.tsx'
import { takeLogo } from '../settings/take-logo.ts'
import { alike, drawnAlone, readWebsite, stylesOf, twice, wordsOf, type Seen } from './read.ts'

export interface Found extends Omit<Seen, 'marks' | 'pictures' | 'words'> {
  at: string; host: string; words: string; logos: { logo: Logo; colours: string[] }[]; /** Written out, small enough to keep. */ photos: string[]
}
export type Reach = (address: string) => Promise<Reached>

const drawing = (svg: string) => new Blob([drawnAlone(svg)], { type: 'image/svg+xml' })
const isPicture = ({ type, blob }: Reached) => type.startsWith('image/') && blob.size > 60
const typed = ({ blob, type }: Reached) => new Blob([blob], { type: type.split(';')[0] })

/** As many logos and photos as there is room to choose from. */
const LOGOS = 4, PHOTOS = 4, WIDE = 900
export async function bring(address: string, reach: Reach, tell: (now: Found) => void): Promise<Found> {
  const page = await twice(reach, address), html = await wordsOf(page), sheets = await Promise.all(stylesOf(html, page.at).map((one) => reach(one).then(wordsOf, () => ''))), { marks, pictures, ...seen } = readWebsite(html, page.at, sheets), own = seen.colours
  let now: Found = { ...seen, colours: [], at: page.at, host: new URL(page.at).hostname.replace(/^www\./, ''), logos: [], photos: [] }
  const set = (part: Partial<Found>) => { now = { ...now, ...part }; tell(now) }
  set({})
  const taken = marks.map(async ({ url, svg }) => { const got = svg ? null : await reach(url!); if (got && !isPicture(got)) return null; return takeLogo(svg ? drawing(svg) : typed(got!)) }).map((one) => one.catch(() => null))
  // In the order of how sure each is, whichever came first; the same one twice is one.
  for (const one of taken) {
    const got = await one; if (!got || now.logos.length >= LOGOS || now.logos.some((each) => each.logo.url === got.logo.url)) continue
    const logos = [...now.logos, got], lead = logos[0]!.colours.filter(Boolean)
    // What the logo is drawn in is the business's colour, before anything the page says.
    set({ logos, colours: [...lead, ...own].reduce<string[]>((all, hex) => (all.some((each) => alike(each, hex)) ? all : [...all, hex]), []).slice(0, 6) })
  }
  if (!now.colours.length && own.length) set({ colours: own.slice(0, 6) })
  for (const one of pictures.map((url) => reach(url).then(async (got) => { if (!isPicture(got) || got.type.includes('svg')) return null; const blob = typed(got), { width, height } = await createImageBitmap(blob); return width >= WIDE && width > height * 1.15 ? readPicture(blob) : null }).catch(() => null))) { const got = await one; if (got && now.photos.length < PHOTOS) set({ photos: [...now.photos, got] }) }
  return now
}
