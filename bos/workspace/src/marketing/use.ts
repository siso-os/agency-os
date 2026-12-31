// origin: a partner's screen, taken over as code and set on the box. Hooks for the publishing workspace.
// The editor can temporarily show a saved post without replacing the author's unfinished one.
import { useEffect, useMemo, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { best } from '@siso-blocks/bos/desk'
import { useAll, useBox, type Box } from '../base/box.ts'
import type { Pitch } from '../base/model.ts'
import { limitsOf } from '../roles/rights.ts'
import { lotOf } from '../roles/things.ts'
import { goodsOf, type Good } from '../till/goods.ts'
import { dayKey } from '../fields/values.ts'
import { EMPTY, type Form } from './acts.ts'
import { hourFor, stamp } from './post.ts'
import { heldBy } from './price.ts'
import { pushes, type Pushes } from './push.ts'

/** Writes posts, pages and the log; everybody else only reads. */
export const mayMarket = (box: Box): boolean => { const me = box.one('person', box.me); return !!me && me.access !== 'guest' && !box.still && limitsOf(box, me).every(({ roles }) => roles.some((role) => lotOf(role, 'marketing').change)) }
export function useMayMarket(): boolean { const box = useBox(), roles = useAll('role'), people = useAll('person'); return useMemo(() => mayMarket(box), [box, roles, people]) }
export const useToday = () => dayKey(useNow(60_000))
/** The goods, only while something here needs them: they are read out of every row of what is sold. */
export function useGoods(on = true): Good[] { const box = useBox(), tables = useAll('table'), rows = useAll('row'); return useMemo(() => (on ? goodsOf(box) : []), [box, tables, rows, on]) }

export const eveningOf = (day: string) => hourFor(day, new Date())
export interface Writing {
  form: Form
  open: (form: Form) => void
  set: (part: Partial<Form>) => void
  stop: () => void
}

function restoreDraft(key: string): Form {
  try {
    const json = localStorage.getItem(key)
    const fields: unknown = json && JSON.parse(json)
    if (fields && typeof fields === 'object') return { ...EMPTY, ...fields }
  } catch { /* Storage can be disabled or contain an incomplete draft. */ }
  return EMPTY
}

export function useWriting(good?: string): Writing {
  const key = 'ws-post-kept:' + useBox().me
  const [draft, changeDraft] = useState(() => ({ ...restoreDraft(key), ...(good ? { good } : {}) }))
  const [editing, open] = useState<Form | null>(null)
  const [requested, select] = useState(good)
  if (requested !== good) {
    select(good)
    if (good) { open(null); changeDraft({ ...draft, good }) }
  }
  useEffect(() => {
    try {
      if (draft.good || draft.title.trim() || draft.words.trim()) localStorage.setItem(key, JSON.stringify(draft))
      else localStorage.removeItem(key)
    } catch { /* Keep editing in memory if the browser refuses writes. */ }
  }, [draft, key])
  function set(patch: Partial<Form>) {
    if (editing) open({ ...editing, ...patch })
    else changeDraft({ ...draft, ...patch })
  }
  return { form: editing ?? draft, set, open, stop: () => editing ? open(null) : changeDraft(EMPTY) }
}
export const useNowStamp = () => stamp(new Date(useNow(60_000)))
/** A post by its name in here, else by how it begins. */
/** Whether its price moved after the yes, read again whenever a product changes. */
export function useHeld(one: Pitch) { const box = useBox(); useAll('row'); return heldBy(box, one) }
export const nameOf = (one: Pick<Pitch, 'title' | 'words'>, most = 90) => one.title ?? (one.words.trim().split('\n')[0] ?? '').slice(0, most)
/** Products found by name or code, for a field that looks them up. */
export const findGood = (goods: Good[]) => (words: string) => best(words, goods, (one) => ({ label: one.name, codes: one.codes })).slice(0, 8).map((one) => ({ value: one.id, label: one.name, codes: one.codes, ...(one.codes[0] ? { hint: one.codes[0] } : {}) }))
/** What to push, worked out once for the same orders and the same shelves. */
export function usePushes(goods: Good[], today: string): Pushes { const box = useBox(), orders = useAll('order'), rows = useAll('row'), trips = useAll('trip'); return useMemo(() => (goods.length ? pushes(box, goods, today) : { list: [], of: 0, years: 0, costs: false }), [box, goods, today, orders, rows, trips]) }
