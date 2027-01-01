// origin: siso build. Somebody's own AI app, or a key of their own: which apps an owner lets in, what each may do as the person it works for, and
// who may have one. Pure, so the server and a page say the same. An app never does more than its person: what is said here only takes away.
import type { World } from '../base/line.ts'
import { exceptions } from '../roles/api.ts'
import type { House, Leash, Person, Reach } from '../base/model.ts'

/** An owner's rules (`House.apps`). `from`: the apps let in, by the ids below or by the name of a website. `plain`: people without a role may too. */
export interface AppRules { on?: boolean; from: string[]; plain?: boolean }
/** Rules for staff personal AI access at `/mcp` (`House.ownAi`). When `on` is true, `/mcp` fails closed to the allowlist of open tools. */
export interface OwnAiRules { on?: boolean; deputyRoles: string[]; contentRoles: string[]; /** Optional allowlist of direct content tools for `contentRoles` (from old `agent_bac0_cua` / `agent_bac0_cong_cu`). Undefined keeps the default set for backwards compatibility. */ contentTools?: string[]; deputyDirect?: boolean; productCap: number; priceBandPct: number }
/** What the first question picks (`Linked.for`): `app` signed in by itself, the others are keys made for one thing. */
export type AppFor = 'write_specs' | 'app' | 'read' | 'lists' | 'goods' | 'pages' | 'all'
/** One that is connected, as its person and the owners see it. Never the key itself: only how it ends. */
export interface Linked { id: string; person: string; kind: 'app' | 'key'; for: AppFor; name: string; /** Where the way back leads: "claude.ai". */ host?: string; /** It reads and changes nothing. */ reads: boolean; end?: string; at: number; until: number; used?: number }
/** What the page asks before an app is let in. */
export interface LetIn { name: string; /** Where they go back to. */ host: string; /** Who says so of itself: the address the app is described at. */ by?: string; /** A program on somebody's own computer: nobody can say which. */ computer: boolean; /** It asked to change things as well. */ writes: boolean; /** Where the browser came from is one of the known ones. */ known: boolean }
export interface AppsSource {
  /** `at`: the address an app is given. Null when this business has none it can rely on. */
  list(): Promise<{ all: Linked[]; at: string | null }>
  ask(id: string): Promise<LetIn>
  /** Yes or no. Gives the address the browser goes on to. */
  answer(id: string, yes: boolean, reads: boolean): Promise<string>
  make(what: Exclude<AppFor, 'app'>, name: string): Promise<Linked & { key: string }>
  end(id: string): Promise<void>
  /** Every one of a person, everyone else (`'others'`), or everybody (`null`), for an owner. */
  endAll(person: string | null, except?: string): Promise<void>
}

/** Known by where the browser goes back to, never by what an app calls itself. */
export const KNOWN: Record<string, { name: string; hosts: string[] }> = {
  claude: { name: 'Claude', hosts: ['claude.ai', 'claude.com'] },
  chatgpt: { name: 'ChatGPT', hosts: ['chatgpt.com'] },
  muse: { name: 'Muse', hosts: ['meta.ai', 'muse.meta.ai'] },
}
/** Programs on somebody's own computer, like Claude Code: they answer at an address no website has. */
export const COMPUTER = 'computer'
export const START_WITH = Object.keys(KNOWN)
/** Two for each person, thirty days each. */
export const MOST_KEYS = 2, KEY_LASTS = 30 * 86_400_000

const LOOPBACK = new Set(['127.0.0.1', '[::1]', 'localhost'])
export const isComputer = (host: string): boolean => LOOPBACK.has(host)
export const knownAs = (host: string): string | undefined => Object.keys(KNOWN).find((id) => KNOWN[id]!.hosts.includes(host))
/** Is this website, or this computer, one an owner lets in? The whole name has to fit: "claude.ai.example" is another. */
export const letsIn = (rules: AppRules | undefined, host: string): boolean => { if (!rules?.on) return false; const id = isComputer(host) ? COMPUTER : knownAs(host); return rules.from.includes(id ?? host) }
/** The name of a website as an owner types it, or null. */
export function hostOf(typed: string): string | null {
  const said = typed.trim().toLowerCase(), whole = /^https?:\/\//.test(said) ? said : `https://${said}`
  if (!URL.canParse(whole)) return null
  const { hostname, port } = new URL(whole)
  return !port && /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(hostname) ? hostname : null
}


/** May this one have an app or a key at all? An owner when it is on; somebody with roles when one of them says so; a guest and an agent never. */
export function mayConnect(here: World, me: Person | undefined): boolean {
  const rules = here.one('house', 'house')?.apps
  if (!rules?.on || !me || me.agent || me.left || me.access === 'guest') return false
  if (me.access === 'owner') return true
  if (exceptions(here.all('person')).get(me.id)?.rights?.includes('apps')) return false
  const roles = here.all('role').filter((one) => me.roles?.includes(one.id))
  return roles.length ? roles.some((one) => one.apps) : !!rules.plain
}

/** An app in the middle of its work: what it may do on its own, only after its person's yes, or not at all. */
export interface App { write_specs?: boolean; id: string; name: string; may: Record<Reach, Leash>; /** Only what is for sale, and what is written about it. */ goods?: boolean; reads: boolean }
const NEVER: Record<Reach, Leash> = { rows: 'never', pages: 'never', talk: 'never', customers: 'never', days: 'never', money: 'never', setup: 'never', people: 'never', delete: 'never' }
/** Words in somebody's own name, money and what goes away wait for that person. Who may do what here is never an app's to touch. */
export const MAY: Record<AppFor, Record<Reach, Leash>> = {
  app: { rows: 'alone', pages: 'alone', talk: 'asks', customers: 'asks', days: 'alone', money: 'asks', setup: 'asks', people: 'never', delete: 'asks' },
  all: { rows: 'alone', pages: 'alone', talk: 'asks', customers: 'asks', days: 'alone', money: 'asks', setup: 'asks', people: 'never', delete: 'asks' },
  write_specs: NEVER, read: NEVER, lists: { ...NEVER, rows: 'alone' }, goods: { ...NEVER, rows: 'alone', pages: 'alone' }, pages: { ...NEVER, pages: 'alone' },
}
export const appOf = ({ id, name, for: what, reads }: Linked): App => ({ id, name, may: reads ? NEVER : MAY[what], reads, ...(what === 'write_specs' && !reads ? { write_specs: true } : {}), ...(what === 'goods' ? { goods: true } : {}) })

/** A name somebody gave, in one line: nothing in it turns the writing round or hides. */
export const nameOf = (said: unknown): string => (typeof said === 'string' ? said.normalize('NFKC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) : '')
/** Beside a name, where an app wrote or asked: "through Claude". */
export const through = (name: string | undefined, lang: House['lang']): string => (name ? (lang === 'vi' ? `qua ${name}` : `through ${name}`) : '')
