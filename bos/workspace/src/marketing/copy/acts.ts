// origin: a partner's way of writing in batches, set on the box. A batch is a job for an agent; its words reach a product only with somebody's yes, in one step.
import { giveJob, stop } from '../../agents/jobs.ts'
import type { Box } from '../../base/box.ts'
import { newId, type Copy, type Job, type Person } from '../../base/model.ts'
import { limitsOf } from '../../roles/rights.ts'
import { tableLot } from '../../roles/things.ts'
import type { Good } from '../../till/goods.ts'
import { foundIn, lacksOf, placeOf, type Batch } from './batch.ts'
import { factFor, passes, type Draft } from './check.ts'

export const MOST = 100
/** Their roles let them change this product. */
export function mayFill(box: Box, me: Person | undefined, good: string): boolean { const at = placeOf(box, good); return !!at && !!me && !me.agent && me.access !== 'guest' && limitsOf(box, me).every(({ roles }) => roles.some((role) => tableLot(role, at.table.id).change)) }
/** The products, a name, what to mind; the agent gets it as one job. `ask` puts the job into words. */
export function makeBatch(box: Box, { goods, agent, name, ask }: { goods: readonly Good[]; agent: string; name: string; ask: (lines: string) => string }): { batch: string; job: Job; many: number } | undefined {
  const those = goods.filter((one) => placeOf(box, one.id)).slice(0, MOST); if (!those.length) return
  const batch = newId(), at = Date.now()
  return box.together(() => {
    const job = giveJob(box, agent, ask(those.map((one) => `- ${one.name} (row/${one.id}): ${(lacksOf(placeOf(box, one.id)!).map((field) => field.name)).join(', ')}`).join('\n')))
    for (const one of those) { const had = box.all('copy').find((each) => each.good === one.id && each.state === 'todo'); if (had) box.drop('copy', had.id); box.put('copy', { id: newId(), good: one.id, state: 'todo', words: '', batch, called: name, job: job.id, by: box.me, at }) }
    return { batch, job, many: those.length }
  })
}
function onto(box: Box, good: string, { words, facts = {} }: Draft): boolean {
  const at = placeOf(box, good); if (!at) return false
  const values = { ...at.row.values }; if (at.words && words.trim()) values[at.words.id] = words.trim()
  for (const field of at.facts) { const value = factFor(field, facts[field.id] ?? ''); if (value !== undefined) values[field.id] = value }
  box.patch('row', at.row.id, { values }); return true
}
/** The words go onto the product with the yes, in one step; undone, both are gone again. */
export function yesCopy(box: Box, id: string, now = Date.now()): 'stops' | 'may' | undefined {
  const one = box.one('copy', id); if (!one || one.state !== 'asks') return
  if (!mayFill(box, box.one('person', box.me), one.good)) return 'may'
  if (!passes(foundIn(box, one))) return 'stops'
  box.together(() => { if (onto(box, one.good, one)) box.put('copy', { ...one, state: 'yes', said: { by: box.me, at: now } }) })
}
/** Everything that is read and has nothing against it. */
export function yesAll(box: Box, ids: readonly string[]): number { let n = 0; box.together(() => { for (const id of ids) { yesCopy(box, id); if (box.one('copy', id)?.state === 'yes') n += 1 } }); return n }
export const noCopy = (box: Box, id: string, why: string, now = Date.now()) => { const one = box.one('copy', id); if (one?.state === 'asks' && why.trim()) box.put('copy', { ...one, state: 'no', said: { by: box.me, at: now, no: why.trim() } }) }
export const changeCopy = (box: Box, id: string, { words, facts, seo }: Draft) => { const one = box.one('copy', id); if (one?.state === 'asks') box.patch('copy', id, { words: words.trim(), ...(facts ? { facts: Object.fromEntries(Object.entries(facts).filter(([, said]) => said.trim())) } : {}), ...(seo ? { seo } : {}) }) }
/** Written here by a person who may change the product: onto it at once, and kept as something that was said yes to. */
export function writeOn(box: Box, good: string, draft: Draft, now = Date.now()): 'stops' | 'may' | undefined {
  if (!mayFill(box, box.one('person', box.me), good)) return 'may'
  const facts = Object.fromEntries(Object.entries(draft.facts ?? {}).filter(([, said]) => said.trim())), words = draft.words.trim(), seo = draft.seo
  if (!passes(foundIn(box, { good, words, facts, ...(seo ? { seo } : {}) }))) return 'stops'
  box.together(() => { const open = box.all('copy').find((one: Copy) => one.good === good && one.state === 'todo'), done = { state: 'yes', words, facts, ...(seo ? { seo } : {}), said: { by: box.me, at: now } } as const; if (open) box.put('copy', { ...open, ...done }); else box.put('copy', { id: newId(), good, by: box.me, at: now, ...done }); onto(box, good, { words, facts }) })
}
/** Nobody writes the rest of it. What is written stays to be read. */
export const stopBatch = (box: Box, { copies, job }: Batch) => box.together(() => { if (job && job.state !== 'done' && job.state !== 'stopped') stop(box, job); for (const one of copies) if (one.state === 'todo' || one.state === 'no') box.drop('copy', one.id) })
