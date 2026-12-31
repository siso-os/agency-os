// origin: siso build. What became of a step: "Saved" is only said when the server has it. No connection: it is kept here and goes out by itself. A no from
// the server is said in its own words, and what was typed stays on the page.
import type { Box } from '../base/box.ts'

export type Took = { is: 'saved' } | { is: 'waits' } | { is: 'refused'; why: string }
/** `stands`: what was written is still in the box. One that was refused is laid back out of it, also when a later step went well. */
export async function took(box: Pick<Box, 'settled'>, stands: () => boolean): Promise<Took> {
  const end = await box.settled()
  if (end.state === 'refused') return { is: 'refused', why: end.why }
  return end.state === 'waiting' ? { is: 'waits' } : stands() ? { is: 'saved' } : { is: 'refused', why: '' }
}
