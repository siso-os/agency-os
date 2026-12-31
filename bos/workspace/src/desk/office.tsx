// uihub: siso:bos-my-desk
import { useLayoutEffect, useState, useRef, type ReactNode, type PointerEvent } from 'react'
import { portraitOf, useFaces } from '@siso-blocks/bos/ui'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { Person } from '../base/model.ts'
import { clamp, defaults, validLayout } from './layout.ts'
import { Stage } from './stage.tsx'
import { Kitchen, KitchenName } from './kitchen.tsx'
import { kitchen, useSeat } from './use-desk.ts'
import { useT } from './words.ts'

type Props = {
  neighbours: Person[]; person: Person; close: () => void; visit: (person: Person) => void
  children: ReactNode
}
const noop = () => {}
function Name({ person }: { person: Person }) {
  const [src, show] = useState('')
  const drawn = portraitOf(person.name, useFaces())
  useLayoutEffect(() => {
    let active = true
    async function load() {
      for (const url of [person.photo, drawn]) {
        if (!url) continue
        const img = new Image()
        img.src = url
        try { await img.decode() } catch { continue }
        if (active) show(url)
        return
      }
      if (active) show('none')
    }
    void load()
    return () => { active = false }
  }, [drawn, person.photo])
  const current = src === drawn || src === person.photo ? src : ''
  return <h2 data-portrait-ready={!!current || src === 'none'}><span className="ds-portrait" aria-hidden style={{ backgroundImage: current ? 'url("' + current + '")' : undefined }}>{current ? null : person.name.at(0)}</span><span>{person.name}<small>{person.role}</small></span></h2>
}
// The same Stage stays mounted when its bay moves to the centre, keeping its decoded images.
function Bay({ person, children }: { person: Person; children?: ReactNode }) {
  const { starts, lit, cards } = useSeat(person)
  return <div inert={!children}>
    {children ?? <Stage person={person} mine={false} cards={cards} layout={validLayout(person.desk) ? person.desk : defaults(person.id)}
      lit={lit} starts={starts} flipped={false} press={noop} pick={noop} open={noop} save={noop} />}
    <Name person={person} />
  </div>
}

// Only the rail moves during a gesture. No React state or data queries on pointermove.
export function Office({ neighbours, person, visit, close, children }: Props) {
  const t = useT(), rail = useRef<HTMLDivElement>(null)
  const gesture = useRef<{ id: number; x: number; y: number; dx: number } | undefined>(undefined)
  const travelling = useRef(false)
  const centre = neighbours.indexOf(person)
  const left = neighbours[centre - 1], right = neighbours[centre + 1]
  function walk(to?: Person) {
    const row = rail.current
    if (!row || travelling.current || row.querySelector('[data-ready="false"], [data-portrait-ready="false"]')) return
    const dx = !to ? 0 : to === left ? row.clientWidth : -row.clientWidth
    const finish = () => {
      travelling.current = false
      row.style.transform = ''
      if (to && row.isConnected) visit(to)
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || row.clientWidth < innerWidth / 2) return finish()
    travelling.current = true
    const animation = row.animate([{ transform: row.style.transform || 'translateX(0px)' }, { transform: 'translateX(' + dx + 'px)' }],
      { duration: 350, easing: 'cubic-bezier(.2,.66,.25,1)' })
    animation.onfinish = finish
    animation.oncancel = () => { travelling.current = false }
  }
  function release(e: PointerEvent, cancel = false) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    gesture.current = undefined
    if (!g.dx) return
    walk(cancel || Math.abs(g.dx) < rail.current!.clientWidth * .16 ? undefined : g.dx > 0 ? left : right)
  }
  return <div className="ds-office" data-count={neighbours.length}>
    <header className="ds-name" aria-live="polite">
      <button type="button" aria-label={t.previous} disabled={!left} onClick={() => walk(left)}><ChevronLeft /></button>
      {person === kitchen ? <KitchenName /> : <Name key={person.id} person={person} />}
      <button type="button" aria-label={t.next} disabled={!right} onClick={() => walk(right)}><ChevronRight /></button>
      <button type="button" onClick={close} aria-label={t.close}><X /></button>
    </header>
    <div className="ds-row" ref={rail}
      onPointerDown={e => {
        if (e.currentTarget.querySelector('[data-ready="false"], [data-portrait-ready="false"]') || e.currentTarget.clientWidth < innerWidth / 2 || travelling.current || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button:not(.ds-enter), .ds-board')) return
        gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0 }
      }}
      onPointerMove={e => {
        const g = gesture.current
        if (!g || g.id !== e.pointerId || !e.buttons) return
        const dx = e.clientX - g.x, w = e.currentTarget.clientWidth
        if (!g.dx && Math.abs(dx) < Math.max(6, Math.abs(e.clientY - g.y))) return
        if (!g.dx) e.currentTarget.setPointerCapture(e.pointerId)
        g.dx = clamp(dx, right ? -w : 0, left ? w : 0)
        e.currentTarget.style.transform = 'translateX(' + g.dx + 'px)'
      }}
      onPointerUp={e => release(e)} onLostPointerCapture={e => { if (e.target === e.currentTarget) release(e, true) }} onPointerCancel={e => release(e, true)}>
      {neighbours.map((p, i) => <div className="ds-bay" key={p.id} data-centre={p === person}
        style={{ left: (i - centre) * 100 + '%' }}>
        {p === kitchen ? <Kitchen active={p === person} /> : <Bay person={p}>{p === person ? children : null}</Bay>}
        {p !== person && <button type="button" className="ds-enter" aria-label={p === kitchen ? t.kitchen : p.name} onClick={() => walk(p)} />}
      </div>)}
    </div>
  </div>
}
