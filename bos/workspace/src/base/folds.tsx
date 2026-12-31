// origin: siso build. A list whose rows make room when they come and close up when they go, each at its own place: what left is still drawn while it folds away, and
// nobody can press or read it any more. For whoever wants no movement a row is there or it is not.
import { Fragment, useState, type ReactNode } from 'react'
import { useAfter } from '@siso-blocks/bos'
import './folds.css'

export interface Fold<T> { key: string; one: T; gone?: true; came?: true }
/** The rows as they stand now, with those that left still among them, each after the one it stood after. */
export function merged<T>(had: readonly Fold<T>[], ones: readonly T[], key: (one: T) => string): Fold<T>[] {
  const were = new Map(had.map((one) => [one.key, one])), here = new Set(ones.map(key))
  const out: Fold<T>[] = ones.map((one) => { const id = key(one), was = were.get(id); return !was || was.gone ? { key: id, one, came: true } : { ...was, one } })
  had.forEach((one, n) => { if (here.has(one.key)) return; const after = had[n - 1], at = after ? out.findIndex((each) => each.key === after.key) : -1; out.splice(at + 1, 0, { key: one.key, one: one.one, gone: true }) })
  return out
}
/** How long a row takes to close up, with the moment in which its answer is seen (./folds.css). */
export const FOLD_MS = 300
export function useFolds<T>(ones: readonly T[], key: (one: T) => string): Fold<T>[] {
  const said = ones.map(key).join('\n'), [had, setHad] = useState(() => ({ said, rows: ones.map((one): Fold<T> => ({ key: key(one), one })) }))
  let { rows } = had
  if (had.said !== said) { rows = merged(rows, ones, key); setHad({ said, rows }) }
  const gone = rows.filter((one) => one.gone).map((one) => one.key).join('\n')
  // By the clock and not by the end of the movement: a row in a part that is hidden, or for whoever wants no movement, has none, and has to go all the same.
  useAfter(gone, FOLD_MS + 40, () => setHad((all) => ({ ...all, rows: all.rows.filter((one) => !one.gone) })))
  const now = new Map(ones.map((one) => [key(one), one]))
  return rows.map((one) => { const is = now.get(one.key); return is ? { ...one, one: is } : one })
}
/** `ones` in a `<ul>`, a row each. */
export function Folds<T>({ ones, of, className, children }: { ones: readonly T[]; of: (one: T) => string; className?: string; children: (one: T) => ReactNode }) {
  const rows = useFolds(ones, of)
  return <ul className={className} data-folds="">{rows.map(({ key, one, gone, came }) => <li key={key} data-gone={gone && ''} data-came={came && ''} inert={gone}><div><Fragment>{children(one)}</Fragment></div></li>)}</ul>
}
