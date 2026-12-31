// origin: siso build. What a step means that names no button: "Press a name", "Each row is a bill". That is the first row of the
// list the page is there for, which is the one that takes the most room; a page where it is something else says so in SPOTS.
import { PRESSED } from '../base/pressed-at.ts'

/** Of a page's three steps, the ones that mean something else than its first row: where that is, or '' for nothing on the page. */
export const SPOTS: Readonly<Record<string, readonly [string?, string?, string?]>> = {
  home: ['.ws-first'], briefingnews: ['.ws-nw-pills'], inbox: ['.ws-inbox-list li'], calls: ['.ws-dial'], talk: ['.ws-rooms li, .ws-all-list li', undefined, '.ws-write'],
  shows: ['.ws-shw-stage-hero'], bespoke: [undefined, undefined, '.ws-bsp-card'], cover: [undefined, '.cv-tabs a:nth-child(2)'], partners: [undefined, '.ws-pr-month li'],
  posts: ['.ws-mk-seven'], 'post-views': ['.pv-pick'], people: ['.ws-people > a'], rota: [undefined, '.ws-rota-gap'], pay: [undefined, undefined, ''], company: [undefined, undefined, ''],
  daily: [undefined, '.dy-step'], deck: ['.fd-deal', '.fd-deal li'], talent: ['.tal-count'], training: ['.training-choice'], tables: ['.ws-table-own', undefined, ''], docs: [undefined, undefined, ''],
  files: ['.ws-folders > a'], numbers: ['.ws-num-top'], boards: [undefined, undefined, ''], screens: [undefined, '.ws-scr-line'], paper: ['.ws-press-lead', undefined, '.ws-press .ws-head-do button'],
  story: ['.ws-film-run', '.ws-film-hours'], whatsapp: ['.ws-cwa-hero'], problems: ['', undefined, '.ws-ninety'], begin: ['.ws-trade-card', undefined, ''],
}

const ROWS = 'li, tbody tr, article, [role="listitem"], [role="row"]', ASIDE = 'nav, header, [role="toolbar"], [role="tablist"], [role="menu"], [aria-hidden="true"], .sr-only'
const seen = (one: HTMLElement) => one.checkVisibility({ opacityProperty: true, visibilityProperty: true })
export function mainRow(root: ParentNode): HTMLElement | undefined {
  const lists = new Map<Element, { first: HTMLElement; room: number }>()
  for (const one of (root.querySelector('.ws-main') ?? root).querySelectorAll<HTMLElement>(ROWS)) {
    const at = one.getBoundingClientRect(), list = one.parentElement
    if (!list || at.width < 140 || at.height < 28 || at.height > 340 || at.top > innerHeight * 1.5 || at.right <= 0 || at.left >= innerWidth) continue
    if (one.closest(ASIDE) || !(one.matches(PRESSED) || one.querySelector(PRESSED)) || !seen(one)) continue
    const had = lists.get(list); lists.set(list, { first: had?.first ?? one, room: (had?.room ?? 0) + at.width * at.height })
  }
  return [...lists.values()].sort((a, z) => z.room - a.room)[0]?.first
}
/** Where the light goes for a step without a button of its own. */
export function spotOf(root: HTMLElement, page: string, step: number): HTMLElement | undefined {
  const said = SPOTS[page]?.[step]
  if (said === '') return undefined
  return said ? [...root.querySelectorAll<HTMLElement>(said)].find((one) => one.getClientRects().length > 0 && seen(one)) : mainRow(root)
}
