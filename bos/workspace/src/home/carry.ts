// origin: siso build. The deed itself, once the few seconds of an answer are over. It asks the rules of the house, so it stands with Home and not in
// `../answering.ts`, which every page's frame carries.
import { answeredNow, type End, type Say } from '../answering.ts'
import type { Box } from '../base/box.ts'
import type { Need } from '../needs.ts'
import { left } from '../yes/gate.ts'

/** All of it that somebody reads before they answer. */
const read = (one: Need, say: Say) => JSON.stringify([one.title, one.line, one.until, Number.isFinite(one.worth ?? 0) ? one.worth : 'any', one.by, one[say]?.label])
/** Lays the answer down. Up to the first `await` all of it happens at once, so a page that is being left still gets it into the book. */
export async function carry(box: Box, ask: () => readonly Need[], was: Need, say: Say): Promise<End> {
  const still = () => ask().find((one) => one.id === was.id && !!one[say] && !one[say]!.opens), now = still()
  if (!now) return { is: ask().some((one) => one.id === was.id) ? 'moved' : 'before' }
  if (read(now, say) !== read(was, say)) return { is: 'moved' }
  const before = box.saving, said = now[say]!.run()
  if (said === 'moved') return { is: 'moved' }
  if (said instanceof Promise) {
    const at = now[say]!.now
    // It says itself whether it was done: nothing else in the book has to change for it.
    if (at) { const why = await said.then(() => '', (error: unknown) => (error instanceof Error && error.message) || at.not); if (why) return { is: 'refused', why }; answeredNow(); return { is: 'done' } }
    await said
  }
  const saving = await box.settled()
  // What stood there before is not about this.
  const mine = saving !== before
  if (mine && saving.state === 'refused') return saving.deed ? { is: 'asks' } : { is: 'refused', why: saving.why }
  const deed = box.one('deed', was.id), end: End = deed?.state === 'asks' && deed.yes?.some((one) => one.by === box.me) ? { is: 'in', more: Math.max(1, left(deed)) } : { is: 'done' }, open = end.is === 'done' ? still() : undefined
  // The same question in the same words still stands there: whatever the page may think, nothing came of it.
  if (open && read(open, say) === read(was, say)) return { is: 'stuck' }
  if (saving.state === 'waiting') return { is: 'kept' }
  answeredNow()
  return end
}
