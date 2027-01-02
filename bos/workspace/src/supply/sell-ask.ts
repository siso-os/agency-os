// origin: a partner's rules (its "Xin bán"), taken over as code and set on the box. Somebody who does not say what a code is sees a line of a supplier that is none of ours
// and asks for it to become a product. It waits among what wants a yes; an owner or a deputy says yes in one press and it is made the way every line of a supplier is
// (`supply/make.ts`), or says no and why. Made-up rules, each one broken once in `test/workspace-sell-ask.test.ts`:
//   one        a line has one request: asking again answers the one that stands, never a second one and never a new clock.
//   bare       only a line that is no product of ours yet is asked for.
//   who asks   whoever sees the supplier's codes and does not decide them (not an owner, not a deputy, not an agent).
//   nobody     the asker does not answer their own, and an agent answers nothing.
//   yes        makes the product through the press itself; what the press would not make (no name, a colour that is not said, something like what we have) stays asked, with the words why.
//              A line that became a product meanwhile closes the request and makes no second one.
//   no         needs its reason and makes nothing.
// No price in it: what they ask for it is not the asker's to see.
import type { Box } from '../base/box.ts'
import { isDeputyOrOwner, isOwner, samePerson, type World } from '../base/line.ts'
import type { Person } from '../base/model.ts'
import type { SellAsk } from './kinds.ts'
import { planMake, runMake, type MakeStop } from './make.ts'
import { workOf, type Their } from './work.ts'

export const sellAskId = (seller: string, code: string) => `xin:${seller}/${code}`
/** The line, as its supplier wrote it. */
const lineOf = (box: Box, seller: string, code: string): Their | undefined => workOf(box, Date.now()).theirs.find((one) => one.seller === seller && one.code === code)
/** Who answers: an owner or a deputy, never an agent. */
export const decidesSell = (here: Pick<World, 'one'>, me: Person | undefined): me is Person => !!me && !me.agent && isDeputyOrOwner(here, me)

/** Who presses it: somebody who sees these lines and does not decide what they are. */
export const mayAskToSell = (here: Pick<World, 'one'>, me: Person | undefined): boolean => !!me && me.access !== 'guest' && !me.agent && !me.left && !isDeputyOrOwner(here, me)
/** What is asked for and waits, with the oldest first. */
export const openAsks = (box: Box): SellAsk[] => box.all('sellAsk').filter((one) => one.state === 'open').sort((a, z) => a.at - z.at)
export const askedFor = (box: Box, seller: string, code: string): SellAsk | undefined => box.one('sellAsk', sellAskId(seller, code))

export type AskStop = 'who' | 'gone' | 'there'
/** The press on a line. Asking again is not a second request. */
export function askToSell(box: Box, seller: string, code: string, now = Date.now()): { ok: true; ask: SellAsk; again: boolean } | { ok: false; stop: AskStop } {
  const me = box.one('person', box.me); if (!mayAskToSell(box, me)) return { ok: false, stop: 'who' }
  const was = askedFor(box, seller, code)
  if (was?.state === 'open') return { ok: true, ask: was, again: true }
  const line = lineOf(box, seller, code)
  if (!line || line.gone) return { ok: false, stop: 'gone' }
  if (line.held) return { ok: false, stop: 'there' }
  const ask: SellAsk = { id: sellAskId(seller, code), seller, code, name: line.line.name.trim(), state: 'open', by: me!.id, at: now }
  box.put('sellAsk', ask); return { ok: true, ask, again: false }
}

export type SayStop = 'who' | 'own' | 'gone' | 'done' | 'note' | 'line' | 'alike' | MakeStop
/** The yes or the no of an owner or a deputy. `stop` says why nothing was made; what was kept from a yes stays asked, with the reason on it. */
export function decideSell(box: Box, id: string, yes: boolean, words: { colour: string; family: string }, note = '', now = Date.now()): { ok: true; row?: string } | { ok: false; stop: SayStop } {
  const me = box.one('person', box.me); if (!decidesSell(box, me)) return { ok: false, stop: 'who' }
  const ask = box.one('sellAsk', id); if (!ask) return { ok: false, stop: 'gone' }
  if (ask.state !== 'open') return { ok: false, stop: 'done' }
  if (!isOwner(me) && samePerson(box.one('person', ask.by), me)) return { ok: false, stop: 'own' }
  const said = note.trim().slice(0, 500)
  if (!yes) {
    if (!said) return { ok: false, stop: 'note' }
    box.patch('sellAsk', id, { state: 'refused', decidedBy: me.id, decidedAt: now, note: said, why: undefined }); return { ok: true }
  }
  const work = workOf(box, now), line = work.theirs.find((one) => one.seller === ask.seller && one.code === ask.code)
  const keep = (why: SayStop): { ok: false; stop: SayStop } => { box.patch('sellAsk', id, { why }); return { ok: false, stop: why } }
  if (!line || line.gone) return keep('line')
  // It became a product while it waited: this closes the request, and nothing is made.
  if (line.held) { box.patch('sellAsk', id, { state: 'made', row: line.held.row, decidedBy: me.id, decidedAt: now, why: undefined }); return { ok: true, row: line.held.row } }
  const plan = planMake(box, [line], work.theirs), stopped = plan.stop[0]?.stop
  if (stopped) return keep(stopped)
  if (!plan.make.length) return keep('alike')
  const [row] = box.together(() => { const made = runMake(box, plan, work.theirs, words); box.patch('sellAsk', id, { state: 'made', row: made[0], decidedBy: me.id, decidedAt: now, why: undefined }); return made })
  return { ok: true, row }
}
