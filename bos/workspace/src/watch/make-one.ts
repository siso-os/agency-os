// origin: siso build. A backup made at the press of an owner, wherever they are asked for it. It ends when the server has a good one and this page has heard so,
// and throws, with the reason, when there is none: nobody is told of a backup that does not open.
import type { Box } from '../base/box.ts'
import type { CopyWrong } from './copies.ts'

/** The server says so in the same breath; a line that breaks in that moment is not waited for any longer. */
const HEARD_MS = 5_000
export async function makeOne(box: Box, says: (wrong: CopyWrong) => string): Promise<void> {
  const watch = box.source.watch!
  // The line may break while the server is still at it: what counts is what lies there now.
  const { copies } = await watch.copy().catch(async (error: unknown) => { const now = await watch.look().catch(() => undefined); if (!now || now.copies.wrong || !now.copies.many) throw error; return now })
  if (copies.wrong) throw new Error(says(copies.wrong))
  const stands = () => box.all('notice').some((one) => one.to === box.me && one.backup)
  if (stands()) await new Promise<void>((done) => { const off = box.subscribe(() => { if (!stands()) over() }), end = setTimeout(() => over(), HEARD_MS), over = () => { clearTimeout(end); off(); done() } })
}
