// origin: siso build. The marks others leave on what you look at: their outline round a cell, their cursor in a page, "is writing" in
// a room, and a light on what they wrote just now.
import { useEffect, useRef, useState } from 'react'
import { Picture } from '../stickers/api.ts'
import { Who } from '../agents/face.tsx'
import { useBox, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Kind, Row } from '../base/model.ts'
import { words } from '../base/words.ts'
import { hue } from './here.tsx'
import { useBeside, useCarets, useGlows, useHues, type Glow } from './live.ts'

const useT = words({ one: 'is writing', many: 'are writing' }, { one: 'đang viết', many: 'đang viết' })

/** What a row of the grid has to know, as one string, so a row nobody is on is not drawn again: "column|hue|name|does" of everybody on it. */
export function useMarks(table: string, rows: readonly Row[], fields: readonly { id: string }[]) {
  const spots = useBeside('table', table), glows = useGlows(), hues = useHues(), people = usePeople(), on = new Map<string, string>()
  for (const { who, on: at, does } of spots) {
    const [row = '', field] = at?.split('/') ?? []
    if (row) on.set(row, [...(on.get(row)?.split(';') ?? []), [Math.max(0, fields.findIndex((one) => one.id === field)), hues.get(who) ?? 230, called(people.get(who)), does ?? ''].join('|')].join(';'))
  }
  const lit = new Map<string, string>()
  if (glows.size) for (const { id } of rows) { const glow = glows.get(`row/${id}`); if (glow) lit.set(id, [glow.who, hues.get(glow.who) ?? 230, glow.turn, glow.until, fields.flatMap((one, n) => (glow.made || glows.get(`row/${id}/${one.id}`) ? [n] : [])).join()].join('|')) }
  return { on, lit }
}
export const readOn = (said: string | undefined) => (said ? said.split(';').map((one) => { const [col, h, name = '', does] = one.split('|'); return { col: Number(col), style: { '--h': h } as object, name, does } }) : [])
export const readLit = (said: string | undefined) => { if (!said) return null; const [who = '', h, turn, key, cols = ''] = said.split('|'); return { who, key, cols: new Set(cols.split(',').filter(Boolean).map(Number)), style: { '--h': h, '--turn': turn } as object } }
/** Whoever wrote this row just now stands where its number is. */
export function Wrote({ who }: { who: string }) { return <span className="ws-wrote"><Who person={usePeople().get(who)} size={20} /></span> }

/** For a card: a light on it when somebody wrote in it. */
export function Lit({ of, id }: { of: Kind; id: string }) {
  const glow: Glow | undefined = useGlows().get(`${of}/${id}`), hues = useHues()
  return glow ? <i key={glow.until} className="ws-glow" data-ring="" style={{ ...hue(hues, glow.who), '--turn': glow.turn } as object} aria-hidden="true" /> : null
}

/** Who has hold of this, inside a page of many: a card on a board of numbers. */
export function Hold({ of, item, on }: { of: Kind; item: string; on: string }) {
  const spots = useBeside(of, item).filter((one) => one.on?.split('/')[0] === on), hues = useHues(), people = usePeople()
  return spots.map(({ who, does }) => <i key={who} className="ws-hold" data-does={does || undefined} style={hue(hues, who)} aria-hidden="true"><b>{called(people.get(who))}</b></i>)
}

/** The cursors of everybody else who writes in this page. */
export function Carets({ of, id }: { of: Kind; id: string }) {
  const from = useRef<HTMLDivElement>(null), carets = useCarets(from, of, id), hues = useHues(), people = usePeople()
  return <div className="ws-carets" ref={from} aria-hidden="true">{carets.map((one) => <span key={one.who} data-does={one.does || undefined} style={{ ...hue(hues, one.who), translate: `${one.x}px ${one.y}px`, blockSize: one.tall }}><b key={one.does ? 'writes' : `${one.x} ${one.y}`}>{called(people.get(one.who))}</b></span>)}</div>
}

export function Writing({ room, under }: { room: string; under?: string }) {
  const box = useBox(), t = useT()
  const all = useBeside('room', room).filter(one => one.does === 'writes' && one.on === (under ? `write/${under}` : 'write'))
  const active = all.slice(0, 2).map(one => one.who), [first, second] = active
  const [last, setLast] = useState<string[]>([])
  useEffect(() => {
    const now = first ? second ? [first, second] : [first] : []
    setLast(previous => [...new Set([...now, ...previous])].slice(0, 2))
    const timer = setTimeout(() => setLast(now), 200)
    return () => clearTimeout(timer)
  }, [first, second])
  const names = active.map(id => called(box.one('person', id))).join(', ') + (all.length > 2 ? ` +${all.length - 2}` : '')
  const line = names && `${names} ${all.length === 1 ? t.one : t.many}`
  return <p className="ws-typing" role="status" title={line}>
    <span className="sr-only">{line}</span>
    {last.map(id => <span key={id} aria-hidden="true" data-away={!active.includes(id) || undefined}><Picture id={`face:${id}`}/></span>)}
    {names && <b aria-hidden="true">{names}</b>}
  </p>
}
