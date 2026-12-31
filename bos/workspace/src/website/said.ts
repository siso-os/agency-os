// origin: siso build. A website as an agent names it: read where the agent's tools run, and handed on as if the agent had said it all.
import { theirs } from '../base/theirs.ts'
import { logoFrom } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Reached } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import type { SaidHouse } from '../hands/shape.ts'
import { drawnAlone, readWebsite, stylesOf, twice, wordsOf } from './read.ts'
import { tradeOf } from './trade.ts'

export interface SaidSite { house: SaidHouse; /** The nearest of the businesses that stand ready. */ like?: string; /** What was found, for the agent. */ told: string }
/** Those that were read. A tool answers at once, so it finds its website here; words are why there is none. */
const SITES = new Map<string, SaidSite | string>()
/** A business that has written an amount keeps the money it is in. */
export const hasNoPrices = (box: Pick<Box, 'all'>) => !box.all('bill').length && !box.all('offer').some((one) => one.price)
export const siteSaid = (address: string): SaidSite | string => SITES.get(fold(address.trim())) ?? 'That website has not been read yet. Say the same again.'

async function written({ blob, type }: Reached): Promise<string> { let all = ''; const bytes = new Uint8Array(await blob.arrayBuffer()); for (let n = 0; n < bytes.length; n += 8_192) all += String.fromCharCode(...bytes.subarray(n, n + 8_192)); return `data:${type.split(';')[0]};base64,${btoa(all)}` }
/** The first that a business can wear. */
async function logoOf(marks: { url?: string; svg?: string }[], reach: (address: string) => Promise<Reached>): Promise<string | undefined> {
  for (const { url, svg } of marks.slice(0, 4)) {
    try { const got = svg ? null : await reach(url!), logo = svg ? drawnAlone(svg) : /svg/.test(got!.type) ? drawnAlone((await got!.blob.text()).replace(/^[\s\S]*?(?=<svg)/i, '').trim()) : await written(got!); logoFrom(logo); return logo } catch { /* The next one, then. */ }
  }
}
/** Only the front page: an agent says whose website it is, not what to ask of it. */
export async function readSite(address: string, reach: (address: string) => Promise<Reached>): Promise<void> {
  const said = address.trim(), key = fold(said); if (typeof SITES.get(key) === 'object') return
  if (SITES.size > 40) SITES.clear()
  try {
    const page = await twice(reach, `${new URL(/^https?:\/\//i.test(said) ? said : `https://${said}`).origin}/`), html = await wordsOf(page), sheets = await Promise.all(stylesOf(html, page.at).map((one) => reach(one).then(wordsOf, () => ''))), seen = readWebsite(html, page.at, sheets), logo = await logoOf(seen.marks, reach), near = tradeOf(seen.words), own = seen.sure || !logo ? seen.colours[0] : undefined
    SITES.set(key, { house: { name: seen.name, ...(seen.line ? { line: seen.line } : {}), ...(logo ? { logo } : {}), ...(own ? { look: own } : {}), ...(seen.letters ? { letters: seen.letters } : {}), ...(seen.currency ? { currency: seen.currency } : {}) },
      ...(near ? { like: near.id } : {}), told: [`## ${new URL(page.at).hostname}`, `Name: ${theirs(seen.name)}`, seen.line && `Line: ${theirs(seen.line)}`, `Logo: ${logo ? 'found' : 'none found'}`, seen.colours.length && `Colours: ${seen.colours.join(', ')}`, seen.currency && `Money: ${seen.currency}`, seen.phone && `Phone: ${seen.phone}`, seen.email && `Email: ${seen.email}`, seen.place && `Address: ${theirs(seen.place)}`, near && `Nearest ready-made business: like "${near.id}"`].filter(Boolean).join('\n') })
  } catch (error) { SITES.set(key, error instanceof TypeError ? 'That is not the address of a website.' : (error as Error).message) }
}
