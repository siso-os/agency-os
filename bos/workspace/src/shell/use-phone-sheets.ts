// One Back step per open layer. The controls still own dismissal, including a busy form refusing to close.
import { useEffect } from 'react'
import { pulledDown } from '@siso-blocks/bos'
import { stepBack } from '../base/typed.ts'

const SHEET = 'dialog.dw[open], dialog.ds-sheet[open], .dk-more-box, dialog.bos-thumb-sheet[open], [data-slot="dialog-content"], [data-slot="sheet-content"], .ws-pop, .ws-menu, .bos-me, .bs, .kit-pick-at[data-phone] > .kit-pick'
function cancel(panel: HTMLElement) {
  if (panel instanceof HTMLDialogElement) panel.dispatchEvent(new Event('cancel', { cancelable: true }))
  else panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
}

export function usePhoneSheets(phone: boolean) {
  useEffect(() => {
    if (!phone) return
    const layers = new Map<HTMLElement, () => void>()
    const root = document.documentElement
    let depth = 0, path = location.href, follows = 0
    // A link in a sheet closes it and is followed a moment after: a step back in between would undo the page it leads to.
    const led = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
      if (!depth || !link || link.target === '_blank' || link.href === location.href) return
      window.clearTimeout(follows)
      follows = window.setTimeout(() => { follows = 0; sync() }, 500)
    }
    const sync = () => {
      const active = [...document.querySelectorAll<HTMLElement>(SHEET)].filter((panel) => !panel.matches('[data-closed], [data-ending-style], [data-leaving]'))
      for (const [panel, release] of layers) if (!active.includes(panel)) { release(); layers.delete(panel) }
      for (const panel of active) if (!layers.has(panel)) {
        // Menus and the places tray already own their swipe.
        const release = panel.matches('.bos-me, .ws-pop, .bos-thumb-sheet, .ds-sheet, .bs, .kit-pick') ? null : pulledDown(() => cancel(panel))(panel)
        layers.set(panel, release ?? (() => {}))
      }
      root.toggleAttribute('data-phone-sheet', layers.size > 0)
      if (path !== location.href) { depth = 0; path = location.href; window.clearTimeout(follows); follows = 0 }
      if (depth < layers.size) {
        depth = layers.size
        history.pushState({ ...history.state, phoneLayer: depth }, '')
      } else if (depth > layers.size && !follows && history.state?.phoneLayer === depth) {
        stepBack(layers.size - depth)
        depth = layers.size
      }
    }
    const back = () => {
      if (location.href !== path) return
      const next = history.state?.phoneLayer ?? 0
      if (next >= depth) return
      depth = next
      const last = [...layers.keys()].at(-1)
      if (last) cancel(last)
    }
    const observer = new MutationObserver((records) => {
      if (layers.size || records.some((record) => record.type === 'attributes' || Array.from(record.addedNodes).some((node) => node instanceof Element && (node.matches(SHEET) || node.querySelector(SHEET))))) sync()
    })
    observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['open', 'data-closed', 'data-ending-style', 'data-leaving'] })
    window.addEventListener('popstate', back)
    document.addEventListener('click', led, true)
    sync()
    return () => {
      observer.disconnect()
      window.removeEventListener('popstate', back)
      document.removeEventListener('click', led, true)
      window.clearTimeout(follows)
      for (const release of layers.values()) release()
      root.removeAttribute('data-phone-sheet')
    }
  }, [phone])
}
