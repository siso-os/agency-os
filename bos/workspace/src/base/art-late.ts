// The drawn families that are too large for the first page: each is fetched once, when something first asks for it (art.tsx).
const from = {
  ceramic: () => import('@siso-blocks/bos/marks').then((marks) => marks.ceramic()).then((all) => { all.layGlaze(); return all }),
  cards: () => import('@siso-blocks/bos/cards'), scenery: () => import('@siso-blocks/bos/scenery'), grounds: () => import('@siso-blocks/bos/grounds'), moments: () => import('@siso-blocks/bos/moments'),
  awards: () => import('@siso-blocks/bos/awards'), crew: () => import('@siso-blocks/bos/crew'), rooms: () => import('@siso-blocks/bos/rooms'), turns: () => import('@siso-blocks/bos/icon-moves'),
  small: () => import('./small.ts'),
}
export type Families = { [K in keyof typeof from]: Awaited<ReturnType<(typeof from)[K]>> }
const here: Partial<Families> = {}, asked = new Set<string>(), heard = new Set<() => void>()
export const family = <K extends keyof Families>(name: K): Families[K] | undefined => here[name]
/** Who shows one hears when its family has come; the first to ask fetches it. */
export const hears = Object.fromEntries(Object.entries(from).map(([name, load]) => [name, (tell: () => void) => {
  heard.add(tell)
  if (!asked.has(name)) { asked.add(name); load().then((all) => { Object.assign(here, { [name]: all }); for (const one of heard) one() }, () => { asked.delete(name) }) }
  return () => { heard.delete(tell) }
}])) as Record<keyof Families, (tell: () => void) => () => void>
