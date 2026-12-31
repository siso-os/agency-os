// origin: siso build. Runs the rules in this page, and keeps the versions of its pages: those that answer to an edit when it is made here, those that answer to the clock
// every so often. A server that runs them itself says so (`rules` of a source) and nothing here starts.
import type { Box } from '../base/box.ts'
import { keepPast } from '../docs/past.ts'
import { passOn } from '../booking/book.ts'
import { tellDue } from '../booking/tell.ts'
import { leaveDue } from '../people/leaving.ts'
import { escalatePendingOutside } from '../people/outside.ts'
import { look as lookNew } from '../people/seen.ts'
import { bring, comesNow } from '../paper/boy.ts'
import { sayDue } from '../talk/later.ts'
import { OFTEN, runRules } from './turns.ts'

export function watchRules(box: Box): () => void {
  const past = keepPast(box), rules = runRules(box), look = () => { if (document.visibilityState !== 'hidden') { rules.look(); sayDue(box, box.me); passOn(box); tellDue(box); leaveDue(box); lookNew(box); const me = box.one('person', box.me); if (me?.access === 'owner') escalatePendingOutside(box); if (me && comesNow(box, me)) bring(box, me); if (me?.access === 'owner' && box.all('person').some((one) => one.agent && (one.budget || one.trust?.on))) void Promise.all([import('../agents/purse.ts'), import('../agents/trust.ts')]).then(([{ tellSpent }, { stepBacks }]) => { tellSpent(box); stepBacks(box) }); if (me?.access === 'owner' && box.all('budget').length) void import('../profit/tell.ts').then(({ watchBudgets }) => watchBudgets(box)); if (me?.access === 'owner' && box.one('house', 'house')?.morning?.on) void import('../daily/morning.ts').then(({ dueOn, sayMorning }) => { const now = Date.now(), day = dueOn(box, now); if (day) sayMorning(box, day, now) }); if (me?.access === 'owner' && box.one('house', 'house')?.ledger?.on) void import('../books/nightly.ts').then(({ writeBooks }) => writeBooks(box, me.id)) } }
  look()
  const clock = setInterval(look, OFTEN)
  document.addEventListener('visibilitychange', look)
  return () => { rules.stop(); past.stop(); clearInterval(clock); document.removeEventListener('visibilitychange', look) }
}
