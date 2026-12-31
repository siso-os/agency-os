// origin: siso build. Arranging Home on Home itself: each card of the real page gets a handle, its widths and a way off the page, and lies
// a little higher while somebody is at it. Nothing of the page is built twice: what is laid over a card stands in the card.
import { useId, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { GripVertical, Minus } from 'lucide-react'
import { usePhone } from '../base/turn.ts'
import { say, useArrangeWords } from './arrange-words.ts'
import { getHomeWidgetDefinition, setWidgetSpan, showWidget, type HomeBoardLayout, type HomeWidgetId } from './engine.ts'
import { cardsOf, glide, keepStep, useHands } from './hands.ts'
import { headless, laid, useCards, useNames } from './on-page.ts'
import { HomeTray, Live } from './tray.tsx'
import { useArrangement } from './store.ts'
import { useHole, useLifted } from './use-lifted.ts'
import './arrange.css'

/** `tray`: where the panel wants the tray to stand. */
export default function Arrange({ tray }: { tray: HTMLElement | null }) {
  const { board: kept } = useArrangement(), t = useArrangeWords(), name = useNames(), phone = usePhone(), how = useId(), on = !!kept
  const { board, cards, bare } = useCards(on), { draft, held, press, keyed } = useHands(board, kept?.layout ?? null, phone), [said, setSaid] = useState(''), hole = useHole(board, held, draft)
  useLifted()
  if (!draft || !board) return tray ? createPortal(<p className="ws-tray-later">{t.later}</p>, tray) : null
  const there = new Set(cards.map(([id]) => id)), shown = draft.widgets.filter((one) => !one.hidden && there.has(one.id))
  const act = (next: HomeBoardLayout, words: string, look?: HomeWidgetId) => { glide(board, () => { keepStep(board, next, look) }); setSaid(words) }
  const keys = (id: HomeWidgetId) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const grip = event.currentTarget, was = shown.findIndex((one) => one.id === id), next = keyed(id, event); if (!next) return
    event.preventDefault()
    // By now the card lies in its new place, and what was moved is still what is held; put away, the hand goes on to the one after it.
    const lie = next.widgets.filter((one) => !one.hidden && there.has(one.id)), n = lie.findIndex((one) => one.id === id), after = lie[Math.min(was, lie.length - 1)]?.id
    const to = n >= 0 ? grip : after && cardsOf(board).get(after)?.querySelector<HTMLElement>('.ws-arr-grip'); if (to) to.focus({ preventScroll: true })
    setSaid(n < 0 ? say(t.gone, { name: name(id) }) : event.shiftKey && event.key.startsWith('Arrow') ? say(t.wider, { name: name(id), width: t[lie[n]!.span] }) : say(t.at, { name: name(id), n: n + 1, all: lie.length }))
  }
  return <>
    <style>{laid(draft, phone)}</style>
    {hole ? createPortal(<i className="ws-arr-hole" style={hole} aria-hidden="true" />, board, 'hole') : null}
    {cards.map(([id, card]) => {
      const n = shown.findIndex((one) => one.id === id), one = shown[n]; if (!one) return null
      const spans = phone ? [] : getHomeWidgetDefinition(id)?.spans ?? [], mine = held?.id === id
      return createPortal(<>
        <i className="ws-arr-plate" aria-hidden="true" />
        {bare.has(id) ? <p className="ws-arr-says"><b>{name(id)}</b>{t.nothing}</p> : headless(id) ? <b className="ws-arr-name">{name(id)}</b> : null}
        <div className="ws-arr" data-held={mine ? held.how : undefined} onPointerDown={(event) => { press(id, 'move', event, 'card') }}>
          <div className="ws-arr-tools" onPointerDown={(event) => { event.stopPropagation() }}>
            <button type="button" className="ws-arr-grip" aria-label={say(t.move, { name: name(id) })} aria-describedby={how} title={say(t.move, { name: name(id) })} onPointerDown={(event) => { press(id, 'move', event, 'handle') }} onKeyDown={keys(id)}><GripVertical aria-hidden="true" /></button>
            {spans.length > 1 ? <div className="ws-arr-widths" role="group" aria-label={say(t.width, { name: name(id) })}>{spans.map((span) => <button key={span} type="button" aria-pressed={one.span === span} aria-label={t[span]} title={t[span]} onClick={() => { act(setWidgetSpan(draft, id, span), say(t.wider, { name: name(id), width: t[span] })) }}><i data-span={span} aria-hidden="true" /></button>)}</div> : null}
            <button type="button" aria-label={say(t.away, { name: name(id) })} title={say(t.away, { name: name(id) })} onClick={() => { act(showWidget(draft, id, false), say(t.gone, { name: name(id) })) }}><Minus aria-hidden="true" /></button>
          </div>
          {spans.length > 1 ? <i className="ws-arr-edge" aria-hidden="true" onPointerDown={(event) => { event.stopPropagation(); press(id, 'size', event, 'handle') }} /> : null}
        </div>
      </>, card, id)
    })}
    {tray ? createPortal(<HomeTray board={board} layout={draft} there={there} bare={bare} over={!!held?.away} dragging={held?.how === 'move'} name={name} onPress={(id, event) => { press(id, 'move', event, 'tray') }} onOut={(id) => { act(showWidget(draft, id, true, 0), say(t.at, { name: name(id), n: 1, all: shown.length + 1 }), id) }} />, tray) : null}
    {held?.away ? createPortal(<div className="ws-arr-carried" aria-hidden="true"><Live board={board} id={held.id} /></div>, document.body) : null}
    <span id={how} hidden>{t.how}</span><span className="sr-only" role="status">{said}</span>
  </>
}
