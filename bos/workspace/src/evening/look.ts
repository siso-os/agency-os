// origin: siso build. What people wrote under an evening live that only a person can answer. The inbox counts it too.
import type { Evening, LiveWord } from '../base/model.ts'

export const byHand = (word: string) => `${word}.hand`
export const isByHand = (one: Pick<LiveWord, 'id'>) => one.id.endsWith('.hand')
export const isSettled = (evening: Pick<Evening, 'said'>, word: string) => evening.said.some((one) => one.id === byHand(word))
/** Left to a person: a question, too many at once, one that got nothing, or something to cancel that nobody holds. */
export const toLook = (evening: Pick<Evening, 'said'>): LiveWord[] => { const done = new Set(evening.said.map((one) => one.id)); return evening.said.filter((one) => !isByHand(one) && !done.has(byHand(one.id)) && (one.is === 'asks' || one.is === 'much' || (one.is === 'cancel' && !one.got?.length) || !!one.got?.some((each) => each.no))) }
