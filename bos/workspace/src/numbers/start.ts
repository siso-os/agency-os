// origin: siso build. The board that is there from the start, made of what this business already has, and new boards.
import type { Box } from '../base/box.ts'
import { newId, type Card, type Panel } from '../base/model.ts'
import { answerTo } from './facts.ts'
import { mayAsk, readyFor, roomFor, type Idea } from './fit.ts'

export const FIRST = 'first'
export const panelsOf = (box: Box): Panel[] => [...box.all('panel')].sort((a, z) => a.order - z.order || a.id.localeCompare(z.id))
export const cardsOf = (all: Card[], panel: string) => all.filter((one) => one.panel === panel).sort((a, z) => a.order - z.order || a.id.localeCompare(z.id))
export function addCard(box: Box, panel: string, idea: Idea & { name?: string; goal?: string }): Card { const last = cardsOf(box.all('card'), panel).at(-1)?.order ?? 0; return box.put('card', { id: newId(), panel, order: last + 1, ask: idea.ask, as: idea.as, ...(idea.name ? { name: idea.name } : {}), ...(idea.goal ? { goal: idea.goal, wide: 4 } : roomFor(idea.as)), by: box.me, at: Date.now() }) }
export function newPanel(box: Box, name: string): Panel { return box.put('panel', { id: newId(), name, order: (panelsOf(box).at(-1)?.order ?? 0) + 1, by: box.me, at: Date.now() }) }
/** What a board of this business would begin with: the best of all that is here, most telling first. */
export function ideasFor(box: Box): Idea[] {
  const ready = (['money', 'customers', 'checks', 'hours', 'agents'] as const).flatMap((of) => readyFor(box, of).slice(0, 2)), tables = [...box.all('table')].sort((a, z) => a.order - z.order).slice(0, 4).flatMap((one) => readyFor(box, 'table', one.id).slice(0, 3))
  return [...ready, ...tables].filter((one) => mayAsk(box, one.ask) && answerTo(box, one.ask)?.facts.length).slice(0, 12)
}
/** The same cards have the same names for everybody, so two who do this at once make one board and not two. */
const lay = (box: Box, panel: string, ideas: Idea[]) => { ideas.forEach((one, n) => { box.put('card', { id: `${panel}-${n}`, panel, order: n + 1, ask: one.ask, as: one.as, ...roomFor(one.as), by: box.me, at: Date.now() }) }) }
export const fillBoard = (box: Box, panel: string) => { box.together(() => { lay(box, panel, ideasFor(box)) }) }
/** Nobody has made a board yet: the first one makes itself. */
export function firstBoard(box: Box, name: string): void {
  if (box.all('panel').length) return
  const ideas = ideasFor(box)
  box.quietly(() => { box.put('panel', { id: FIRST, name, order: 1, by: box.me, at: Date.now() }); lay(box, FIRST, ideas) })
}
