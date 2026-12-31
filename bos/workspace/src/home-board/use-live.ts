// origin: siso build. A small copy of a card as it stands on the page, drawn again when the card changes.
import { useEffect, useRef } from 'react'
import type { HomeWidgetId } from './engine.ts'
import { cardsOf } from './hands.ts'

/** Goes on the frame the copy is drawn in. */
export function useLive(board: HTMLElement, id: HomeWidgetId) {
  const frame = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const at = frame.current, card = cardsOf(board).get(id); if (!at || !card) return
    let wait = 0
    const draw = () => {
      wait = 0; const copy = card.cloneNode(true) as HTMLElement
      for (const one of copy.querySelectorAll('.ws-arr, .ws-arr-plate, .ws-arr-says, .ws-arr-name, script, iframe, video, audio')) one.remove()
      for (const one of [copy, ...copy.querySelectorAll('[id], [name], [aria-labelledby]')]) for (const said of ['id', 'name', 'aria-labelledby', 'data-home-widget']) one.removeAttribute(said)
      copy.style.translate = ''; delete copy.dataset.held
      const wide = card.offsetWidth || 420, sheet = document.createElement('div'); sheet.className = 'ws-home-in ws-tray-sheet'; sheet.inert = true
      sheet.style.inlineSize = `${wide}px`; sheet.style.scale = String((at.clientWidth - 24) / wide); sheet.append(copy); at.replaceChildren(sheet)
    }
    draw(); const watch = new MutationObserver(() => { wait ||= window.setTimeout(draw, 300) })
    watch.observe(card, { childList: true, subtree: true, characterData: true }); return () => { watch.disconnect(); clearTimeout(wait) }
  }, [board, id])
  return frame
}
