// origin: siso build. A workspace is a list of modules. Each one is a place in the top edge, what it finds, what it can start, and
// how much waits in it. A business's own module (bookings, stock, cases) is one more entry here and gets all of that.
import { useAsksHere } from './asks-late.ts'
import type { Rank } from './base/need.ts'
import type { Outline } from './base/outline.ts'
import { needsOf, placed, type Need, type Needs } from './needs.ts'
import { useAnswering } from './answering.ts'
import type { Change, Kind } from './base/model.ts'
import type { Days } from './calendar/dated.ts'
import { createContext, use, useEffect, useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import { useAll, useBox, useHouse, useMe, type Box } from './base/box.ts'
import { OWN } from './own/find.ts'
import { hrefOn, pageOfHref, pageOn } from './roles/pages.ts'
export { hrefOn, pageOfHref, pageOn }

export interface FindResult { words: string; undo?: () => Promise<string>; open?: string }
/** The record supplies commands. Resolve choices on demand, and recheck access when a command runs. */
export interface FindAction {
  id: string; label: string; icon?: ComponentType; primary?: boolean; /** Safe without a connection. */ offline?: boolean; /** What it is now, or what tells two of a name apart. */ detail?: string; /** Whose face stands before it. */ who?: string
  choices?: () => FindAction[]
  date?: string
  run?: (value?: string) => Promise<FindResult>
}
export interface Found { actions?: () => FindAction[]; id: string; title: string; line?: string; icon: ReactNode; href: string; /** Higher stands first. */ worth?: number; /** When it was created or changed: newer ranks higher among equal matches. */ at?: number }
export interface Start { id: string; label: string; icon: ReactNode; /** Makes it and gives the address to open. */ run: (box: Box) => string; /** Whether it is for whoever looks. Left out: for everybody who has the page. */ may?: (box: Box) => boolean }
/** An answer. `opens`: it goes to a page, so it can only be given inside. */
export interface Said { label: string; run: () => unknown; opens?: true; /** There is nothing to take back in it, so it goes at the press and no wait stands before it. It ends when it is done, and throws when it could not be. */ now?: { going: string; did: string; not: string } }
/** Something that stands still until this person says something: a yes, a no, or that they have read it. */
export interface Ask { /** Alternatives that open a draft. Never interpreted as a yes or no. */ choices?: { label: string; href: string }[]; id: string; title: string; /** What it is, for the order (`base/need.ts`), where that does not follow from the rest. */ need?: Rank; /** A task with their name on it, and no question of anybody's. */ task?: true; /** The changes its yes would lay down, for whoever is asked where they cannot be opened. */ changes?: Change[]; /** All its yes is said to, where that is not what its id names. */ whole?: [Kind, object][]; /** What is agreed to does not stand in these words: a text, a page. It has to be looked at. */ unseen?: true; line?: string; /** What comes of it when nobody does it, from what is known: nothing is known, and nothing is said. */ unless?: string; at: number; /** After this it is of no use any more, or late. */ until?: number; /** Whose it is. */ by?: string; /** Somebody's own app asks it, in their name. */ app?: string; /** What it comes to, in the house's smallest coin (`chat/card.ts`): more than the owner allows is not answered from a chat. */ worth?: number; /** What there is to know before a yes, each with its name. */ facts?: [name: string, value: string][]; href: string; yes?: Said; no?: Said; /** A no that needs its reason: only where there is room to write one. */ refuse?: (why: string) => void }
export interface Module {
  id: string
  /** Record kinds read by this route, including its counters and cards. */
  data?: readonly Kind[]
  /** Nothing on it reads a product's long texts, so it does not wait for them (`base/far.ts`). Left out, they are all there before the page is drawn. */
  farTexts?: true
  label: string
  /** What it is for, in a line: stands beside its switch in the settings. */
  line?: string
  /** The name in a phone's bar, where the label is too long for it. */
  short?: string
  /** What it is called to somebody who may open only a part of it; nothing said, its label. The menu never names what they may not see. */
  named?: (box: Box) => string | undefined
  icon: ReactNode
  /** The drawn mark it goes by (`@siso-blocks/bos/marks`), where that is not the one with its own id. */
  mark?: string
  /** The outline shown while its code or data is on its way (`base/outline.ts`). Default `list`. */
  outline?: Outline
  /** The page. `path` is what follows the module in the address: "#/docs/abc" gives ['abc']. The one thing to do on it is a
   *  `<Do>` (base/do.tsx) at the end of its first row, as a child of `<Head>`: the top edge is the same on every page. */
  page: ComponentType<{ path: string[] }>
  /** The page draws its own panes to the edge of the sheet, up under the frame's edge (`--notch-clear` is how far it reaches in). Left out,
   *  the workspace gives it room and a scroll. */
  bleed?: boolean
  /** How many steps in this is; none for its first page and its own tabs. Left out, every word of the address is one. On a phone a
   *  step slides in, and the top edge has the way back. */
  deep?: (path: string[]) => number
  /** On a phone this takes the whole screen, and the bar at the thumb is away: a talk, a drawing. */
  whole?: (path: string[]) => boolean
  /** Not in the top edge: reached from elsewhere (settings, a person). */
  aside?: boolean
  /** What waits for this person here. The first page gathers it from every module, and the top edge counts it. */
  asks?: (box: Box) => Ask[]
  /** A list of its own to work off (messages not read, calls to make): its figure in the menu. It never counts among what waits for this person. */
  waits?: (box: Box) => number
  /** While this one is in the menu, that one is not: its work is done from here, and its address still opens. */
  instead?: string
  /** Every yes there is to say is gathered here, whichever module asks for it: that is its figure. */
  gathers?: boolean
  /** What it shows on the first page, the most telling first (home/cards.tsx). A card with nothing to say gives nothing. */
  cards?: ComponentType[]
  /** A first page of its own, for a block of a business's own. It stands only for who may open this module, and hands the usual page (`fallback`) back
   *  wherever it has nothing to say. With two of them, the first in the menu has it. */
  home?: ComponentType<{ box: Box; now: number; fallback: ReactNode }>
  /** What of it stands in the calendar (calendar/dated.ts), from a file of its own. */
  days?: () => Promise<{ default: Days }>
  /** What the search finds here. `words` are folded (no capitals, no marks) and never empty. Ours are in `finds.tsx`, with what can be started. */
  find?: (box: Box, words: string[]) => Found[]
  starts?: Start[]
  /** Its own pages, to go straight to one: they stand in the search before anything is typed. */
  pages?: (box: Box) => Found[]
}
export const ModulesContext = createContext<Module[]>([])
/** Every one there is, a block of their own that is off too: the settings need it to put it on again. */
export const EveryModule = createContext<Module[]>([])
/** Whether this person has a place, so nobody is sent to one that is not theirs. */
export function useHas(): (id: string) => boolean {
  const modules = use(ModulesContext), box = useBox(), house = useHouse(), me = useMe(), roles = useAll('role')
  return useMemo(() => {
    const open = modules.length ? new Set(modules.map((one) => one.id)) : null
    return (id: string) => (!open || open.has(id)) && pageOn(box, id, me, OWN)
  }, [modules, box, house, me, roles])
}
/** What a module is called here. */
export function useNames(): (id: string) => string { const every = use(EveryModule); return (id) => every.find((one) => one.id === id)?.label ?? '' }
/** The modules by the names this person knows them by (`named`), for the menu, the search and the phone's bar alike. */
export function useCalled(all: Module[]): Module[] {
  const box = useBox(), said = useSyncExternalStore(box.subscribe, () => all.map((one) => one.named?.(box) ?? '').join('\n'))
  return useMemo(() => { const names = said.split('\n'); return said.trim() ? all.map((one, n) => (names[n] ? { ...one, label: names[n], short: undefined } : one)) : all }, [all, said])
}
/** While a large list is on its way nobody can say what waits, and the page in front of it does not wait to hear. */
const COMING: Needs = { yours: [], agents: [], unread: [], is: 'coming', said: 'coming' }
/** Whether all that is asked about is here. What is not is fetched behind the page, once that stands. */
function useAllHere(): boolean {
  const box = useBox(), away = useSyncExternalStore(box.subscribe, () => box.away())
  useEffect(() => { if (away) box.ahead() }, [box, away])
  return !away
}
/** All that needs this person, once and in order, for whoever counts it or shows it. Drawn again when something of it changes, and not at every edit. */
function useNeedsIn(modules: Module[]): Needs {
  useAsksHere(); useAnswering()
  const box = useBox(), here = useAllHere(), now = () => (here ? needsOf(box, modules) : COMING), said = useSyncExternalStore(box.subscribe, () => now().said)
  return useMemo(now, [said, modules, box, here])
}
export const useNeeds = (): Needs => useNeedsIn(use(ModulesContext))
/** The figure of each place in the menu (`placed`), and all of it together for the bell. */
export function useWaits(modules: Module[]): { of: Map<string, number>; needs: Needs } {
  const box = useBox(), needs = useNeedsIn(modules), here = needs !== COMING, own = useSyncExternalStore(box.subscribe, () => modules.map((one) => (here ? one.waits?.(box) ?? '' : '')).join())
  return useMemo(() => { const of = placed(needs, modules); own.split(',').forEach((many, n) => { if (many !== '') of.set(modules[n]!.id, Number(many)) }); return { of, needs } }, [needs, own, modules])
}
/** What the modules ask of this person, without their own tasks. */
export function useAsks(): Need[] { const { yours } = useNeeds(); return useMemo(() => yours.filter((one) => !one.task), [yours]) }
