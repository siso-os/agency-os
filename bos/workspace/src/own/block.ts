// origin: siso build. A block of a business's own: a place in this workspace that only this business has. It stands in `own/<name>/` beside
// `src/`, never in it, so a newer workspace is laid down round it and not one line of it is lost.
//   own/debts/block.tsx     export default block((t) => ({ id: 'debts', label: t('Debts', 'Công nợ'), icon: <HandCoins />, page: late(() => import('./page.tsx')) }))
//   own/debts/server.ts     what it asks of a server, when it has one (`../server/own.ts`)
import { GATHERED_FEW } from '../base/gather.ts'
import type { House } from '../base/model.ts'
import type { Module } from '../modules.tsx'

export type Lang = 'en' | 'vi'
export interface Block extends Module {
  /** What it is for, in a line: stands beside its switch in the settings. */
  line?: string
  /** The place of the workspace it does the work of: that one is away while this one is on, and back when this one goes off. */
  instead?: string
  /** The money its figures are in, where they are not the house's by themselves (an app of its own behind it): it does not open in a house that
   *  counts in another, because the same number would be worth something else. */
  currency?: string
  /** It brings a menu and a bar of its own: ours are away while it is open, behind a small tab at the edge of the window. Ctrl Shift K is ours in there. */
  alone?: boolean
  /** A running app supplies its own brand, navigation, search and notifications. Reserve a row for switching places.
   *  Set brandOnPhone if the app drops its own logo on small screens. */
  ownFrame?: true | { brandOnPhone: boolean }
  /** Other blocks it cannot do without: they go on with it. */
  needs?: string[]
  /** The address this place has in the app that runs behind this workspace (running.ts): "/m/debt", or "/m/debt/*" with all that lies under it.
   *  A link there leads here while this block is on, and to that app's own screen while it is off. */
  behind?: string | string[]
  /** That app draws it itself. */
  runs?: boolean
  /** What is said in CSS of that app's own page while this place is open: its menu is out of sight. */
  away?: string
}
/** The places that take part just now, for what has to know them outside a page: where a link of the app behind leads. */
export const now: { all: Module[] } = { all: [] }
export const taking = (all: Module[]) => (now.all = all)
export type MakeBlock = (t: (en: string, vi: string) => string, lang: Lang) => Block
/** Written the way the workspace's own places are, so a block that turns out good for everybody moves into `src/all.tsx` as it is. */
export const block = (make: MakeBlock): MakeBlock => make

/** The folder a block stands in is its name: one name for its address, its switch and its server. */
export const folderOf = (file: string) => file.split('/').at(-2) ?? ''
export function made(files: Record<string, { default: MakeBlock }>, lang: Lang): Block[] {
  return Object.entries(files).sort(([a], [z]) => (a < z ? -1 : 1)).map(([file, { default: make }]) => {
    const one = make((en, vi) => (lang === 'vi' ? vi : en), lang), folder = folderOf(file)
    if (one.id !== folder) throw new Error(`own/${folder}/block.tsx calls itself "${one.id}": a block is called what its folder is called`)
    return one
  })
}
/** The places of the workspace with a business's own among them, after its own day: what only they have is what they came for. A newer workspace may
 *  bring a place whose name one of theirs has already: theirs keeps the name and ours stays away, so an update shuts nobody's door. */
