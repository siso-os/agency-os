// origin: siso build. The boards on a screen in the shop: nothing to press, as large as the room allows, one screen after another.
import type { CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, Pause, Play, X } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { clock, go, words } from '../base/words.ts'
import { zoneOf } from '../calendar/times.ts'
import { dayOf, fully } from './days.ts'
import { CardFace } from './card.tsx'
import { gone } from './facts.ts'
import { useScreen, useWall } from './hooks.ts'
import { colsFor, pack } from './pack.ts'
import { cardsOf, panelsOf } from './start.ts'

const useT = words({ leave: 'Leave the wall', hold: 'Stay on this one', on: 'Go on', full: 'Fill the screen', wall: 'On the wall' }, { leave: 'Rời màn hình lớn', hold: 'Giữ màn này', on: 'Chạy tiếp', full: 'Toàn màn hình', wall: 'Màn hình lớn' })
const EVERY = 20_000, HEAD = 92
export function Wall({ panel }: { panel: string }) {
  const box = useBox(), t = useT(), { name } = useHouse(), cards = useAll('card'); useAll('panel')
  const screen = useScreen(), gap = 16, edge = Math.max(16, Math.min(40, screen.width * .022)), width = screen.width - edge * 2, tall = screen.height - HEAD - edge, cols = colsFor(width), most = Math.max(1, Math.min(4, Math.floor(tall / 210)))
  // As many bands as fit stand on one screen, whole ones only; then the next screen, then the next board.
  const panels = panelsOf(box), first = Math.max(0, panels.findIndex((one) => one.id === panel)), screens = [...panels.slice(first), ...panels.slice(0, first)].flatMap((one) => {
    const some = cardsOf(cards, one.id).filter((card) => !gone(box, card.ask)), { bands, places } = pack(some, cols), out: { panel: typeof one; ids: string[]; from: number; rows: number }[] = []
    for (const band of bands) { const y = Math.min(...band.map((id) => places.get(id)!.y)), h = Math.max(...band.map((id) => places.get(id)!.y + places.get(id)!.h)) - y, last = out.at(-1); if (last && last.rows + h <= most) { last.ids.push(...band); last.rows += h } else out.push({ panel: one, ids: [...band], from: y, rows: h }) }
    return out.map((each) => ({ ...each, places, some }))
  })
  const { at, go: step, still, hold, now } = useWall(screens.length, EVERY, zoneOf(box)), shown = screens[at], leave = () => { if (document.fullscreenElement) void document.exitFullscreen(); go('numbers', 'board', panel) }, cell = (width + gap) / cols, row = shown ? (tall + gap) / shown.rows : 0
  return createPortal(<div className="ws-num-wall" role="region" aria-label={t.wall} tabIndex={-1} ref={focus} onKeyDown={(event) => { if (event.key === 'Escape') leave(); else if (event.key === 'ArrowRight') step(1); else if (event.key === 'ArrowLeft') step(-1); else if (event.key === ' ') { event.preventDefault(); hold() } }} style={{ '--edge': `${edge}px` } as CSSProperties}>
    <header><h1>{shown?.panel.name ?? name}</h1><p>{fully(dayOf(now, zoneOf(box)), 'day')}</p><time>{clock(now)}</time></header>
    {shown ? <ul key={`${shown.panel.id}${shown.from}`} style={{ blockSize: tall }}>{shown.some.filter((one) => shown.ids.includes(one.id)).map((one, n) => { const spot = shown.places.get(one.id)!; return <li key={one.id} style={{ insetInlineStart: spot.x * cell, insetBlockStart: (spot.y - shown.from) * row, inlineSize: spot.w * cell - gap, blockSize: spot.h * row - gap, '--i': n } as CSSProperties}><CardFace card={one} still /></li> })}</ul> : null}
    {screens.length > 1 ? <ol aria-hidden="true" data-still={still || undefined}>{screens.map((one, n) => <li key={`${one.panel.id}${one.from}`} data-now={n === at || undefined}><i key={at} /></li>)}</ol> : null}
    <nav><button type="button" className="ws-tool" onClick={hold} aria-label={still ? t.on : t.hold} title={still ? t.on : t.hold}>{still ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}</button><button type="button" className="ws-tool" onClick={() => { void document.documentElement.requestFullscreen?.() }} aria-label={t.full} title={t.full}><Maximize2 aria-hidden="true" /></button><button type="button" className="ws-tool" onClick={leave} aria-label={t.leave} title={t.leave}><X aria-hidden="true" /></button></nav>
  </div>, document.body)
}
const focus = (at: HTMLElement | null) => { at?.focus() }
