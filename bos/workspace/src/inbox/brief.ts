// origin: siso build. A customer goes to somebody else, and what was said goes with them: the last of it, what they want, what we promised. It is read out of
// the talk, in the words that stand there and with their day, for whoever hands over to put right. What is not found is left empty and never made up.
import type { Box } from '../base/box.ts'
import type { Brief, Thread, Turn } from '../base/model.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { turnsOf } from './threads.ts'

/** Further back than this it is another matter. */
const LATELY = 30, LONG = 200
const PROMISE = /\b(we|i)('ll| will| shall|'m going to| are going to| promise)\b|\b(today|tonight|tomorrow|this week|next week|by (mon|tues|wednes|thurs|fri|satur|sun)day|within \d+)\b|\b(sẽ|hứa|hôm nay|ngày mai|tuần này|tuần sau|trong \d+)(?=\s|[.,!?]|$)/iu
const WISH = /\?|\b(i|we)('d| would) (like|love)\b|\b(i|we) (want|need|am looking for|are looking for)\b|\bplease\b|(cho mình|mình cần|mình muốn|em cần|em muốn|anh cần|chị cần)(?=\s|[.,!]|$)/iu
const HELLO = /^(hello|hi|hey|good (morning|evening|afternoon)|xin chào|chào|dạ|alo)(?=\s|[.,!]|$).{0,16}$/iu
const parts = (words: string) => words.split(/(?<=[.!?…])\s+|\n+/).map((one) => one.trim()).filter(Boolean)
const cut = (words: string) => (words.length > LONG ? `${words.slice(0, LONG - 1).trimEnd()}…` : words)
const dated = (words: string, one: Turn) => `${cut(words)} (${dayWords(dayKey(one.at))})`
/** The latest of these turns with a sentence like that, and the sentence. */
function found(turns: Turn[], like: RegExp): { turn: Turn; words: string } | undefined {
  for (const turn of [...turns].reverse()) { const words = parts(turn.words).filter((one) => like.test(one)).join(' '); if (words) return { turn, words } }
  return undefined
}
/** The last thing we promised in these turns of ours, and when. */
export const promiseIn = (ours: Turn[]): { at: number; words: string } | undefined => { const met = found(ours, PROMISE); return met && { at: met.turn.at, words: dated(met.words, met.turn) } }
export function briefOf(box: Pick<Box, 'all'>, thread: Thread): Omit<Brief, 'to'> {
  const said = turnsOf(box.all('turn'), thread.id).filter((one) => one.way !== 'note' && one.words.trim() && one.state !== 'failed').slice(-LATELY), theirs = said.filter((one) => one.way === 'in'), ours = said.filter((one) => one.way === 'out')
  const wish = found(theirs, WISH), word = found(ours, PROMISE), rest = (one: Turn) => { const all = parts(one.words); return all.filter((each) => !HELLO.test(each) && !(one === wish?.turn && WISH.test(each))).join(' ') || (one === wish?.turn ? '' : all.join(' ')) }
  // Their wish stands by itself: what else they said, and with nothing else what we said last.
  const last = [...theirs].reverse().map((turn) => ({ turn, words: rest(turn) })).find((one) => one.words) ?? (word || !ours.length ? undefined : { turn: ours.at(-1)!, words: parts(ours.at(-1)!.words).join(' ') })
  return { ...(last ? { said: dated(last.words, last.turn) } : {}), ...(wish ? { wants: cut(wish.words) } : {}), ...(word ? { promised: dated(word.words, word.turn) } : {}) }
}
