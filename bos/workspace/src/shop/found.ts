// origin: siso build. How the shop is found, as its pages need it: its pages of words, the titles that differ from what a page is called, and what buyers said.
import type { Heading, Lang } from '../base/model.ts'
import { fits, hrefOf, isOpen } from '../help/pages.ts'
import { hrefOf as newsHref } from '../news/letters.ts'
import { isOn } from '../own/block.ts'
import { heardIn, type Heard } from '../found/heard.ts'
import { leafPath, leavesIn, outName, saidIn, shotsIn, type Shown } from '../found/leaf.ts'
import type { World } from '../base/line.ts'
import type { Goods } from './goods.ts'

export interface Found { leaves: Shown[]; headings: Map<string, Heading>; heard: Map<string, Heard>; /** What a page may call somebody, a day or another page. */ name: (of: string, id: string) => string; /** The page of words that is written there. */ byDoc: Map<string, Shown>; /** The help centre, while something is open in it: its address, and what in it answers a question. */ help?: { home: (lang: Lang) => string; fits: (asked: string, lang: Lang) => { title: string; href: string }[] }; /** Where somebody asks for our letters, while the shop asks for them too. */ news?: (lang: Lang) => string }
export function foundIn(here: World, goods: Goods): Found {
  const leaves = leavesIn(here), byDoc = new Map(leaves.flatMap((one) => Object.values(here.one('leaf', one.id)?.docs ?? {}).map((id) => [id, one] as const)))
  const house = here.one('house', 'house'), help = house && isOn(house, 'help') && isOpen(here) ? { home: (lang: Lang) => hrefOf(house, lang), fits: (asked: string, lang: Lang) => fits(here, asked, lang).map(({ page, doc }) => ({ title: doc.title, href: hrefOf(house, lang, page.slug) })) } : undefined
  return { leaves, byDoc, ...(help ? { help } : {}), ...(house && isOn(house, 'news') && !house.news?.shut && !house.news?.quiet ? { news: (lang: Lang) => newsHref(house, lang) } : {}), headings: new Map(here.all('heading').map((one) => [one.id, one])), heard: heardIn(here, goods), name: outName(here) }
}
/** Every picture these pages show. */
export const shotsOfFound = ({ leaves, heard }: Found): string[] => [...leaves.flatMap((one) => Object.values(one.said).flatMap((each) => shotsIn(each!.body).map((shot) => shot.url))), ...[...heard.values()].flatMap((one) => one.shown.flatMap((each) => each.photos))]
/** Which page of the list in the workspace this one is (`found/pages.ts`). */
export function pageId(parts: string[], goods: Goods, found: Found | undefined): string | undefined {
  const [what, name, id = ''] = parts
  return !parts.length ? 'home' : what === 'products' ? `p:${(goods.of.get(id) ?? goods.byId.get(id))?.id}` : what === 'collections' && parts.length === 3 ? `c:${id}` : what === 'read' ? `r:${found?.leaves.find((one) => one.slug === name)?.id}` : undefined
}
export const footLeaves = (found: Found | undefined, lang: Lang) => (found?.leaves ?? []).filter((one) => one.foot).map((one) => ({ path: leafPath(one.slug), title: saidIn(one, lang).title, lang: saidIn(one, lang).lang }))

export { oldUrls, oldHoldings, moveShop, exportMoves, type Redirect } from './move.ts'
