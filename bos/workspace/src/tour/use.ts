// origin: siso build. Keep the walk in the frame while each page loads. Only Help and a first visit start a walk.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { to } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { isAsked } from '../daily/asked.ts'
import { useHas, useNames } from '../modules.tsx'
import { heardIt, remember, useRequest, useTourKey } from './ask.ts'
import { places, ring } from './places.ts'
import { useEmpty, useTold } from './say.ts'
import { advance, isNew, resumeAt, sellsHere, stopsOf, toReadOf, wantedBy, type Move, type Walk } from './tour.ts'

// Replace the current address so the browser's Back button never revisits ten demo pages.
function visit(hash: string) {
  if (location.hash === hash) return
  const oldURL = location.href
  history.replaceState(history.state, '', location.pathname + location.search + hash)
  window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: location.href }))
}

export function useTour(at: string, outlined: boolean) {
  const box = useBox(), me = useMe(), house = useHouse(), has = useHas(), nameOf = useNames(), told = useTold()
  const empty = useEmpty(), [blank, setBlank] = useState<string>()
  const key = useTourKey(), request = useRequest(), [walk, setWalk] = useState<Walk | null>(null)
  const address = useRef(''), card = useRef<HTMLElement>(null), allowed = !box.still && !me.agent && !me.left && me.access !== 'guest'
  const valid = allowed && walk?.key === key && walk.ids.every(has)
  const id = valid ? walk.ids[walk.index] as keyof typeof places : undefined
  const ready = !outlined && id === at
  const start = useRef(() => {})
  start.current = () => {
    const now = Date.now()
    const ids = stopsOf(wantedBy(me, { has, front: house.front, toRead: toReadOf(box.all('doc'), me), report: isAsked(box, me.id, dayKey(now)), sells: sellsHere(box.all('drawer'), box.all('person'), me) }))
    if (request) heardIt()
    if (!ids.length) return
    if (!me.toured) box.quietly(() => box.patch('person', me.id, { toured: now }))
    show({ key, ids, origin: request?.origin ?? location.hash, index: resumeAt(ids, request?.from) })
  }
  function show(next: Walk) {
    const place = next.ids[next.index]!
    setWalk(next)
    remember(next.key, place)
    address.current = to(place)
    visit(address.current)
  }
  function move(by: Move) {
    if (!walk || !valid) return
    const next = advance(walk, by)
    if (next.walk) return show(next.walk)
    if (next.done) remember(key)
    setWalk(null)
    visit(walk.origin)
  }
  const due = allowed && !walk && ((request && (request.key ?? key) === key) || (!outlined && at === 'home' && isNew(me, Date.now())))
  useEffect(() => {
    if (!due) return
    const frame = requestAnimationFrame(() => start.current())
    return () => cancelAnimationFrame(frame)
  }, [due, key, request])
  useEffect(() => {
    if (!walk) return
    if (!valid) { setWalk(null); return }
    const leave = () => { if (location.hash !== address.current) setWalk(null) }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); move('skip') }
    }
    window.addEventListener('hashchange', leave)
    window.addEventListener('keydown', escape)
    return () => { window.removeEventListener('hashchange', leave); window.removeEventListener('keydown', escape) }
  }, [walk, valid])
  useLayoutEffect(() => {
    const host = card.current, main = host?.parentElement?.querySelector<HTMLElement>('.ws-main')
    if (!id || !ready || !host || !main) return
    host.querySelector<HTMLButtonElement>('button:last-child')?.focus({ preventScroll: true })
    return ring(main, host, places[id][1], yes => setBlank(yes ? id : undefined))
  }, [id, ready])
  return walk && id ? { card, id, index: walk.index, count: walk.ids.length, title: nameOf(id), body: blank === id && id in empty ? empty[id as keyof typeof empty] : told[id], clay: places[id][0], move } : null
}
