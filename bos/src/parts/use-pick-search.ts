// origin: kit build. The asking behind SearchPick: one question at a time, the newest answer wins, and an Enter pressed before the answer
// is in takes the only match when it comes.
import { useEffect, useRef, useState } from 'react'
import { fold } from './kit.ts'
import type { PickAnswer, SearchPickProps } from './search-pick.tsx'
import { lastTaken } from './rank.ts'

type State = 'idle' | 'asking' | 'ready' | 'failed'
/** Is this answer exactly what was typed: its code, its name or one of its other codes? */
export const same = (a: PickAnswer, q: string) => [a.value, a.label, ...(a.codes ?? [])].some((x) => fold(x) === q)

export function usePickSearch({ query, open, minChars, delay, remember, lastWords, find, pick, onEnterNone }: Pick<SearchPickProps, 'find' | 'remember' | 'onEnterNone'> & { query: string; open: boolean; minChars: number; delay: number; lastWords: string; pick: (answer: PickAnswer) => void }) {
  const [state, setState] = useState<State>('idle')
  const [answers, setAnswers] = useState<readonly PickAnswer[]>([])
  const [active, setActive] = useState(0)
  const [ask, setAsk] = useState(0) // asks again when the list is reopened with Enter
  const early = useRef(false)
  const settledQuery = useRef<string | null>(null)
  const activeRun = useRef<{ q: string; inFlight: boolean; fireNow: (() => void) | null } | null>(null)
  const now = useRef({ find, pick, onEnterNone })
  now.current = { find, pick, onEnterNone }
  useEffect(() => {
    const q = query.trim()
    if (!open || q.length < minChars) {
      if (q.length >= minChars) return
      activeRun.current = null
      settledQuery.current = null
      const last = open && remember && !q ? lastTaken<PickAnswer>(remember).map((a) => ({ ...a, group: lastWords })) : []
      setAnswers(last); setActive(0); setState(last.length ? 'ready' : 'idle')
      return
    }
    const stop = new AbortController()
    settledQuery.current = null
    setState('asking')
    let timer = 0
    let started = false
    const run = async () => {
      if (started || stop.signal.aborted) return
      started = true
      if (timer) { window.clearTimeout(timer); timer = 0 }
      if (activeRun.current) activeRun.current.inFlight = true
      try {
        const got = await now.current.find(q, stop.signal)
        if (stop.signal.aborted) return
        settledQuery.current = q
        setAnswers(got); setActive(Math.max(0, got.findIndex((a) => !a.disabled))); setState('ready')
        if (!early.current) return
        early.current = false
        const can = got.filter((a) => !a.disabled)
        const exact = can.filter((a) => same(a, fold(q)))
        if (exact.length === 1) exact.forEach((x) => now.current.pick(x))
        else if (can.length === 1) can.forEach((x) => now.current.pick(x))
        else if (!got.length) now.current.onEnterNone?.(q)
      } catch {
        if (!stop.signal.aborted) { early.current = false; settledQuery.current = null; setAnswers([]); setState('failed') }
      } finally {
        if (!stop.signal.aborted && activeRun.current?.q === q) activeRun.current = null
      }
    }
    activeRun.current = { q, inFlight: false, fireNow: () => { void run() } }
    timer = window.setTimeout(() => { void run() }, early.current || !q ? 0 : delay)
    return () => {
      stop.abort()
      if (timer) window.clearTimeout(timer)
      activeRun.current = null
    }
  }, [query, open, ask, minChars, delay, remember, lastWords])
  return { state, setState, answers, setAnswers, active, setActive, early, settledQuery, activeRun, again: () => setAsk((n) => n + 1) }
}
/** Keeps the chosen row in sight. The list alone moves, never the page under it. */
export function useRowInView(rowId: string | null, listAt: string, rows: unknown) {
  useEffect(() => {
    const row = rowId ? document.getElementById(rowId) : null, list = row?.closest<HTMLElement>(listAt)
    if (!row || !list) return
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop - 4
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight + 4
  }, [rowId, listAt, rows])
}
