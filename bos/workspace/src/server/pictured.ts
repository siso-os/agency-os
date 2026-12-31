// origin: siso build. Which records show a picture that has no file record of its own. `base/shots.tsx` keeps such a picture (`kept:<id>`) and only writes the
// mark in the record it was taken for: a claim, a visit, a piece of stock. Whoever sees that record may open it (`sight.ts` `opens`), and nobody else.
import type { Kind, Kinds } from '../base/model.ts'

const marks: { [K in Kind]?: (one: Kinds[K]) => readonly string[] | undefined } = {
  kitchenpin: (one) => one.kind === 'photo' ? [one.body] : [],
  claim: (one) => one.photos,
  errand: (one) => Object.values(one.shots ?? {}).flat(),
  piece: (one) => one.own?.photos,
  commission: (one) => one.pics,
  saleclaim: (one) => one.proofs.map((each) => `kept:${each.file}`),
  order: (one) => one.asked?.photos,
  thread: (one) => one.asked?.photos,
}

/** The kinds a record with pictures can be of. */
export const picturedKinds = Object.keys(marks) as Kind[]
/** Is this picture one of the record's own? */
export const pictures = <K extends Kind>(kind: K, one: Kinds[K], id: string): boolean => !!marks[kind]?.(one)?.includes(`kept:${id}`)
