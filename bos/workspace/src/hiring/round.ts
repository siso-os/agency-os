// origin: siso build. What the server does by itself in hiring: words to somebody go out by mail, and what they sent us is taken out again when the time we said is over.
// Runs on the server only.
import type { Box } from '../base/box.ts'
import { isOn } from '../own/block.ts'
import type { Send } from '../server/send.ts'
import type { HopefulLetter } from './kinds.ts'
import { goesOn } from './jobs.ts'

/** A letter that could not leave for so long is not sent any more: it says something about a day that is over. */
const STALE = 3 * 86_400_000
const waits = (one: HopefulLetter, now: number) => !one.went && !one.hand && !one.not && now - one.at < STALE
/** Puts every new letter into the line of what goes out, once. Gives how many. */
export async function lettersOut(box: Box, send: Pick<Send, 'add' | 'rules'>, inTurn: <T>(run: () => Promise<T>) => Promise<T>, now = Date.now()): Promise<number> {
  const house = box.one('house', 'house'), some = house && isOn(house, 'hiring') ? box.all('hopeful').flatMap((one) => (one.email ? (one.letters ?? []).filter((letter) => waits(letter, now)).map((letter) => ({ id: one.id, to: one.email!, letter })) : [])) : []
  if (!some.length || (await send.rules()).on.email !== true) return 0
  let n = 0
  for (const { id, to, letter } of some) {
    const said = await send.add({ once: `hiring.${letter.id}`, way: 'email', to, head: letter.head, words: letter.words, kind: 'hiring', about: id, by: letter.by, alone: letter.is === 'got', until: letter.at + STALE }, now), not = 'not' in said && said.not !== 'twice' ? said.not : undefined
    await inTurn(async () => { box.quietly(() => { const one = box.one('hopeful', id); if (one) box.patch('hopeful', id, { letters: (one.letters ?? []).map((each) => (each.id === letter.id ? { ...each, ...(not ? { not } : { went: now }) } : each)) }) }); await box.settled() })
    if (!not) n += 1
  }
  return n
}
/** Whose papers have been here as long as we said. */
export const outOfTime = (box: Box, now = Date.now()): string[] => { const house = box.one('house', 'house'); return box.all('hopeful').filter((one) => (goesOn(house, one) ?? Infinity) <= now).map((one) => one.id) }
