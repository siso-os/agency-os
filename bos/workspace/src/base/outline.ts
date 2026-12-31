// origin: siso build. The seven outline shapes a workspace page wears while its code or data is on its way, and the
// timing rule that keeps fast loads flash-free. Pure, no React, no timers.

export type Outline = 'list' | 'board' | 'cards' | 'days' | 'wall' | 'split' | 'big'

/** A page that arrives faster than this shows no outline at all. */
export const OUTLINE_DELAY_MS = 120
/** So long the page before stands on after a press. Then the outline of the new one takes its place. */
export const STANDS_MS = 200

/** Which outline shape each module wears before its code arrives. Any module not listed defaults to `list`. */
export const OUTLINES: Partial<Record<string, Outline>> = {
  home: 'big',
  story: 'big',
  company: 'big',
  dept: 'big',
  paper: 'big',
  begin: 'big',
  docs: 'split',
  talk: 'split',
  inbox: 'split',
  yes: 'split',
  settings: 'split',
  outside: 'split',
  shop: 'split',
  calendar: 'days',
  rota: 'days',
  shows: 'days',
  time: 'days',
  bespoke: 'board',
  boards: 'board',
  flow: 'board',
  quests: 'board',
  tables: 'cards',
  numbers: 'cards',
  goods: 'cards',
  agents: 'cards',
  talent: 'cards',
  files: 'cards',
  screens: 'cards',
  marketing: 'cards',
  ways: 'cards',
  stock: 'cards',
  profit: 'cards',
  studio: 'wall',
  posts: 'wall',
  people: 'wall',
}

/** Modules that show a tab bar right under their page head, so the outline holds that row's height too. */
export const TABBED: ReadonlySet<string> = new Set([
  'orders', 'money', 'people', 'customers', 'studio', 'bespoke', 'partners', 'retainer', 'talent', 'cover', 'coach', 'care', 'yes', 'pay', 'numbers', 'goods', 'stock',
])

export const outlineFor = (module?: { id: string; outline?: Outline }): Outline =>
  module?.outline ?? OUTLINES[module?.id ?? ''] ?? 'list'
