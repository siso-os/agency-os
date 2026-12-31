// origin: siso build. What somebody signed, found again by the names a server gives it. Light: it is there before anything is drawn.
import type { Box } from '../base/box.ts'
import type { Letter, Paper } from '../base/model.ts'

/** A paper with a yes on it, by whoever gave it. */
export type Kept = { title: string; name: string; at: number } & ({ letter: Letter } | { paper: Paper })
/** The papers a server names when somebody is to be erased (`Source.foresee`). */
export const keptBy = (box: Pick<Box, 'one'>, names: string[]): Kept[] => names.flatMap((one): Kept[] => {
  const [of, id, paper = ''] = one.split('/'), letter = of === 'letter' ? box.one('letter', id) : undefined, old = of === 'thread' ? box.one('thread', id)?.papers?.[paper] : undefined
  return letter ? [{ title: letter.sheet.title, name: letter.signed?.name ?? letter.who, at: letter.signed?.at ?? letter.at, letter }] : old?.yes ? [{ title: old.title, name: old.yes.name, at: old.yes.at, paper: old }] : []
}).sort((a, z) => z.at - a.at)
