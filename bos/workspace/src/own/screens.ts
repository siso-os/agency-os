// origin: siso build. The screens an app behind has, as its own menu names them: learned from its page while it is open, so that the search
// reaches all of them on the first day and nobody writes a list. Kept on this device, for this person: the menu is what they may see.
export type Screen = [address: string, name: string]
const KEY = 'ws-own-screens', MOST = 200
const name = (person: string) => `${KEY} ${person}`, last = new Map<string, Screen[]>()
export function screensOf(person: string): Screen[] {
  const key = name(person), had = last.get(key); if (had) return had
  let kept: Screen[] = []
  try { const said: unknown = JSON.parse(localStorage.getItem(key) ?? '[]'); if (Array.isArray(said)) kept = said.filter((one): one is Screen => Array.isArray(one) && typeof one[0] === 'string' && one[0].startsWith('/') && typeof one[1] === 'string') } catch { /* it is learned again */ }
  last.set(key, kept); return kept
}
export function learn(person: string, seen: Screen[]): void {
  const was = screensOf(person), all = new Map(was), before = JSON.stringify(was)
  for (const [at, called] of seen) all.set(at, called)
  const now = [...all].slice(-MOST); if (JSON.stringify(now) === before) return
  last.set(name(person), now); try { localStorage.setItem(name(person), JSON.stringify(now)) } catch { /* it lasts for this page then */ }
}
/** The links of its menus, by their words. */
export function menuOf(page: Document): Screen[] {
  const all = new Map<string, string>()
  for (const link of page.querySelectorAll<HTMLAnchorElement>(':is(nav, aside, [role=navigation], [role=menu]) a[href]')) {
    const to = new URL(link.href, page.baseURI), words = (link.innerText || link.getAttribute('aria-label') || link.title || '').split('\n').map((one) => one.trim()).filter((one) => /\p{L}/u.test(one))[0]
    if (to.origin === page.location.origin && words && words.length <= 60 && !all.has(to.pathname + to.search)) all.set(to.pathname + to.search, words)
  }
  return [...all]
}
