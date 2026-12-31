// origin: siso build. Which address of the app that runs behind belongs to which place here. A block says it with `behind`: "/m/debt" is that
// one page, "/m/debt/*" all that lies under it too, "/*" the whole app. The longest wins, so a screen that has moved over takes its address
// with it, and gives it back when its block goes off: no list to keep, and nobody has to change a link.
export interface Claims { id: string; behind?: string | string[]; /** That app draws it itself. */ runs?: boolean }
const claims = (one: Claims) => [one.behind ?? []].flat().map((said) => ({ one, base: said.replace(/\/\*$/, ''), all: said.endsWith('/*') }))
const plain = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path)
/** Whose address this is: "/m/debt/7". */
export function placeOf(path: string, places: Claims[]): { one: Claims; base: string; rest: string } | null {
  const at = plain(path), fits = places.flatMap(claims).filter(({ base, all }) => at === (base || '/') || (all && at.startsWith(`${base}/`)))
  // Two of the same length: the page alone before all that lies under it, and one that has moved over before one that has not.
  const [best] = fits.sort((a, z) => z.base.length - a.base.length || Number(a.all) - Number(z.all) || Number(!!a.one.runs) - Number(!!z.one.runs))
  // A server may have two pages at "/shops" and "/shops/": what it draws itself keeps its last stroke.
  return best ? { one: best.one, base: best.base, rest: (best.one.runs ? path : at).slice(best.base.length) } : null
}
const tailOf = ({ search, hash }: { search: string; hash: string }) => (search || (hash ? '?' : '')) + hash
/** "/m/debt/7?late=1" is "#/debt/7?late=1" where that screen has moved over, and "#/shop/m/debt/7?late=1" where it has not. Its first page is "#/shop/". */
export function hereOf(to: string, places: Claims[]): string | null {
  const at = new URL(to, 'http://there'), found = placeOf(at.pathname, places)
  return found && `#/${found.one.id}${found.rest || (found.base ? '' : '/')}${tailOf(at)}`
}
/** The other way round, for a place that app draws. Null: it is none. */
export function thereOf(hash: string, places: Claims[]): string | null {
  const [, id = '', rest = '', asked = ''] = /^#\/?([^/?]*)([^?]*)(.*)$/.exec(hash) ?? [], one = places.find((each) => each.id === id && each.runs), base = one && claims(one)[0]?.base
  // The frame shares this origin. A network-path reference would instead open another site.
  const path = base === undefined ? '' : base + rest || '/'
  if (!/^\/(?![/\\])/.test(path) || /[\t\r\n]/.test(path)) return null
  return `${path}${asked.replace(/^\?(?=#|$)/, '')}`
}
/** "#/shop" is the place itself: it opens as it was left. "#/shop/" is its first page. */
export const isBare = (hash: string) => /^#\/?[^/?]+$/.test(hash)
