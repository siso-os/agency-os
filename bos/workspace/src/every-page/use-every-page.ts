// origin: siso build. Where somebody is in the round, which pages they have had, and the way on.
import { use, useEffect, useMemo, useState } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { useAheadAll } from '../base/late.ts'
import { go } from '../base/words.ts'
import { EveryModule, ModulesContext } from '../modules.tsx'
import { endRound, type Round } from './ask.ts'
import { chaptersOf, restOf } from './list.ts'

const read = (key: string): string[] => { try { return JSON.parse(localStorage.getItem(key) ?? '[]') as string[] } catch { return [] } }

export function useEveryPage(at: string, round: Round) {
  const box = useBox(), house = useHouse(), lang = house.lang === 'vi' ? 'vi' : 'en', open = use(ModulesContext), every = use(EveryModule)
  const chapters = useMemo(() => chaptersOf(open, every, round, lang), [open, every, round, lang]), stops = useMemo(() => chapters.flatMap((one) => one.stops), [chapters])
  const key = `ws-every-page:${encodeURIComponent(house.name)}:${box.me}`, [seen, setSeen] = useState(() => new Set(read(key))), [last, setLast] = useState(0)
  const found = stops.findIndex((one) => one.id === at), here = found < 0 ? Math.min(last, Math.max(0, stops.length - 1)) : found
  if (found >= 0 && found !== last) setLast(found)
  if (found >= 0 && !seen.has(at)) setSeen(new Set([...seen, at]))
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify([...seen])) } catch { /* A private window goes without. */ } }, [key, seen])
  // The page after this one is there before it is asked for.
  const after = stops[here + 1]?.module.page as { ready?: () => Promise<unknown> } | undefined
  useEffect(() => { const wait = setTimeout(() => { void after?.ready?.().catch(() => {}) }, 400); return () => clearTimeout(wait) }, [after])
  // The rest of them come while the first is read, so none is waited for.
  useAheadAll(useMemo(() => stops.map((one) => one.module.page), [stops]))
  // All the pages there are, whatever part of them is gone through now, for the question at the start.
  const all = useMemo(() => chaptersOf(open, every, { ...round, only: undefined }, lang).flatMap((one) => one.stops.map(({ id }) => id)), [open, every, round, lang])
  const to = (id: string) => go(id, ...(round.start?.[id] ?? []))
  const rest = useMemo(() => (round.next && round.part !== 'main' ? restOf(every, stops) : []), [round, every, stops]), before = round.before ?? 0
  const on = here + 1 < stops.length ? { id: stops[here + 1]!.id, label: stops[here + 1]!.label, run: () => to(stops[here + 1]!.id) } : rest.length ? { id: undefined, label: round.next!.label, run: () => { location.href = round.next!.href(rest, before + stops.length) } } : undefined
  return { chapters, stop: stops[here], away: found < 0, seen, on, back: here > 0 ? () => to(stops[here - 1]!.id) : undefined, n: before + here + 1, of: before + stops.length + rest.length, lang, all, first: (only?: readonly string[]) => { const ids = chaptersOf(open, every, { ...round, only: only ? [...only] : undefined }, lang).flatMap((one) => one.stops); if (ids[0]) to(ids[0].id) }, end: endRound } as const
}
