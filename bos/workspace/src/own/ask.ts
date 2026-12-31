// origin: siso build. How the page of a block asks its own server (`own/<name>/server.ts`), and keeps what it said for the places that have
// to answer at once: what waits, and what search finds.
import { useCallback, useEffect, useState } from 'react'
import { useBox, type Box } from '../base/box.ts'
import type { Source } from '../base/model.ts'

/** What went wrong, in the words of whoever answered: 0 is nobody. */
export class Wrong extends Error { readonly status: number; constructor(status: number, words: string) { super(words); this.status = status } }
/** `const ask = askOwn('debts')`, then `await ask<Debt[]>('/list')` or `await ask('/paid', { id })`, which posts. */
export const askOwn = (id: string, base: string | Source['own'] = '/api') => async <T>(path: string, body?: unknown, how: RequestInit = {}): Promise<T> => {
  if (typeof base === 'function') {
    try { return (await base(id, path, body)) as T } catch (error) { if (error instanceof Wrong) throw error; throw new Wrong(0, error instanceof Error ? error.message : '') }
  }
  let answer: Response
  try { answer = await fetch(`${base}/own/${id}${path}`, { ...(body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), ...how }) } catch { throw new Wrong(0, '') }
  const text = await answer.text(); let said: unknown = text
  try { said = text ? JSON.parse(text) : null } catch { /* plain words */ }
  if (!answer.ok) throw new Wrong(answer.status, typeof (said as { why?: unknown } | null)?.why === 'string' ? (said as { why: string }).why : '')
  return said as T
}
/** Returns an `ask` function bound to the current box's stand-in when running without a server. */
export function useAskOwn(id: string): <T>(path: string, body?: unknown, how?: RequestInit) => Promise<T> {
  const { source } = useBox()
  return useCallback(<T,>(path: string, body?: unknown, how?: RequestInit) => askOwn(id, source.own ?? '/api')<T>(path, body, how), [id, source.own])
}
/** The same for a page: undefined while it is on its way. `again` asks once more, and what is there stays until it comes. */
export function useOwn<T>(id: string, path: string): { said?: T; wrong?: Wrong; again: () => void } {
  const { source } = useBox()
  const [at, setAt] = useState(0), [got, setGot] = useState<{ of: string; said?: T; wrong?: Wrong }>(), of = `${id}${path}`
  useEffect(() => { let here = true; askOwn(id, source.own ?? '/api')<T>(path).then((said) => { if (here) setGot({ of, said }) }, (wrong: Wrong) => { if (here) setGot((was) => ({ of, wrong, ...(was?.of === of && was.said !== undefined ? { said: was.said } : {}) })) }); return () => { here = false } }, [id, path, of, at, source.own])
  return { ...(got?.of === of ? { said: got.said, wrong: got.wrong } : {}), again: () => setAt((n) => n + 1) }
}

const kept = new Map<string, { at: number; said?: unknown }>()
/** What its server said last, at once: for `asks` and `find`. Asked again when it is older than `every`; no answer leaves the last one. */
export function lastSaid<T>(box: Box, id: string, path: string, every = 120_000): T | undefined {
  const of = `${id}${path}`, one = kept.get(of) ?? { at: 0 }
  if (Date.now() - one.at > every) { kept.set(of, { ...one, at: Date.now() }); void askOwn(id, box.source.own ?? '/api')<T>(path).then((said) => { kept.set(of, { at: Date.now(), said }); box.hear([], true) }, () => {}) }
  return one.said as T | undefined
}
