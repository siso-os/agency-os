// origin: own build. What a press on the subjects page does to the choice of the house. The page only draws it.
import { newId } from '../base/model.ts'
import type { NewsPick } from './kinds.ts'
import { feedAddress, MOST_OWN, sourcesOf } from './list.ts'

const turn = (all: string[], id: string) => (all.includes(id) ? all.filter((one) => one !== id) : [...all, id])

/** `latest` is asked at each press, so quick presses add up even before the page is drawn again. */
export function choicesOf(pick: NewsPick | undefined, by: string, keep: (next: NewsPick) => void, latest: () => NewsPick | undefined = () => pick) {
  const from = (one: NewsPick | undefined): NewsPick => one ?? { id: 'house', picks: [], off: [], own: [], by, at: 0 }, now = from(pick), picked = sourcesOf(now), subjects = [...new Set(picked.map((one) => one.subject))]
  // What was laid down with the made-up business ends with the first choice of theirs.
  const set = (part: (was: NewsPick) => Partial<NewsPick>) => { const { sample: _sample, ...was } = from(latest()); keep({ ...was, ...part(was), by, at: Date.now() }) }
  return {
    now, picked, subjects,
    turnSubject: (id: string) => set((was) => ({ picks: turn(was.picks, id) })),
    turnSource: (id: string) => set((was) => ({ off: turn(was.off, id) })),
    take: (id: string) => set((was) => ({ own: was.own.filter((one) => one.id !== id), off: was.off.filter((one) => one !== id) })),
    /** Adds a feed by its address, or says why not. */
    add: (said: string): 'bad' | 'full' | 'twice' | null => {
      const url = feedAddress(said)
      if (!url) return 'bad'
      if (now.own.length >= MOST_OWN) return 'full'
      if (picked.some((one) => one.url === url)) return 'twice'
      set((was) => ({ own: [...was.own, { id: `own-${newId()}`, url }] }))
      return null
    },
  }
}