export function among(places: Module[], blocks: Block[]): Module[] {
  const names = new Set(places.map((one) => one.id)), theirs = new Set(blocks.map((one) => one.id)), day = places.findIndex((one) => one.id === 'day')
  for (const { id, instead, needs } of blocks) {
    if (instead && !names.has(instead)) throw new Error(`own/${id}: there is no place "${instead}" to stand in for`)
    for (const need of needs ?? []) if (!blocks.some((one) => one.id === need)) throw new Error(`own/${id} needs own/${need}, which is not there`)
  }
  // One of its screens alone would lead to addresses that nobody has.
  const some = blocks.find((one) => one.runs); if (some && !blocks.some((one) => one.runs && [one.behind].flat().includes('/*'))) throw new Error(`own/${some.id} is a screen of an app that runs behind, and the app itself has no block: one with \`behind: '/*'\` (\`aside: true\` keeps it out of the menu)`)
  const core = new Map(places.map((one) => [one.id, one]))
  const merged = blocks.map((one) => { const base = core.get(one.id); return base ? { ...base, ...one } : one })
  const ours = (some: Module[]) => some.filter((one) => !theirs.has(one.id))
  // The Library comes with most businesses and is as everyday as Docs: it stands beside it, and not among what only they have.
  const [library, only] = [merged.filter((one) => one.id === 'library'), merged.filter((one) => one.id !== 'library')], all = [...ours(places.slice(0, day + 1)), ...only, ...ours(places.slice(day + 1))], docs = all.findIndex((one) => one.id === 'docs')
  return docs < 0 ? [...all, ...library] : all.toSpliced(docs + 1, 0, ...library)
}
/** Pages only some businesses have a use for: off until somebody turns them on. All others are there from the first day. */
export const FEW: ReadonlySet<string> = new Set([...GATHERED_FEW, 'whatsapp', 'client-desk', 'task-os', 'haravan'])
/** Is this place on? None named: all but the few are. `-till` names one that is off, `+shows` one of the few that is on, and then all the others are as they
 *  come, also those a later update brings. */
export const isOn = (house: Pick<House, 'places' | 'shut'>, id: string) => (house.shut?.[id] !== undefined ? false : named(house) ? house.places.includes(id) : FEW.has(id) ? house.places.includes(`+${id}`) : !house.places.includes(`-${id}`))
/** For an agent, after it wrote something whose page nobody has here yet. An owner turns pages on, never an agent. */
export const offWords = (house: Pick<House, 'places'> | undefined, id: string, name: string) => (house && !isOn(house, id) ? `The page ${name} is switched off here, an owner can switch it on in Settings` : '')
/** An older house names the places that are on, and keeps doing so. */
export const named = (house: Pick<House, 'places'>) => house.places.some((one) => !/^[-+]/.test(one))
/** What the others stand on: a person's own page, a row, a page, what waits for somebody's yes. Off, these are only out of the menu, so no link ends at a shut door. */
export const GROUND: ReadonlySet<string> = new Set(['people', 'tables', 'docs', 'files', 'talk', 'yes', 'agents'])
/** Core aside pages that stay reachable even when a client replaces their screen from `own/`. */
const CORE_ASIDE: ReadonlySet<string> = new Set(['paper', 'dept', 'problems', 'begin', 'print', 'settings'])
/** What takes part at all: a block that is off waits nowhere, is found by nobody and opens nothing. */
export const present = (all: Module[], house: Pick<House, 'places'>, own: ReadonlySet<string>) => all.filter((one) => isOn(house, one.id) || GROUND.has(one.id) || CORE_ASIDE.has(one.id) || (!own.has(one.id) && !!one.aside))
/** The block that does the work of this place just now, if one does. */
export const insteadOf = (all: Module[], house: Pick<House, 'places'>, id: string) => all.find((one) => (one as Block).instead === id && isOn(house, one.id)) as Block | undefined
/** What stands in the menu: what is on, but for what a block of their own stands in for. */
export const standing = (all: Module[], house: Pick<House, 'places'>) => all.filter((one) => !one.aside && isOn(house, one.id) && !insteadOf(all, house, one.id))
/** The list of what is on after one switch: with what it needs, or without what needs it. */
export function turned(all: Module[], house: Pick<House, 'places'>, id: string, on: boolean): string[] {
  const places = all.filter((one) => !one.aside) as Block[], now = new Set(places.filter((one) => isOn(house, one.id)).map((one) => one.id))
  const go = (one: string) => { if (now.has(one) === on) return; if (on) now.add(one); else now.delete(one); for (const next of on ? places.find((each) => each.id === one)?.needs ?? [] : places.filter((each) => each.needs?.includes(one)).map((each) => each.id)) go(next) }
  go(id)
  return named(house) ? places.filter((one) => now.has(one.id)).map((one) => one.id) : places.filter((one) => now.has(one.id) === FEW.has(one.id)).map((one) => `${FEW.has(one.id) ? '+' : '-'}${one.id}`)
}

/** Settings stays in the shell. Named places keep later additions opt-in. */
export const AGENCY_CORE = ['home', 'yes', 'day', 'customers', 'tables', 'money', 'inbox', 'people', 'docs', 'agents'] as const
