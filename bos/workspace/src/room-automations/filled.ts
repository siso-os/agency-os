// origin: siso build. The words of a room rule once something happened. Alone in its file: the made-up agency says the same words, and its first page fetches this and nothing else of the rules.
import type { Happened } from './events.ts'

/** The words of a rule with what happened in them. What is not known is left out, not shown as a hole. */
export const filled = (words: string, facts: Pick<Happened, 'name' | 'link'>) => words.replace(/\{(name|link)\}/g, (_, key: 'name' | 'link') => facts[key]).replace(/[ \t]{2,}/g, ' ').trim()
